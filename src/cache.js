// Cache kecil di memori proses (aplikasi berjalan sebagai satu proses).
// Setiap perubahan data lewat aplikasi langsung menghapus cache terkait; TTL hanya jaring pengaman.
const pool = require('./db');

// ---- Daftar unit aktif (dipakai pada setiap validasi upload)
let units = { set: null, exp: 0 };
async function getUnitSet() {
  if (units.set && Date.now() < units.exp) return units.set;
  const [rows] = await pool.query('SELECT code_norm FROM units WHERE is_active = 1');
  units = { set: new Set(rows.map((r) => r.code_norm)), exp: Date.now() + 60_000 };
  return units.set;
}
const invalidateUnits = () => { units = { set: null, exp: 0 }; };

// ---- Dashboard per (periode, cakupan). Dibatalkan oleh setiap perubahan data laporan/departemen.
let version = 0;
const dash = new Map();
const DASH_TTL = 30_000;
const bumpData = () => { version++; dash.clear(); };
function getDashboard(key) {
  const hit = dash.get(key);
  return hit && hit.v === version && Date.now() < hit.exp ? hit.value : null;
}
function setDashboard(key, value) {
  if (dash.size > 200) dash.clear();
  dash.set(key, { v: version, exp: Date.now() + DASH_TTL, value });
}

module.exports = { getUnitSet, invalidateUnits, bumpData, getDashboard, setDashboard };
