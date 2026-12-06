const ExcelJS = require('exceljs');
const T = require('./template');

// Membuat file template Excel baku dari definisi kolom di template.js
async function buildTemplateBuffer() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Platform Validasi HM';
  const ws = wb.addWorksheet(T.sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = T.columns.map((c) => ({ header: c.header, key: c.key, width: c.width || 14 }));

  const head = ws.getRow(1);
  head.height = 32;
  head.eachCell((cell, col) => {
    const c = T.columns[col - 1];
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.required ? 'FF1F3FC8' : 'FF5B7CD6' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });

  const LAST = 1000;
  T.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.type === 'date') col.numFmt = 'dd-mmm-yy';
    if (c.type === 'number') col.numFmt = '0.0';
    if (c.type === 'number') {
      for (let r = 2; r <= LAST; r++) {
        ws.getCell(r, i + 1).dataValidation = {
          type: 'decimal', operator: 'between', formula1: -1000000000, formula2: 1000000000,
          allowBlank: true, showErrorMessage: true, errorTitle: 'Nilai tidak valid', error: `${c.header} harus berupa angka.`,
        };
      }
    }
  });

  const guide = wb.addWorksheet('Petunjuk');
  guide.getColumn(1).width = 26;
  guide.getColumn(2).width = 90;
  guide.addRow(['PETUNJUK PENGISIAN TEMPLATE LAPORAN HM']).font = { bold: true, size: 13 };
  guide.addRow([]);
  [
    'Isi data pada sheet "' + T.sheetName + '", mulai dari baris ke-2. Jangan mengubah nama, urutan, atau menghapus kolom.',
    'Kolom berwarna biru tua wajib diisi. Kolom berwarna biru muda bersifat opsional.',
    'No Lambung harus sesuai dengan daftar unit resmi. Jika ada unit yang tidak terdaftar, seluruh file akan ditolak saat diunggah.',
    'HM Akhir tidak boleh lebih kecil dari HM Awal. KM Akhir tidak boleh lebih kecil dari KM Awal.',
    'Jika Jam Breakdown lebih dari 0, kolom Justifikasi Breakdown wajib diisi.',
    'Pastikan tidak ada sel yang berisi galat Excel (#REF!, #VALUE!, dan sejenisnya).',
    'Kombinasi Tanggal + Shift + No Lambung tidak boleh muncul dua kali dalam satu file.',
    'Simpan sebagai .xlsx (bukan .xls atau .csv) sebelum diunggah.',
  ].forEach((t, i) => guide.addRow([`${i + 1}.`, t]));
  guide.addRow([]);
  guide.addRow(['Kolom', 'Keterangan']).font = { bold: true };
  const typeLabel = { text: 'Teks', number: 'Angka', date: 'Tanggal (contoh 22-Oct-26 atau 2026-10-22)', unit: 'Teks, harus terdaftar pada daftar unit resmi' };
  T.columns.forEach((c) => guide.addRow([c.header, `${c.required ? 'WAJIB' : 'Opsional'} · ${typeLabel[c.type]}`]));
  guide.eachRow((row) => { row.alignment = { vertical: 'top', wrapText: true }; });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = { buildTemplateBuffer };
