// Menyajikan hasil build frontend (Next.js static export) langsung dari proses backend.
// Seluruh file dimuat ke memori sekali saat start (beserta versi gzip dan ETag), sehingga
// melayani halaman tidak menyentuh disk maupun CPU kompresi pada setiap request.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.txt', '.svg', '.map']);

// Next.js export memakai inline script untuk hidrasi, jadi 'unsafe-inline' diperlukan pada halaman HTML.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, base, out);
    else if (e.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function mountFrontend(app, dir) {
  if (!fs.existsSync(path.join(dir, 'index.html'))) return false;
  const entries = new Map();
  let notFound = null;

  for (const rel of walk(dir)) {
    const ext = path.extname(rel).toLowerCase();
    const raw = fs.readFileSync(path.join(dir, rel));
    const gz = COMPRESSIBLE.has(ext) && raw.length > 1024 ? zlib.gzipSync(raw, { level: 9 }) : null;
    const isHtml = ext === '.html';
    const headers = {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      // File hasil build bernama hash (/_next/static) aman di-cache setahun; HTML selalu dicek ulang via ETag
      'Cache-Control': rel.startsWith('_next/static/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      ETag: `"${crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 20)}"`,
      Vary: 'Accept-Encoding',
    };
    if (isHtml) headers['Content-Security-Policy'] = CSP;
    const entry = { raw, gz, headers };

    // index.html => "/" ; halaman/x.html => "/halaman/x" ; berkas lain => path apa adanya
    let url = `/${rel}`;
    if (isHtml) {
      url = url.replace(/\.html$/, '');
      if (url.endsWith('/index')) url = url.slice(0, -'index'.length) || '/';
      if (url.length > 1 && url.endsWith('/')) url = url.slice(0, -1);
    }
    if (rel === '404.html') { notFound = entry; continue; }
    entries.set(url, entry);
  }

  function send(req, res, entry, status = 200) {
    for (const [k, v] of Object.entries(entry.headers)) res.setHeader(k, v);
    if (status === 200 && req.headers['if-none-match'] === entry.headers.ETag) return res.status(304).end();
    const useGz = entry.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const body = useGz ? entry.gz : entry.raw;
    if (useGz) res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', body.length);
    res.status(status);
    return req.method === 'HEAD' ? res.end() : res.end(body);
  }

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    let p;
    try { p = decodeURIComponent(req.path); } catch { return res.status(400).end(); }
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    const entry = entries.get(p);
    if (entry) return send(req, res, entry);
    // Permintaan berkas yang tidak ada (ada ekstensi) => 404 polos; halaman tak dikenal => halaman 404 aplikasi
    if (path.extname(p) || !notFound) return res.status(404).type('text/plain').send('Tidak ditemukan');
    return send(req, res, notFound, 404);
  });
  return entries.size;
}

module.exports = { mountFrontend };
