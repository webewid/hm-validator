const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { z } = require('zod');
const pool = require('../db');
const config = require('../config');
const { can } = require('../middleware/auth');
const { parse, intId, notFound, bad, forbidden } = require('../errors');
const { validateFile } = require('../hm/validator');
const { inspectXlsx } = require('../hm/zipGuard');
const { createLimiter } = require('../utils/limiter');
const { getUnitSet, bumpData } = require('../cache');
const { CODE_LABELS } = require('../hm/template');

const router = express.Router();
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// File sementara disimpan di disk (bukan di memori) supaya upload besar/serentak tidak membebani RAM.
const TMP_DIR = path.join(config.storageDir, 'tmp');
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => fs.mkdir(TMP_DIR, { recursive: true }).then(() => cb(null, TMP_DIR), cb),
    filename: (_req, _file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.tmp`),
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) return cb(bad('File harus berformat .xlsx'));
    cb(null, true);
  },
});
const limiter = createLimiter(config.validationConcurrency);

function fixName(name) {
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? name : decoded;
}

// Cakupan data: null = semua departemen, angka = satu departemen, -1 = tidak ada
function scope(req, perm) {
  if (req.user.has(perm)) return null;
  return req.user.departmentId || -1;
}
function assertInScope(req, deptId) {
  const s = scope(req, 'history.view_all');
  if (s !== null && s !== deptId) throw forbidden('Anda tidak dapat mengakses laporan departemen lain');
}

const SELECT_UPLOAD = `SELECT up.id, up.department_id, d.name AS department_name, up.user_id, us.name AS user_name, up.period,
  up.original_name, up.file_size, up.status, up.total_rows, up.error_count, up.warning_count, up.note, up.created_at,
  (up.stored_path IS NOT NULL) AS has_file
  FROM uploads up JOIN departments d ON d.id = up.department_id JOIN users us ON us.id = up.user_id`;

router.get('/', can('history.view'), async (req, res) => {
  const q = parse(z.object({
    period: z.string().regex(PERIOD_RE).optional().or(z.literal('').transform(() => undefined)),
    department_id: z.coerce.number().int().positive().optional().or(z.literal('').transform(() => undefined)),
    status: z.enum(['valid', 'perlu_perbaikan', 'ditolak']).optional().or(z.literal('').transform(() => undefined)),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(5).max(100).default(20),
  }), req.query);
  const where = [];
  const args = [];
  const s = scope(req, 'history.view_all');
  if (s !== null) { where.push('up.department_id = ?'); args.push(s); }
  else if (q.department_id) { where.push('up.department_id = ?'); args.push(q.department_id); }
  if (q.period) { where.push('up.period = ?'); args.push(q.period); }
  if (q.status) { where.push('up.status = ?'); args.push(q.status); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM uploads up ${w}`, args);
  const [rows] = await pool.query(`${SELECT_UPLOAD} ${w} ORDER BY up.id DESC LIMIT ? OFFSET ?`, [...args, q.pageSize, (q.page - 1) * q.pageSize]);
  res.json({ data: rows.map((r) => ({ ...r, has_file: !!r.has_file })), total, page: q.page, pageSize: q.pageSize });
});

router.get('/:id', can('history.view'), async (req, res) => {
  const id = intId(req.params.id);
  const [[row]] = await pool.query(`${SELECT_UPLOAD} WHERE up.id = ?`, [id]);
  if (!row) throw notFound();
  assertInScope(req, row.department_id);
  const [findings] = await pool.query(
    "SELECT row_no, column_name, code, severity, message FROM upload_findings WHERE upload_id = ? ORDER BY severity = 'error' DESC, row_no, id LIMIT 1000", [id]);
  const [summary] = await pool.query('SELECT code, severity, COUNT(*) AS count FROM upload_findings WHERE upload_id = ? GROUP BY code, severity ORDER BY count DESC', [id]);
  res.json({
    upload: { ...row, has_file: !!row.has_file },
    findings,
    summary: summary.map((s) => ({ ...s, label: CODE_LABELS[s.code] || s.code })),
    truncated: row.error_count + row.warning_count > findings.length,
  });
});

router.get('/:id/download', can('history.download'), async (req, res) => {
  const [[row]] = await pool.query('SELECT department_id, original_name, stored_path FROM uploads WHERE id = ?', [intId(req.params.id)]);
  if (!row) throw notFound();
  assertInScope(req, row.department_id);
  if (!row.stored_path) throw notFound('Berkas tidak tersimpan (upload ditolak)');
  const abs = path.resolve(config.storageDir, row.stored_path);
  if (!abs.startsWith(config.storageDir + path.sep)) throw notFound();
  try { await fs.access(abs); } catch { throw notFound('Berkas tidak ditemukan di storage'); }
  res.download(abs, row.original_name);
});

