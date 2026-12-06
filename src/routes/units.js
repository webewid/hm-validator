const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { z } = require('zod');
const pool = require('../db');
const config = require('../config');
const { can } = require('../middleware/auth');
const { parse, intId, notFound, bad } = require('../errors');
const { normUnit, norm, readCell } = require('../hm/validator');
const { invalidateUnits } = require('../cache');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 } });

const schema = z.object({
  unit_code: z.string().trim().min(1, 'No Lambung wajib diisi').max(50),
  unit_name: z.string().trim().max(120).nullable().optional().transform((v) => v || null),
  unit_type: z.string().trim().max(60).nullable().optional().transform((v) => v || null),
  is_active: z.boolean().default(true),
});

router.get('/', can('units.view'), async (req, res) => {
  const q = String(req.query.q || '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const size = Math.min(100, Math.max(5, Number(req.query.pageSize) || 20));
  const where = q ? 'WHERE unit_code LIKE ? OR unit_name LIKE ? OR unit_type LIKE ?' : '';
  const args = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM units ${where}`, args);
  const [rows] = await pool.query(`SELECT id, unit_code, unit_name, unit_type, is_active FROM units ${where} ORDER BY unit_code LIMIT ? OFFSET ?`, [...args, size, (page - 1) * size]);
  res.json({ data: rows.map((r) => ({ ...r, is_active: !!r.is_active })), total, page, pageSize: size });
});

router.post('/', can('units.create'), async (req, res) => {
  const b = parse(schema, req.body);
  const [r] = await pool.query('INSERT INTO units (unit_code, code_norm, unit_name, unit_type, is_active) VALUES (?,?,?,?,?)', [b.unit_code, normUnit(b.unit_code), b.unit_name, b.unit_type, b.is_active ? 1 : 0]);
  invalidateUnits();
  res.status(201).json({ id: r.insertId });
});

router.put('/:id', can('units.update'), async (req, res) => {
  const b = parse(schema, req.body);
  const [r] = await pool.query('UPDATE units SET unit_code=?, code_norm=?, unit_name=?, unit_type=?, is_active=? WHERE id=?', [b.unit_code, normUnit(b.unit_code), b.unit_name, b.unit_type, b.is_active ? 1 : 0, intId(req.params.id)]);
  if (!r.affectedRows) throw notFound();
  invalidateUnits();
  res.json({ message: 'Tersimpan' });
});

router.delete('/:id', can('units.delete'), async (req, res) => {
  const [r] = await pool.query('DELETE FROM units WHERE id = ?', [intId(req.params.id)]);
  if (!r.affectedRows) throw notFound();
  invalidateUnits();
  res.json({ message: 'Dihapus' });
});

// Impor daftar unit resmi dari Excel. Kolom wajib: "No Lambung". Opsional: "Nama Unit", "Tipe".
router.post('/import', can('units.import'), upload.single('file'), async (req, res) => {
  if (!req.file) throw bad('Pilih file Excel (.xlsx)');
  if (req.file.buffer[0] !== 0x50 || req.file.buffer[1] !== 0x4b) throw bad('File harus berformat .xlsx');
  if (req.file.size > 2 * 1024 * 1024) throw bad('File impor unit maksimal 2 MB');
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(req.file.buffer); } catch { throw bad('Berkas tidak dapat dibaca'); }
  const ws = wb.worksheets[0];
  if (!ws) throw bad('Berkas tidak memiliki sheet');

  const codeKeys = ['nolambung', 'unit', 'kodeunit', 'nomorlambung', 'nounit'];
  const nameKeys = ['namaunit', 'nama', 'keterangan'];
  const typeKeys = ['tipe', 'tipeunit', 'jenis', 'jenisunit', 'type'];
  let headerRow = 0;
  let cols = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !headerRow; r++) {
    const m = {};
    ws.getRow(r).eachCell((cell, c) => {
      const { value } = readCell(cell);
      if (typeof value !== 'string') return;
      const n = norm(value);
      if (codeKeys.includes(n)) m.code = c;
      else if (nameKeys.includes(n)) m.name = c;
      else if (typeKeys.includes(n)) m.type = c;
    });
    if (m.code) { headerRow = r; cols = m; }
  }
  if (!headerRow) throw bad('Kolom "No Lambung" tidak ditemukan pada 10 baris pertama');

  const [existing] = await pool.query('SELECT code_norm FROM units');
  const known = new Set(existing.map((e) => e.code_norm));
  const batch = [];
  let skipped = 0;
  let invalid = 0;
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const code = readCell(row.getCell(cols.code));
    if (code.empty) continue;
    if (code.error || String(code.value).trim().length > 50) { invalid++; continue; }
    const shown = String(code.value).trim();
    const n = normUnit(shown);
    if (known.has(n)) { skipped++; continue; }
    known.add(n);
    const nm = cols.name ? readCell(row.getCell(cols.name)).value : null;
    const tp = cols.type ? readCell(row.getCell(cols.type)).value : null;
    batch.push([shown, n, nm ? String(nm).slice(0, 120) : null, tp ? String(tp).slice(0, 60) : null]);
  }
  if (batch.length) { await pool.query('INSERT INTO units (unit_code, code_norm, unit_name, unit_type) VALUES ?', [batch]); invalidateUnits(); }
  res.json({ added: batch.length, skipped, invalid });
});

module.exports = router;
