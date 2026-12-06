// Menghapus riwayat upload (beserta berkasnya) yang lebih tua dari N bulan agar storage dan database tidak membengkak.
// Contoh:  node src/scripts/prune.js --months=12 --dry-run     lalu     node src/scripts/prune.js --months=12
const fs = require('fs/promises');
const path = require('path');
const pool = require('../db');
const config = require('../config');

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const months = Number(arg('months'));
const dry = process.argv.includes('--dry-run');

(async () => {
  if (!Number.isInteger(months) || months < 1) {
    console.error('Gunakan: node src/scripts/prune.js --months=12 [--dry-run]');
    process.exit(1);
  }
  const [rows] = await pool.query('SELECT id, stored_path FROM uploads WHERE created_at < (UTC_TIMESTAMP() - INTERVAL ? MONTH)', [months]);
  console.log(`${rows.length} riwayat upload lebih tua dari ${months} bulan${dry ? ' (simulasi, tidak ada yang dihapus)' : ''}`);
  if (!dry) {
    for (const r of rows) {
      if (r.stored_path) {
        const abs = path.resolve(config.storageDir, r.stored_path);
        if (abs.startsWith(config.storageDir + path.sep)) await fs.rm(abs, { force: true });
      }
      await pool.query('DELETE FROM uploads WHERE id = ?', [r.id]);
    }
    console.log('Selesai.');
  }
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
