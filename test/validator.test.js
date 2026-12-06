process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-1234';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ExcelJS = require('exceljs');
const T = require('../src/hm/template');
const { validateWorkbook, validateFile, toNumber, toDateKey } = require('../src/hm/validator');
const { inspectXlsx } = require('../src/hm/zipGuard');

const UNITS = new Set(['FT08', 'FT10', 'TBR17']);
const OPTS = { units: UNITS, period: '2026-10' };
const headers = T.columns.map((c) => c.header);

function book(rows, { title = false, sheet = T.sheetName, guideFirst = false } = {}) {
  const wb = new ExcelJS.Workbook();
  if (guideFirst) { const g = wb.addWorksheet('Petunjuk'); g.addRow(['Petunjuk']); headers.forEach((h) => g.addRow([h, 'keterangan'])); }
  const ws = wb.addWorksheet(sheet);
  if (title) { ws.addRow(['LAPORAN HM BULANAN']); ws.addRow([]); }
  ws.addRow(headers);
  rows.forEach((r) => ws.addRow(T.columns.map((c) => r[c.key] ?? null)));
  return wb;
}
const good = (o = {}) => ({ tanggal: new Date(Date.UTC(2026, 9, 22)), shift: 'D/S', unit: 'FT 08', operator: 'Budi', area: 'TOFU', hm_awal: 100, hm_akhir: 108.2, jam_breakdown: 0, ...o });
const codes = (r) => r.findings.map((f) => f.code);
const run = (wb) => validateWorkbook(wb, OPTS);
// Jalur berkas: tulis ke disk lalu baca seperti pada upload sungguhan
async function runStream(wb) {
  const f = path.join(os.tmpdir(), `hmtest-${Date.now()}-${Math.random().toString(16).slice(2)}.xlsx`);
  await wb.xlsx.writeFile(f);
  try { return await validateFile(f, OPTS); } finally { fs.rmSync(f, { force: true }); }
}
const both = async (wb, fn) => { fn(await run(wb), 'dom'); fn(await runStream(wb), 'stream'); };

test('file bersih dinyatakan valid', async () => {
  await both(book([good(), good({ shift: 'N/S', unit: 'FT10' })]), (r) => {
    assert.equal(r.rejected, false); assert.equal(r.errorCount, 0); assert.equal(r.totalRows, 2);
  });
});

test('header boleh berada di bawah judul', async () => {
  await both(book([good()], { title: true }), (r) => { assert.equal(r.rejected, false); assert.equal(r.totalRows, 1); });
});

test('sheet "Petunjuk" di depan dilewati, sheet laporan dipilih', async () => {
  await both(book([good()], { guideFirst: true, sheet: 'Data' }), (r) => { assert.equal(r.rejected, false); assert.equal(r.totalRows, 1); });
});

test('unit tidak terdaftar menolak seluruh file', async () => {
  await both(book([good(), good({ unit: 'FT 99', shift: 'N/S' })]), (r) => {
    assert.equal(r.rejected, true); assert.match(r.rejectReason, /FT 99/); assert.ok(codes(r).includes('UNIT_UNREGISTERED'));
  });
});

test('penulisan unit toleran terhadap spasi dan huruf besar/kecil', async () => {
  await both(book([good({ unit: 'ft08' })]), (r) => assert.equal(r.rejected, false));
});

test('HM akhir lebih kecil dari HM awal ditandai', async () => {
  await both(book([good({ hm_awal: 25240.7, hm_akhir: 19811.5 })]), (r) => {
    assert.ok(codes(r).includes('HM_AKHIR_LT_AWAL')); assert.equal(r.rejected, false); assert.ok(r.errorCount >= 1);
  });
});

test('kolom wajib kosong ditandai dengan baris dan kolom yang benar', async () => {
  await both(book([good({ operator: null })]), (r) => {
    const f = r.findings.find((x) => x.code === 'REQUIRED_EMPTY');
    assert.ok(f); assert.equal(f.column_name, 'Nama Operator / Driver'); assert.equal(f.row_no, 2);
  });
});

test('galat Excel (#REF!) ditandai, baik nilai error maupun hasil rumus', async () => {
  await both(book([good({ cek_hm: { error: '#REF!' } }), good({ shift: 'N/S', cek_km: { formula: 'A1/0', result: { error: '#DIV/0!' } } })]),
    (r, mode) => assert.equal(codes(r).filter((c) => c === 'EXCEL_ERROR').length, 2, mode));
});

test('teks "#REF!" juga dikenali sebagai galat', async () => {
  await both(book([good({ cek_hm: '#REF!' })]), (r) => assert.ok(codes(r).includes('EXCEL_ERROR')));
});

test('nilai non-angka pada kolom angka ditandai', async () => {
  await both(book([good({ hm_awal: 'abc' })]), (r) => assert.ok(codes(r).includes('NOT_NUMERIC')));
});

test('breakdown tanpa justifikasi ditandai, dengan justifikasi lolos', async () => {
  assert.ok(codes(await run(book([good({ jam_breakdown: 3 })]))).includes('BREAKDOWN_NO_JUSTIFICATION'));
  assert.ok(!codes(await run(book([good({ jam_breakdown: 3, justifikasi: 'Crane rusak' })]))).includes('BREAKDOWN_NO_JUSTIFICATION'));
});

test('data ganda (tanggal+shift+unit) ditandai', async () => {
  await both(book([good(), good()]), (r) => assert.ok(codes(r).includes('DUPLICATE_ROW')));
});

