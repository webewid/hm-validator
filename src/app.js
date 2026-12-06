const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const config = require('./config');
const pool = require('./db');
const { requireAuth } = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');
const { mountFrontend } = require('./staticFrontend');

const app = express();
app.set('trust proxy', config.trustProxy);
app.set('etag', false); // data API bersifat privat dan selalu segar; tidak perlu hitung ETag
app.use(helmet({ contentSecurityPolicy: false })); // CSP khusus dipasang pada halaman HTML (staticFrontend)
app.use(compression({ threshold: 1024 }));
if (config.corsOrigin) app.use(cors({ origin: config.corsOrigin.split(',').map((s) => s.trim()), credentials: true }));
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/meta', requireAuth, require('./routes/meta'));
app.use('/api/dashboard', requireAuth, require('./routes/dashboard'));
app.use('/api/uploads', requireAuth, require('./routes/uploads'));
app.use('/api/units', requireAuth, require('./routes/units'));
app.use('/api/departments', requireAuth, require('./routes/departments'));
app.use('/api/users', requireAuth, require('./routes/users'));
app.use('/api/roles', requireAuth, require('./routes/roles'));
app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint tidak ditemukan' }));
app.locals.frontendFiles = mountFrontend(app, config.frontendDir) || 0;
app.use(errorHandler);

module.exports = app;
