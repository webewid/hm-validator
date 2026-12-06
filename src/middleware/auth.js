const jwt = require('jsonwebtoken');
const pool = require('../db');
const config = require('../config');
const { ALL } = require('../permissions');
const { HttpError, forbidden } = require('../errors');

async function loadUserFromDb(id) {
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.username, u.is_active, u.department_id, u.role_id,
            r.name AS role_name, r.is_super, d.name AS department_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.id = ?`,
    [id],
  );
  const u = rows[0];
  if (!u || !u.is_active) return null;
  let permissions;
  if (u.is_super) permissions = [...ALL];
  else {
    const [p] = await pool.query('SELECT permission FROM role_permissions WHERE role_id = ?', [u.role_id]);
    permissions = p.map((x) => x.permission).filter((x) => ALL.includes(x));
  }
  return {
    id: u.id, name: u.name, username: u.username, roleId: u.role_id, roleName: u.role_name,
    isSuper: !!u.is_super, departmentId: u.department_id, departmentName: u.department_name,
    permissions, has(p) { return this.isSuper || permissions.includes(p); },
  };
}

// Cache pendek agar tiap request tidak perlu 2 query ke database.
const authCache = new Map();
const TTL_MS = Math.max(0, config.authCacheSeconds) * 1000;
async function loadUser(id) {
  if (TTL_MS > 0) {
    const hit = authCache.get(id);
    if (hit && hit.exp > Date.now()) return hit.user;
  }
  const user = await loadUserFromDb(id);
  if (TTL_MS > 0 && user) {
    if (authCache.size > 500) authCache.clear();
    authCache.set(id, { user, exp: Date.now() + TTL_MS });
  }
  return user;
}
// Dipanggil setiap kali pengguna/role/izin berubah agar perubahan langsung berlaku
const invalidateAuth = () => authCache.clear();

function signToken(userId) {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtExpires });
}

const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' });

async function requireAuth(req, _res, next) {
  const header = req.headers.authorization;
  const token = req.cookies?.token || (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) throw new HttpError(401, 'Silakan login terlebih dahulu');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Sesi berakhir, silakan login kembali');
  }
  const user = await loadUser(payload.sub);
  if (!user) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan');
  req.user = user;
  next();
}

// Semua izin yang disebutkan harus dimiliki
const can = (...perms) => (req, _res, next) => {
  if (!perms.every((p) => req.user.has(p))) throw forbidden();
  next();
};
// Salah satu izin sudah cukup
const canAny = (...perms) => (req, _res, next) => {
  if (!perms.some((p) => req.user.has(p))) throw forbidden();
  next();
};

module.exports = { requireAuth, can, canAny, signToken, cookieOpts, loadUser, invalidateAuth };
