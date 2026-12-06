const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { ALL, ADMIN_DEFAULT, USER_DEFAULT } = require('../permissions');

async function ensureRole(name, description, { isSuper = false, perms = [] }) {
  const [rows] = await pool.query('SELECT id FROM roles WHERE name = ?', [name]);
  if (rows.length) return rows[0].id;
  const [r] = await pool.query('INSERT INTO roles (name, description, is_super, is_system) VALUES (?,?,?,1)', [name, description, isSuper ? 1 : 0]);
  if (!isSuper && perms.length) {
    await pool.query('INSERT INTO role_permissions (role_id, permission) VALUES ?', [perms.map((p) => [r.insertId, p])]);
  }
  console.log(`Role dibuat: ${name}`);
  return r.insertId;
}

(async () => {
  const superId = await ensureRole('Super Admin', 'Akses penuh ke seluruh sistem', { isSuper: true });
  await ensureRole('Admin', 'Mengelola data master, pengguna, dan memantau seluruh laporan', { perms: ADMIN_DEFAULT });
  await ensureRole('User', 'Staf departemen: upload dan lihat laporan departemennya', { perms: USER_DEFAULT });

  const [supers] = await pool.query('SELECT id FROM users WHERE role_id = ? LIMIT 1', [superId]);
  if (!supers.length) {
    const username = process.env.SEED_SUPERADMIN_USERNAME || 'superadmin';
    const name = process.env.SEED_SUPERADMIN_NAME || 'Super Admin';
    let password = process.env.SEED_SUPERADMIN_PASSWORD;
    const generated = !password;
    if (generated) password = crypto.randomBytes(9).toString('base64url');
    if (password.length < 8) throw new Error('SEED_SUPERADMIN_PASSWORD minimal 8 karakter');
    const hash = await bcrypt.hash(password, 11);
    await pool.query('INSERT INTO users (name, username, password_hash, role_id) VALUES (?,?,?,?)', [name, username, hash, superId]);
    console.log('\n=== Akun Super Admin dibuat ===');
    console.log(`Username : ${username}`);
    console.log(`Password : ${generated ? password + '   (acak, catat sekarang. Tidak akan ditampilkan lagi)' : '(sesuai SEED_SUPERADMIN_PASSWORD)'}`);
    console.log('Segera ganti password setelah login pertama.\n');
  } else {
    console.log('Akun Super Admin sudah ada, dilewati.');
  }
  console.log(`Total izin yang tersedia: ${ALL.length}`);
  await pool.end();
})().catch((e) => {
  console.error('Seed gagal:', e.message);
  process.exit(1);
});
