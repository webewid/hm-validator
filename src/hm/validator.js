const ExcelJS = require('exceljs');
const T = require('./template');

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const normUnit = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, '');
const ERROR_RE = /^#[A-Z0-9/]+[!?]?$/i;

const MONTHS = {
  jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3, apr: 4, april: 4, may: 5, mei: 5,
  jun: 6, juni: 6, jul: 7, juli: 7, aug: 8, agu: 8, agt: 8, agustus: 8, sep: 9, sept: 9, september: 9,
  oct: 10, okt: 10, oktober: 10, nov: 11, november: 11, dec: 12, des: 12, desember: 12,
};

// Membaca satu sel ExcelJS menjadi {empty} | {error} | {value}
function readCell(cell) {
  let v = cell.value;
  if (v === null || v === undefined) return { empty: true };
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('error' in v) return { error: String(v.error) };
    if ('formula' in v || 'sharedFormula' in v) {
      const r = v.result;
      if (r === null || r === undefined) return { empty: true }; // rumus tanpa hasil tersimpan
      if (typeof r === 'object' && !(r instanceof Date) && 'error' in r) return { error: String(r.error) };
      v = r;
    } else if (Array.isArray(v.richText)) {
      v = v.richText.map((t) => t.text).join('');
    } else if (v.text !== undefined) {
      v = v.text;
    }
  }
  if (typeof v === 'string') {
    v = v.trim();
    if (v === '') return { empty: true };
    if (ERROR_RE.test(v)) return { error: v.toUpperCase() };
  }
  return { value: v };
}

function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  let s = v.replace(/\s/g, '');
  if (!/^-?[\d.,]+$/.test(s)) return NaN;
  if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const pad = (n) => String(n).padStart(2, '0');
function validYMD(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

// Mengembalikan 'YYYY-MM-DD' atau null
function toDateKey(v) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : validYMD(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return null;
    const d = new Date(Math.round((v - 25569) * 86400000));
    return validYMD(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validYMD(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,9})[-/ ,]*(\d{2,4})$/);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase()];
    let y = +m[3];
    if (y < 100) y += 2000;
    return mon ? validYMD(y, mon, +m[1]) : null;
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return validYMD(y, +m[2], +m[1]);
  }
  return null;
}

// Mencocokkan satu baris dengan kolom template. Mengembalikan peta kolom dan jumlah kecocokan.
const WANT = new Map(T.columns.map((c) => [norm(c.header), c]));
function matchHeader(row) {
  const map = {};
  let hits = 0;
  row.eachCell({ includeEmpty: false }, (cell, col) => {
    const { value } = readCell(cell);
    if (typeof value !== 'string') return;
    const c = WANT.get(norm(value));
    if (c && !(c.key in map)) {
      map[c.key] = col;
      hits++;
    }
  });
  return { map, hits };
}

const EMPTY_RUN_LIMIT = 2000; // berhenti jika ditemukan ribuan baris kosong berturut-turut

function newResult() {
  return { rejected: false, rejectReason: null, totalRows: 0, errorCount: 0, warningCount: 0, findings: [], truncated: false, headerFound: true };
}

/**
 * Inti validasi. Menerima iterable (sinkron atau async) berisi baris ExcelJS,
 * sehingga dapat dipakai untuk pembacaan streaming (hemat memori) maupun workbook utuh.
 * Mengembalikan hasil dengan headerFound=false jika sheet ini bukan sheet laporan.
 */
