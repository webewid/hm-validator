const express = require('express');
const pool = require('../db');
const { GROUPS } = require('../permissions');
const T = require('../hm/template');
const { buildTemplateBuffer } = require('../hm/templateFile');
const { can } = require('../middleware/auth');

const router = express.Router();

router.get('/permissions', (_req, res) => res.json({ groups: GROUPS.map((g) => ({ key: g.key, label: g.label, actions: g.actions.map(([key, label]) => ({ key, label, permission: `${g.key}.${key}` })) })) }));

// Data untuk dropdown (departemen aktif, role)
router.get('/lookups', async (req, res) => {
  const [departments] = await pool.query('SELECT id, name FROM departments WHERE is_active = 1 ORDER BY name');
  let roles = [];
  if (['users.view', 'users.create', 'users.update'].some((p) => req.user.has(p))) {
    [roles] = await pool.query('SELECT id, name, is_super FROM roles ORDER BY is_super DESC, id');
    if (!req.user.isSuper) roles = roles.filter((r) => !r.is_super);
  }
  res.json({ departments, roles });
});

router.get('/template-spec', (_req, res) => {
  res.json({
    sheetName: T.sheetName,
    columns: T.columns.map((c) => ({ header: c.header, type: c.type, required: !!c.required })),
    rules: [
      'No Lambung harus terdaftar pada daftar unit resmi (jika tidak, seluruh file ditolak)',
      'Kolom wajib tidak boleh kosong',
      'HM Akhir tidak boleh lebih kecil dari HM Awal; KM Akhir tidak boleh lebih kecil dari KM Awal',
      'Kolom angka harus berisi angka, dan tidak boleh ada galat Excel seperti #REF!',
      'Jam Breakdown lebih dari 0 wajib disertai Justifikasi Breakdown',
      'Kombinasi Tanggal + Shift + No Lambung tidak boleh ganda',
    ],
    maxRows: T.maxRows,
  });
});

// Template tidak berubah selama proses berjalan: cukup dibuat sekali
let templatePromise = null;
router.get('/template-file', can('uploads.template'), async (_req, res) => {
  templatePromise = templatePromise || buildTemplateBuffer().catch((e) => { templatePromise = null; throw e; });
  const buf = await templatePromise;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="Template_Laporan_HM.xlsx"');
  res.send(buf);
});

module.exports = router;
