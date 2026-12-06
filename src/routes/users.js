const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const pool = require('../db');
const { can, invalidateAuth } = require('../middleware/auth');
const { parse, intId, notFound, bad, forbidden, conflict } = require('../errors');

const router = express.Router();

const base = {
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  username: z.string().trim().min(3, 'Username minimal 3 karakter').max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Username hanya boleh huruf, angka, titik, strip, dan garis bawah'),
  role_id: z.coerce.number().int().positive('Role wajib dipilih'),
  department_id: z.coerce.number().int().positive().nullable().optional(),
  is_active: z.boolean().default(true),
};
const createSchema = z.object({ ...base, password: z.string().min(8, 'Password minimal 8 karakter').max(100) });
const updateSchema = z.object({ ...base, password: z.string().min(8, 'Password minimal 8 karakter').max(100).optional().or(z.literal('').transform(() => undefined)) });

async function getRole(id) {
  const [[role]] = await pool.query('SELECT id, is_super FROM roles WHERE id = ?', [id]);
  if (!role) throw bad('Role tidak ditemukan');
  return role;
}
async function assertDepartment(id) {
  if (!id) return;
  const [[d]] = await pool.query('SELECT id FROM departments WHERE id = ?', [id]);
  if (!d) throw bad('Departemen tidak ditemukan');
}
async function otherActiveSupers(excludeId) {
  const [[r]] = await pool.query('SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.is_super = 1 AND u.is_active = 1 AND u.id <> ?', [excludeId]);
  return r.c;
}
async function target(id) {
  const [[u]] = await pool.query('SELECT u.id, u.is_active, r.is_super FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?', [id]);
  if (!u) throw notFound();
  return u;
}

router.get('/', can('users.view'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.username, u.role_id, r.name AS role_name, r.is_super, u.department_id, d.name AS department_name, u.is_active, u.last_login_at
       FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN departments d ON d.id = u.department_id
      ORDER BY u.name`,
  );
  const visible = req.user.isSuper ? rows : rows.filter((r) => !r.is_super);
  res.json({ data: visible.map((r) => ({ ...r, is_super: !!r.is_super, is_active: !!r.is_active })) });
});

router.post('/', can('users.create'), async (req, res) => {
  const b = parse(createSchema, req.body);
  const role = await getRole(b.role_id);
  if (role.is_super && !req.user.isSuper) throw forbidden('Hanya Super Admin yang dapat membuat akun Super Admin');
  await assertDepartment(b.department_id);
  const [r] = await pool.query('INSERT INTO users (name, username, password_hash, role_id, department_id, is_active) VALUES (?,?,?,?,?,?)',
    [b.name, b.username, await bcrypt.hash(b.password, 11), b.role_id, b.department_id || null, b.is_active ? 1 : 0]);
  res.status(201).json({ id: r.insertId });
});

router.put('/:id', can('users.update'), async (req, res) => {
  const id = intId(req.params.id);
  const b = parse(updateSchema, req.body);
  const current = await target(id);
  if (current.is_super && !req.user.isSuper) throw forbidden('Hanya Super Admin yang dapat mengubah akun Super Admin');
  const role = await getRole(b.role_id);
  if (role.is_super && !req.user.isSuper) throw forbidden('Hanya Super Admin yang dapat memberi role Super Admin');
  await assertDepartment(b.department_id);
  if (current.is_super && (!role.is_super || !b.is_active) && (await otherActiveSupers(id)) === 0) throw conflict('Harus ada minimal satu Super Admin aktif');
  if (id === req.user.id && !b.is_active) throw conflict('Anda tidak dapat menonaktifkan akun sendiri');
  const sets = ['name=?', 'username=?', 'role_id=?', 'department_id=?', 'is_active=?'];
  const args = [b.name, b.username, b.role_id, b.department_id || null, b.is_active ? 1 : 0];
  if (b.password) { sets.push('password_hash=?'); args.push(await bcrypt.hash(b.password, 11)); }
  await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id=?`, [...args, id]);
  invalidateAuth();
  res.json({ message: 'Tersimpan' });
});

router.delete('/:id', can('users.delete'), async (req, res) => {
  const id = intId(req.params.id);
  const current = await target(id);
  if (id === req.user.id) throw conflict('Anda tidak dapat menghapus akun sendiri');
  if (current.is_super && !req.user.isSuper) throw forbidden('Hanya Super Admin yang dapat menghapus akun Super Admin');
  if (current.is_super && current.is_active && (await otherActiveSupers(id)) === 0) throw conflict('Harus ada minimal satu Super Admin aktif');
  await pool.query('DELETE FROM users WHERE id = ?', [id]);
  invalidateAuth();
  res.json({ message: 'Dihapus' });
});

module.exports = router;
