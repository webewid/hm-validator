const multer = require('multer');
const { HttpError } = require('../errors');
const config = require('../config');

// eslint-disable-next-line no-unused-vars
module.exports = function errorHandler(err, req, res, _next) {
  if (err?.status === 503) return res.status(503).json({ message: err.message });
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, ...(err.extra || {}) });
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `Ukuran file melebihi ${config.maxUploadMb} MB` : 'Upload gagal';
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: msg });
  }
  if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Data dengan nilai yang sama sudah ada' });
  if (err?.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'Data masih dipakai oleh data lain, nonaktifkan saja jika tidak diperlukan' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ message: 'Format JSON tidak valid' });
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ message: 'Terjadi kesalahan pada server' });
};