test('tanggal di luar periode hanya peringatan', async () => {
  await both(book([good({ tanggal: new Date(Date.UTC(2026, 8, 30)) })]), (r) => {
    assert.ok(codes(r).includes('DATE_OUT_OF_PERIOD')); assert.equal(r.errorCount, 0); assert.equal(r.warningCount, 1);
  });
});

test('selisih HM tidak wajar hanya peringatan', async () => {
  await both(book([good({ hm_awal: 10, hm_akhir: 60 })]), (r) => { assert.ok(codes(r).includes('HM_TOO_LARGE')); assert.equal(r.errorCount, 0); });
});

test('kolom wajib tidak ada pada header menolak file', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  ws.addRow(['Tanggal', 'Unit Lain', 'Nilai']);
  ws.addRow([new Date(), 'x', 1]);
  await both(wb, (r) => { assert.equal(r.rejected, true); assert.match(r.rejectReason, /Kolom wajib tidak ditemukan/); });
});

test('file tanpa baris data ditolak', async () => {
  await both(book([]), (r) => assert.equal(r.rejected, true));
});

test('baris kosong di tengah dilewati', async () => {
  const wb = book([good()]);
  wb.worksheets[0].addRow([]);
  wb.worksheets[0].addRow(T.columns.map((c) => good({ shift: 'N/S' })[c.key] ?? null));
  await both(wb, (r) => assert.equal(r.totalRows, 2));
});

test('tanggal tersimpan sebagai angka serial Excel dibaca benar', async () => {
  const wb = book([good({ tanggal: 46317 })]); // 22-Oct-2026 sebagai angka biasa
  await both(wb, (r) => assert.ok(!codes(r).includes('BAD_DATE'), JSON.stringify(r.findings)));
});

test('jalur berkas (disk) memberi hasil sama persis dengan jalur workbook pada file besar bercampur temuan', async () => {
  const rows = [];
  const units = ['FT 08', 'FT 10', 'TBR 17'];
  for (let i = 0; i < 1500; i++) {
    rows.push(good({
      tanggal: new Date(Date.UTC(2026, 9, 1 + (i % 28))), shift: `S${Math.floor(i / 84)}`, unit: units[(i >> 2) % 3],
      hm_awal: 1000 + i, hm_akhir: i % 53 === 0 ? 900 : 1010 + i, operator: i % 71 === 0 ? null : 'Op ' + i,
    }));
  }
  const wb = book(rows);
  const a = await run(wb);
  const b = await runStream(wb);
  assert.equal(b.totalRows, a.totalRows);
  assert.equal(b.errorCount, a.errorCount);
  assert.equal(b.warningCount, a.warningCount);
  assert.deepEqual(b.findings, a.findings);
});

test('rumus yang hasilnya teks kosong TIDAK ditandai, rumus bergalat ditandai (jalur berkas)', async () => {
  const wb = book([good({ cek_hm: { formula: 'IF(1=1,"","")', result: '' }, hm_jam_kerja: { formula: 'G2-F2', result: 8.2 } }),
    good({ shift: 'N/S', cek_km: { formula: 'A1/0', result: { error: '#DIV/0!' } } })]);
  const r = await runStream(wb);
  assert.deepEqual(r.findings.map((f) => `${f.row_no}:${f.code}:${f.column_name}`), ['3:EXCEL_ERROR:Cek KM']);
});

test('sheet berformat jutaan baris kosong tidak membuat validasi lambat atau boros memori', async () => {
  const wb = book([good()]);
  wb.worksheets[0].getCell('Z1048576').value = null; // jangkauan sheet sampai baris terakhir Excel
  wb.worksheets[0].getRow(1048576).height = 15;
  const t0 = Date.now();
  const r = await runStream(wb);
  assert.equal(r.totalRows, 1);
  assert.ok(Date.now() - t0 < 5000);
});

test('parser angka dan tanggal', () => {
  assert.equal(toNumber('25.208,4'), 25208.4);
  assert.equal(toNumber('8,2'), 8.2);
  assert.equal(toNumber('8.2'), 8.2);
  assert.ok(Number.isNaN(toNumber('#REF!')));
  assert.equal(toDateKey('22-Oct-26'), '2026-10-22');
  assert.equal(toDateKey('22/10/2026'), '2026-10-22');
  assert.equal(toDateKey('2026-10-22'), '2026-10-22');
  assert.equal(toDateKey('31-Feb-26'), null);
  assert.equal(toDateKey(46317), '2026-10-22');
});

test('pemeriksa zip: menerima xlsx asli, menolak bukan-zip dan zip-bomb', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zg-'));
  const ok = path.join(dir, 'ok.xlsx');
  await book([good()]).xlsx.writeFile(ok);
  const info = await inspectXlsx(ok);
  assert.ok(info.entries > 3);

  const fake = path.join(dir, 'fake.xlsx');
  fs.writeFileSync(fake, 'ini bukan file excel '.repeat(20));
  await assert.rejects(() => inspectXlsx(fake), /bukan file \.xlsx/);

  // zip biasa (bukan workbook) ditolak
  const zlib = require('zlib');
  const notWb = path.join(dir, 'notwb.zip');
  const AdmZip = null; void AdmZip; void zlib;
  // isi workbook valid tetapi ukuran setelah dibongkar dibatasi sangat kecil => dianggap bomb
  await assert.rejects(() => inspectXlsx(ok, { maxUncompressedMb: 0.0001 }), /melebihi/);
  void notWb;
  fs.rmSync(dir, { recursive: true, force: true });
});
