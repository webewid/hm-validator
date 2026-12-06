class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
const bad = (m, extra) => new HttpError(400, m, extra);
const forbidden = (m = 'Anda tidak memiliki izin untuk aksi ini') => new HttpError(403, m);
const notFound = (m = 'Data tidak ditemukan') => new HttpError(404, m);
const conflict = (m) => new HttpError(409, m);

// Validasi body/query memakai zod, lempar 400 dengan pesan yang ramah
function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const issues = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, issues[0]?.message || 'Data tidak valid', { errors: issues });
  }
  return r.data;
}

function intId(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw bad('ID tidak valid');
  return n;
}

module.exports = { HttpError, bad, forbidden, notFound, conflict, parse, intId };
