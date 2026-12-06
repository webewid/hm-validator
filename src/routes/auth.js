const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const pool = require('../db');
const { requireAuth, signToken, cookieOpts, loadUser } = require('../middleware/auth');
const { HttpError, bad, parse } = require('../errors');
const config = require('../config');

const router = express.Router();
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak percobaan login. Coba lagi dalam 1 menit.' },
});

const publicUser = (u) => ({
  id: u.id, name: u.name, username: u.username, role: u.roleName, isSuper: u.isSuper,
  departmentId: u.departmentId, departmentName: u.departmentName, permissions: u.permissions,
});

router.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = parse(z.object({ username: z.string().trim().min(1, 'Username wajib diisi'), password: z.string().min(1, 'Password wajib diisi') }), req.body);
  const [rows] = await pool.query('SELECT id, password_hash, is_active FROM users WHERE username = ?', [username]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok || !user.is_active) throw new HttpError(401, 'Username atau password salah');
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  res.cookie('token', signToken(user.id), { ...cookieOpts(), maxAge: 12 * 60 * 60 * 1000 });
  res.json({ user: publicUser(await loadUser(user.id)) });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('token', cookieOpts());
  res.json({ message: 'Berhasil keluar' });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

router.post('/change-password', requireAuth, async (req, res) => {
  const body = parse(z.object({
    current_password: z.string().min(1, 'Password saat ini wajib diisi'),
    new_password: z.string().min(8, 'Password baru minimal 8 karakter').max(100),
  }), req.body);
  const [[row]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(body.current_password, row.password_hash))) throw bad('Password saat ini salah');
  if (body.current_password === body.new_password) throw bad('Password baru harus berbeda dari password lama');
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(body.new_password, 11), req.user.id]);
  res.json({ message: 'Password berhasil diubah' });
});

module.exports = router;