async function validateRows(rows, { units, period }) {
  const out = newResult();
  const add = (rowNo, column, code, severity, message) => {
    if (severity === 'error') out.errorCount++;
    else out.warningCount++;
    if (out.findings.length < T.maxFindingsStored) out.findings.push({ row_no: rowNo, column_name: column, code, severity, message });
    else out.truncated = true;
  };
  const reject = (reason) => {
    out.rejected = true;
    out.rejectReason = out.rejectReason || reason;
  };

  const requiredCols = T.columns.filter((c) => c.required);
  const byKey = Object.fromEntries(T.columns.map((c) => [c.key, c]));
  let map = null;
  let best = { row: 0, hits: 0, map: {} };
  const seen = new Map();
  const unregistered = new Map(); // kode asli -> jumlah baris
  let scanned = 0;
  let emptyRun = 0;

  for await (const row of rows) {
    // ---- 1) cari baris header pada beberapa baris pertama
    if (!map) {
      if (row.number > T.headerScanRows) break;
      const m = matchHeader(row);
      if (m.hits > best.hits) best = { row: row.number, ...m };
      if (m.hits >= 3 && requiredCols.every((c) => c.key in m.map)) map = m.map;
      continue;
    }

    // ---- 2) baris data
    if (++scanned > T.maxScanRows) break;
    const r = row.number;
    const cells = {};
    let any = false;
    for (const c of T.columns) {
      cells[c.key] = c.key in map ? readCell(row.getCell(map[c.key])) : { empty: true };
      if (!cells[c.key].empty) any = true;
    }
    if (!any) {
      if (++emptyRun > EMPTY_RUN_LIMIT) break;
      continue;
    }
    emptyRun = 0;
    out.totalRows++;
    if (out.totalRows > T.maxRows) {
      add(null, null, 'TOO_MANY_ROWS', 'error', `Jumlah baris melebihi batas ${T.maxRows}. Pecah laporan menjadi beberapa file.`);
      reject(`Jumlah baris melebihi batas ${T.maxRows}.`);
      return out;
    }

    const num = {};
    let dateKey = null;
    let unitNorm = null;
    for (const c of T.columns) {
      const cell = cells[c.key];
      if (cell.error) {
        add(r, c.header, 'EXCEL_ERROR', 'error', `Sel berisi galat Excel (${cell.error}). Perbaiki rumus atau isi sel.`);
        continue;
      }
      if (cell.empty) {
        if (c.required) add(r, c.header, 'REQUIRED_EMPTY', 'error', `Kolom ${c.header} wajib diisi.`);
        continue;
      }
      if (c.type === 'number') {
        const n = toNumber(cell.value);
        if (Number.isNaN(n)) add(r, c.header, 'NOT_NUMERIC', 'error', `Kolom ${c.header} harus berupa angka (ditemukan "${String(cell.value).slice(0, 30)}").`);
        else num[c.key] = n;
      } else if (c.type === 'date') {
        dateKey = toDateKey(cell.value);
        if (!dateKey) add(r, c.header, 'BAD_DATE', 'error', `Tanggal tidak valid ("${String(cell.value instanceof Date ? cell.value.toISOString().slice(0, 10) : cell.value).slice(0, 30)}").`);
      } else if (c.type === 'unit') {
        unitNorm = normUnit(cell.value);
        if (!units.has(unitNorm)) {
          const shown = String(cell.value).trim();
          unregistered.set(shown, (unregistered.get(shown) || 0) + 1);
          add(r, c.header, 'UNIT_UNREGISTERED', 'error', `Unit "${shown}" tidak terdaftar pada daftar unit resmi.`);
        }
      }
    }

    if (num.hm_awal !== undefined && num.hm_akhir !== undefined) {
      if (num.hm_akhir < num.hm_awal) {
        add(r, byKey.hm_akhir.header, 'HM_AKHIR_LT_AWAL', 'error', `HM Akhir (${num.hm_akhir}) lebih kecil dari HM Awal (${num.hm_awal}).`);
      } else if (num.hm_akhir - num.hm_awal > T.maxHmPerRow) {
        add(r, byKey.hm_akhir.header, 'HM_TOO_LARGE', 'warning', `Selisih HM ${Math.round((num.hm_akhir - num.hm_awal) * 10) / 10} jam dalam satu baris, melebihi ${T.maxHmPerRow} jam.`);
      }
    }
    if (num.km_awal !== undefined && num.km_akhir !== undefined && num.km_akhir < num.km_awal) {
      add(r, byKey.km_akhir.header, 'KM_AKHIR_LT_AWAL', 'error', `KM Akhir (${num.km_akhir}) lebih kecil dari KM Awal (${num.km_awal}).`);
    }
    if (num.jam_breakdown > 0 && cells.justifikasi.empty) {
      add(r, byKey.justifikasi.header, 'BREAKDOWN_NO_JUSTIFICATION', 'error', `Jam Breakdown ${num.jam_breakdown} tetapi Justifikasi Breakdown kosong.`);
    }
    if (dateKey && period && dateKey.slice(0, 7) !== period) {
      add(r, byKey.tanggal.header, 'DATE_OUT_OF_PERIOD', 'warning', `Tanggal ${dateKey} berada di luar periode ${period}.`);
    }
    if (dateKey && unitNorm && !cells.shift.empty && !cells.shift.error) {
      const key = `${dateKey}|${norm(cells.shift.value)}|${unitNorm}`;
      if (seen.has(key)) add(r, byKey.unit.header, 'DUPLICATE_ROW', 'error', `Data ganda: tanggal, shift, dan unit sama dengan baris ${seen.get(key)}.`);
      else seen.set(key, r);
    }
  }

  // ---- header tidak ditemukan pada sheet ini
  if (!map) {
    const missing = best.hits >= 3 ? requiredCols.filter((c) => !(c.key in best.map)) : requiredCols;
    const msg = `Format berkas tidak sesuai template. Kolom wajib tidak ditemukan: ${missing.map((c) => c.header).join(', ')}.`;
    const fail = newResult();
    fail.headerFound = false;
    fail.findings.push({ row_no: best.row || null, column_name: null, code: 'HEADER_MISSING', severity: 'error', message: msg });
    fail.errorCount = 1;
    fail.rejected = true;
    fail.rejectReason = msg;
    return fail;
  }

  if (out.totalRows === 0) {
    add(null, null, 'REQUIRED_EMPTY', 'error', 'Tidak ada baris data pada berkas.');
    reject('Tidak ada baris data pada berkas.');
  }
  if (unregistered.size) {
    const list = [...unregistered.keys()];
    const shown = list.slice(0, 8).join(', ') + (list.length > 8 ? `, dan ${list.length - 8} lainnya` : '');
    reject(`Unit tidak terdaftar: ${shown}.`);
  }
  return out;
}

