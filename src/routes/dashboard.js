const express = require('express');
const pool = require('../db');
const { can } = require('../middleware/auth');
const { bad } = require('../errors');
const { CODE_LABELS } = require('../hm/template');
const { getDashboard, setDashboard } = require('../cache');

const router = express.Router();
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const currentPeriod = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

router.get('/', can('dashboard.view'), async (req, res) => {
  const period = req.query.period ? String(req.query.period) : currentPeriod();
  if (!PERIOD_RE.test(period)) throw bad('Periode harus berformat YYYY-MM');

  const scopeKey = req.user.has('dashboard.view_all') ? 'all' : `d${req.user.departmentId || 0}`;
  const cacheKey = `${period}|${scopeKey}`;
  const cached = getDashboard(cacheKey);
  if (cached) return res.json(cached);

  let deptSql = 'SELECT id, name FROM departments WHERE is_reporting = 1 AND is_active = 1';
  const deptArgs = [];
  if (!req.user.has('dashboard.view_all')) {
    deptSql += ' AND id = ?';
    deptArgs.push(req.user.departmentId || -1);
  }
  const [depts] = await pool.query(`${deptSql} ORDER BY name`, deptArgs);

  const out = { period, totals: { wajib: depts.length, valid: 0, perlu_diperbaiki: 0, belum_masuk: 0 }, departments: [], findings: [] };
  if (!depts.length) { setDashboard(cacheKey, out); return res.json(out); }

  const ids = depts.map((d) => d.id);
  const [accepted] = await pool.query(
    `SELECT u.id, u.department_id, u.status, u.error_count, u.warning_count, u.created_at
       FROM uploads u JOIN (SELECT department_id, MAX(id) AS mid FROM uploads WHERE period = ? AND status <> 'ditolak' AND department_id IN (?) GROUP BY department_id) m ON m.mid = u.id`,
    [period, ids]);
  const [latest] = await pool.query(
    `SELECT u.id, u.department_id, u.status, u.note, u.created_at
       FROM uploads u JOIN (SELECT department_id, MAX(id) AS mid FROM uploads WHERE period = ? AND department_id IN (?) GROUP BY department_id) m ON m.mid = u.id`,
    [period, ids]);
  const acceptedBy = new Map(accepted.map((u) => [u.department_id, u]));
  const latestBy = new Map(latest.map((u) => [u.department_id, u]));

  const fixIds = accepted.filter((u) => u.status === 'perlu_perbaikan').map((u) => u.id);
  const groups = new Map();
  if (fixIds.length) {
    const [g] = await pool.query("SELECT upload_id, code, COUNT(*) AS c FROM upload_findings WHERE upload_id IN (?) AND severity = 'error' GROUP BY upload_id, code ORDER BY c DESC", [fixIds]);
    g.forEach((x) => { if (!groups.has(x.upload_id)) groups.set(x.upload_id, []); groups.get(x.upload_id).push(x); });
  }

  for (const d of depts) {
    const acc = acceptedBy.get(d.id);
    const last = latestBy.get(d.id);
    const lastRejected = !!last && last.status === 'ditolak' && (!acc || last.id > acc.id);
    let status = 'belum_masuk';
    if (acc) status = acc.status === 'valid' ? 'valid' : 'perlu_diperbaiki';
    out.totals[status]++;
    out.departments.push({
      id: d.id, name: d.name, status, upload_id: acc?.id || null, last_upload_at: (last || acc)?.created_at || null,
      error_count: acc?.error_count || 0, warning_count: acc?.warning_count || 0, last_rejected: lastRejected,
    });
    if (status === 'belum_masuk') {
      out.findings.push({ department: d.name, upload_id: null, title: 'Laporan belum diterima', count: null, status: 'belum_masuk' });
    }
    if (status === 'perlu_diperbaiki') {
      for (const g of groups.get(acc.id) || []) {
        out.findings.push({ department: d.name, upload_id: acc.id, title: CODE_LABELS[g.code] || g.code, count: g.c, status: 'perlu_koreksi' });
      }
    }
    if (lastRejected) {
      out.findings.push({ department: d.name, upload_id: last.id, title: `Upload terakhir ditolak: ${last.note || 'format tidak sesuai'}`, count: null, status: 'ditolak' });
    }
  }
  setDashboard(cacheKey, out);
  res.json(out);
});

module.exports = router;
