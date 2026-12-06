const express = require('express');
const { z } = require('zod');
const pool = require('../db');
const { can, invalidateAuth } = require('../middleware/auth');
const { ALL } = require('../permissions');
const { parse, intId, notFound, conflict, forbidden } = require('../errors');

const router = express.Router();

const schema = z.object({
  name: z.string().trim().min(2, 'Nama role minimal 2 karakter').max(60),
  description: z.string().trim().max(255).nullable().optional().transform((v) => v || null),
  permissions: z.array(z.string()).refine((a) => a.every((p) => ALL.includes(p)), 'Ada izin yang tidak dikenal'),
});

function assertCanGrant(req, perms) {
  if (req.user.isSuper) return;
  const over = perms.filter((p) => !req.user.has(p));
  if (over.length) throw forbidden('Anda tidak dapat memberikan izin yang tidak Anda miliki');
}

async function setPermissions(conn, roleId, perms) {
  await conn.query('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
  const unique = [...new Set(perms)];
  if (unique.length) await conn.query('INSERT INTO role_permissions (role_id, permission) VALUES ?', [unique.map((p) => [roleId, p])]);
}

router.get('/', can('roles.view'), async (req, res) => {
  const [roles] = await pool.query('SELECT r.id, r.name, r.description, r.is_super, r.is_system, (SELECT COUNT(*) FROM users u WHERE u.role_id = r.id) AS user_count FROM roles r ORDER BY r.is_super DESC, r.id');
  const [perms] = await pool.query('SELECT role_id, permission FROM role_permissions');
  const map = new Map();
  perms.forEach((p) => { if (!map.has(p.role_id)) map.set(p.role_id, []); map.get(p.role_id).push(p.permission); });
  const visible = req.user.isSuper ? roles : roles.filter((r) => !r.is_super);
  res.json({ data: visible.map((r) => ({ ...r, is_super: !!r.is_super, is_system: !!r.is_system, permissions: r.is_super ? ALL : map.get(r.id) || [] })) });
});

router.post('/', can('roles.create'), async (req, res) => {
  const b = parse(schema, req.body);
  assertCanGrant(req, b.permissions);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO roles (name, description) VALUES (?,?)', [b.name, b.description]);
    await setPermissions(conn, r.insertId, b.permissions);
    await conn.commit();
    res.status(201).json({ id: r.insertId });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

router.put('/:id', can('roles.update'), async (req, res) => {
  const id = intId(req.params.id);
  const b = parse(schema, req.body);
  const [[role]] = await pool.query('SELECT id, is_super, is_system FROM roles WHERE id = ?', [id]);
  if (!role) throw notFound();
  if (role.is_super) throw conflict('Role Super Admin selalu memiliki akses penuh dan tidak dapat diubah');
  assertCanGrant(req, b.permissions);
  if (id === req.user.roleId && !req.user.isSuper && !b.permissions.includes('roles.update')) throw conflict('Anda tidak dapat mencabut izin ubah role dari role Anda sendiri');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE roles SET name = ?, description = ? WHERE id = ?', [b.name, b.description, id]);
    await setPermissions(conn, id, b.permissions);
    await conn.commit();
    invalidateAuth();
    res.json({ message: 'Tersimpan' });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

router.delete('/:id', can('roles.delete'), async (req, res) => {
  const id = intId(req.params.id);
  const [[role]] = await pool.query('SELECT id, is_system, (SELECT COUNT(*) FROM users WHERE role_id = roles.id) AS uc FROM roles WHERE id = ?', [id]);
  if (!role) throw notFound();
  if (role.is_system) throw conflict('Role bawaan sistem tidak dapat dihapus');
  if (role.uc > 0) throw conflict('Role masih dipakai oleh pengguna');
  await pool.query('DELETE FROM roles WHERE id = ?', [id]);
  invalidateAuth();
  res.json({ message: 'Dihapus' });
});

module.exports = router;
