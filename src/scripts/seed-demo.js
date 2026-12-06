// Data contoh untuk mencoba aplikasi. JANGAN dijalankan di produksi.
const bcrypt = require('bcryptjs');
const pool = require('../db');

const DEMO_PASSWORD = 'Demo12345';

(async () => {
  const depts = [['Produksi', 'PRD'], ['Plant', 'PLT'], ['Logistik', 'LOG']];
  for (const [name, code] of depts) {
    await pool.query('INSERT IGNORE INTO departments (name, code, is_reporting, is_active) VALUES (?,?,1,1)', [name, code]);
  }
  const units = [['FT 08', 'Dump Truck'], ['FT 10', 'Dump Truck'], ['TBR 17', 'Excavator']];
  for (const [code, type] of units) {
    await pool.query('INSERT IGNORE INTO units (unit_code, code_norm, unit_type) VALUES (?,?,?)', [code, code.toUpperCase().replace(/\s+/g, ''), type]);
  }
  const [[adminRole]] = await pool.query("SELECT id FROM roles WHERE name='Admin'");
  const [[userRole]] = await pool.query("SELECT id FROM roles WHERE name='User'");
  const [[prd]] = await pool.query("SELECT id FROM departments WHERE code='PRD'");
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  await pool.query('INSERT IGNORE INTO users (name, username, password_hash, role_id) VALUES (?,?,?,?)', ['Admin Demo', 'admin', hash, adminRole.id]);
  await pool.query('INSERT IGNORE INTO users (name, username, password_hash, role_id, department_id) VALUES (?,?,?,?,?)', ['User Produksi Demo', 'produksi', hash, userRole.id, prd.id]);
  console.log('Data demo ditambahkan: 3 departemen, 3 unit, user "admin" dan "produksi"');
  console.log(`Password kedua user demo: ${DEMO_PASSWORD}`);
  await pool.end();
})().catch((e) => {
  console.error('Seed demo gagal:', e.message);
  process.exit(1);
});
