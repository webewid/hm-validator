const mysql = require('mysql2/promise');
const config = require('./config');

const { poolSize, ...dbOpts } = config.db;
const pool = mysql.createPool({
  ...dbOpts,
  waitForConnections: true,
  connectionLimit: poolSize,
  maxIdle: Math.min(poolSize, 4),
  idleTimeout: 60000,
  enableKeepAlive: true,
  charset: 'utf8mb4',
  timezone: 'Z',
});

// Semua waktu disimpan dan dibaca dalam UTC; tampilan lokal diatur oleh frontend.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

module.exports = pool;
