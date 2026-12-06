const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config');

(async () => {
  const { database, poolSize, ...conn } = config.db; // poolSize hanya untuk pool aplikasi
  const root = await mysql.createConnection({ ...conn, multipleStatements: true });
  const safeName = database.replace(/[^a-zA-Z0-9_]/g, '');
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${safeName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await root.query(`USE \`${safeName}\``);
  const sql = fs.readFileSync(path.join(__dirname, '../../db/schema.sql'), 'utf8');
  await root.query(sql);
  // Database lama: tambahkan index yang belum ada (CREATE TABLE IF NOT EXISTS tidak mengubah tabel yang sudah ada)
  const ensureIndex = async (table, name, cols) => {
    const [r] = await root.query('SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1', [table, name]);
    if (!r.length) {
      await root.query(`ALTER TABLE \`${table}\` ADD INDEX \`${name}\` (${cols})`);
      console.log(`Index ditambahkan: ${table}.${name}`);
    }
  };
  await ensureIndex('uploads', 'idx_uploads_period', '`period`, `id`');
  await root.end();
  console.log(`Migrasi selesai. Database: ${safeName}`);
})().catch((e) => {
  console.error('Migrasi gagal:', e.message);
  process.exit(1);
});