const noSheet = () => {
  const r = newResult();
  r.headerFound = false;
  r.rejected = true;
  r.rejectReason = 'Berkas tidak memiliki sheet.';
  r.errorCount = 1;
  r.findings.push({ row_no: null, column_name: null, code: 'HEADER_MISSING', severity: 'error', message: r.rejectReason });
  return r;
};

function domRows(ws) {
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row) => rows.push(row));
  return rows;
}

// Memilih sheet pertama yang memiliki header template (mis. sheet "Petunjuk" dilewati).
async function pickSheet(sheets, opts) {
  let firstFail = null;
  for await (const rows of sheets) {
    const res = await validateRows(rows, opts);
    if (res.headerFound) return res;
    firstFail = firstFail || res;
  }
  return firstFail || noSheet();
}

/** Validasi workbook yang sudah dimuat utuh ke memori (dipakai pada tes dan berkas kecil). */
async function validateWorkbook(wb, opts) {
  return pickSheet((function* () { for (const ws of wb.worksheets) yield domRows(ws); })(), opts);
}

/**
 * Validasi berkas .xlsx di disk. Dibaca penuh (bukan streaming) karena pembaca streaming ExcelJS tidak
 * dapat membedakan sel rumus bergalat (#REF!) dari rumus yang hasilnya teks kosong. Memori dijaga oleh
 * pemeriksa zip-bomb (zipGuard), batas ukuran file, dan pembatas jumlah validasi paralel.
 */
async function validateFile(filePath, opts) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  return validateWorkbook(wb, opts);
}

module.exports = { validateWorkbook, validateFile, validateRows, normUnit, norm, readCell, toNumber, toDateKey };
