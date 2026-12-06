const path = require('path');
require('dotenv').config();

const env = process.env;

const config = {
  port: Number(env.PORT) || 4000,
  jwtSecret: env.JWT_SECRET || '',
  jwtExpires: env.JWT_EXPIRES || '12h',
  cookieSecure: env.COOKIE_SECURE === 'true',
  trustProxy: env.TRUST_PROXY === undefined ? 1 : Number(env.TRUST_PROXY),
  corsOrigin: env.CORS_ORIGIN || '',
  storageDir: path.resolve(env.STORAGE_DIR || './storage'),
  maxUploadMb: Number(env.MAX_UPLOAD_MB) || 10,
  maxUncompressedMb: Number(env.MAX_UNCOMPRESSED_MB) || 30, // batas isi xlsx setelah dibongkar (anti zip-bomb)
  validationConcurrency: Math.max(1, Number(env.VALIDATION_CONCURRENCY) || 2), // validasi file paralel
  authCacheSeconds: env.AUTH_CACHE_SECONDS === undefined ? 30 : Number(env.AUTH_CACHE_SECONDS),
  frontendDir: path.resolve(env.FRONTEND_DIR || path.join(__dirname, '../../frontend/out')),
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '13.pt+map=2021',
    database: env.DB_NAME || 'hm_validator',
    poolSize: Number(env.DB_POOL_SIZE) || 8,
  },
};

if (config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET belum diisi atau kurang dari 32 karakter. Lihat .env.example');
}

module.exports = config;
