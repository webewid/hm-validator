const express = require('express');
const { z } = require('zod');
const pool = require('../db');
const { can } = require('../middleware/auth');
const { parse, intId, notFound } = require('../errors');
const { bumpData } = require('../cache');

const router = express.Router();

const schema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  code: z.string().trim().max(20).nullable().optional().transform((v) => (v ? v : null)),
  is_reporting: z.boolean().default(true),
  is_active: z.boolean().default(true),
});

router.get('/', can('departments.view'), async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT d.id, d.name, d.code, d.is_reporting, d.is_active,
            (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id) AS user_count
       FROM departments d ORDER BY d.name`,
  );
  res.json({ data: rows.map((r) => ({ ...r, is_reporting: !!r.is_reporting, is_active: !!r.is_active })) });
});

router.post('/', can('departments.create'), async (req, res) => {
  const b = parse(schema, req.body);
  const [r] = await pool.query('INSERT INTO departments (name, code, is_reporting, is_active) VALUES (?,?,?,?)', [b.name, b.code, b.is_reporting ? 1 : 0, b.is_active ? 1 : 0]);
  bumpData();
  res.status(201).json({ id: r.insertId });
});

router.put('/:id', can('departments.update'), async (req, res) => {
  const id = intId(req.params.id);
  const b = parse(schema, req.body);
  const [r] = await pool.query('UPDATE departments SET name=?, code=?, is_reporting=?, is_active=? WHERE id=?', [b.name, b.code, b.is_reporting ? 1 : 0, b.is_active ? 1 : 0, id]);
  if (!r.affectedRows) throw notFound();
  bumpData();
  res.json({ message: 'Tersimpan' });
});

router.delete('/:id', can('departments.delete'), async (req, res) => {
  const [r] = await pool.query('DELETE FROM departments WHERE id = ?', [intId(req.params.id)]);
  if (!r.affectedRows) throw notFound();
  bumpData();
  res.json({ message: 'Dihapus' });
});

module.exports = router;