router.delete('/:id', can('history.delete'), async (req, res) => {
  const id = intId(req.params.id);
  const [[row]] = await pool.query('SELECT department_id, stored_path FROM uploads WHERE id = ?', [id]);
  if (!row) throw notFound();
  assertInScope(req, row.department_id);
  await pool.query('DELETE FROM uploads WHERE id = ?', [id]);
  bumpData();
  if (row.stored_path) {
    const abs = path.resolve(config.storageDir, row.stored_path);
    if (abs.startsWith(config.storageDir + path.sep)) await fs.rm(abs, { force: true });
  }
  res.json({ message: 'Dihapus' });
});

router.post('/', can('uploads.create'), upload.single('file'), async (req, res) => {
  const tmpPath = req.file?.path;
  let finalAbs = null;
  try {
    if (!req.file) throw bad('Pilih file Excel (.xlsx) terlebih dahulu');
    const period = String(req.body.period || '');
    if (!PERIOD_RE.test(period)) throw bad('Periode harus berformat YYYY-MM');

    let deptId = req.user.departmentId;
    const asked = req.body.department_id ? Number(req.body.department_id) : null;
    if (asked) {
      if (!req.user.has('history.view_all') && asked !== deptId) throw forbidden('Anda hanya dapat mengunggah untuk departemen Anda');
      deptId = asked;
    }
    if (!deptId) throw bad('Akun Anda belum terhubung ke departemen. Pilih departemen tujuan.');
    const [[dept]] = await pool.query('SELECT id, is_active FROM departments WHERE id = ?', [deptId]);
    if (!dept || !dept.is_active) throw bad('Departemen tidak ditemukan atau nonaktif');

    // Pemeriksaan struktur zip tanpa membongkar isinya (anti zip-bomb), lalu validasi streaming
    await inspectXlsx(tmpPath, { maxUncompressedMb: config.maxUncompressedMb });
    const units = await getUnitSet();
    let result;
    try {
      result = await limiter.run(() => validateFile(tmpPath, { units, period }));
    } catch (e) {
      if (e.status) throw e;
      throw bad('Berkas tidak dapat dibaca. Pastikan file .xlsx tidak rusak.');
    }
    const status = result.rejected ? 'ditolak' : result.errorCount > 0 ? 'perlu_perbaikan' : 'valid';
    const originalName = fixName(req.file.originalname).slice(0, 255);

    let storedPath = null;
    if (!result.rejected) {
      storedPath = path.join('uploads', period, `${deptId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.xlsx`);
      finalAbs = path.resolve(config.storageDir, storedPath);
      await fs.mkdir(path.dirname(finalAbs), { recursive: true });
      await fs.rename(tmpPath, finalAbs); // pindah, bukan salin: tanpa membaca ulang isi file
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [ins] = await conn.query(
        'INSERT INTO uploads (department_id, user_id, period, original_name, stored_path, file_size, status, total_rows, error_count, warning_count, note) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [deptId, req.user.id, period, originalName, storedPath, req.file.size, status, result.totalRows, result.errorCount, result.warningCount, result.rejectReason ? result.rejectReason.slice(0, 500) : null]);
      for (let i = 0; i < result.findings.length; i += 500) {
        const chunk = result.findings.slice(i, i + 500).map((f) => [ins.insertId, f.row_no, f.column_name, f.code, f.severity, f.message.slice(0, 400)]);
        await conn.query('INSERT INTO upload_findings (upload_id, row_no, column_name, code, severity, message) VALUES ?', [chunk]);
      }
      await conn.commit();
      bumpData();
      res.status(201).json({
        id: ins.insertId, status, total_rows: result.totalRows, error_count: result.errorCount, warning_count: result.warningCount,
        note: result.rejectReason, truncated: result.truncated,
        message: status === 'ditolak' ? 'Upload ditolak' : status === 'valid' ? 'Laporan valid dan tersimpan' : 'Laporan tersimpan, tetapi ada temuan yang perlu diperbaiki',
      });
    } catch (e) {
      await conn.rollback();
      if (finalAbs) await fs.rm(finalAbs, { force: true });
      throw e;
    } finally {
      conn.release();
    }
  } finally {
    if (tmpPath) await fs.rm(tmpPath, { force: true }); // tidak ada efek jika sudah dipindah
  }
});

module.exports = router;
