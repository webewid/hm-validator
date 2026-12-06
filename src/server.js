const fs = require('fs');
const path = require('path');
const config = require('./config');
const app = require('./app');
const pool = require('./db');

const express = require('express');
const cors = require('cors');
// const app = express();

const allowedOrigins = [
  'https://upright-indigo-giraffe-37.hostingersite.com',
  'https://www.upright-indigo-giraffe-37.hostingersite.com',
];

app.use(
  cors({
    origin(origin, callback) {
      // Izinkan request tanpa Origin (mis. curl, Postman, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} tidak diizinkan oleh CORS`));
    },
    credentials: true, // aktifkan jika memakai cookie atau Authorization header lintas origin
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

fs.mkdirSync(config.storageDir, { recursive: true });

// Bersihkan sisa file upload sementara yang tertinggal (mis. server mati saat upload) lebih dari 1 jam
const tmp = path.join(config.storageDir, 'tmp');
if (fs.existsSync(tmp)) {
  for (const f of fs.readdirSync(tmp)) {
    const full = path.join(tmp, f);
    try { if (Date.now() - fs.statSync(full).mtimeMs > 3600_000) fs.rmSync(full, { force: true }); } catch { /* abaikan */ }
  }
}

const server = app.listen(config.port, () => {
  console.log(`Backend berjalan di http://localhost:${config.port}`);
  console.log(app.locals.frontendFiles
    ? `Website disajikan dari ${config.frontendDir} (${app.locals.frontendFiles} berkas)`
    : 'Folder frontend/out belum ada: jalankan "npm run build" di folder frontend (atau gunakan "npm run dev" di frontend saat pengembangan)');
});
server.keepAliveTimeout = 65_000; // lebih panjang dari idle timeout umum reverse proxy
server.headersTimeout = 70_000;

// Berhenti dengan rapi saat dimatikan pengelola proses (pm2/systemd)
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  server.close(async () => {
    try { await pool.end(); } catch { /* abaikan */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
