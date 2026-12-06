// =====================================================================
// DEFINISI TEMPLATE BAKU LAPORAN HM
// Bagian ini adalah satu-satunya tempat yang perlu diubah ketika template
// resmi dari klien sudah final: nama kolom, kolom wajib, dan batas nilai.
// =====================================================================
module.exports = {
  sheetName: 'Laporan HM',
  headerScanRows: 20, // baris header dicari di N baris pertama sheet
  maxRows: 5000, // batas jumlah baris data per file
  maxScanRows: 30000, // batas baris yang dipindai (file dengan format sampai ratusan ribu baris kosong)
  maxHmPerRow: 24, // HM Akhir - HM Awal lebih dari ini dianggap tidak wajar (peringatan)
  maxFindingsStored: 1000, // temuan yang disimpan per upload (jumlah total tetap dihitung)

  // type: text | number | date | unit
  columns: [
    { key: 'tanggal', header: 'Tanggal', type: 'date', required: true, width: 14 },
    { key: 'shift', header: 'Shift', type: 'text', required: true, width: 8 },
    { key: 'unit', header: 'No Lambung', type: 'unit', required: true, width: 14 },
    { key: 'operator', header: 'Nama Operator / Driver', type: 'text', required: true, width: 26 },
    { key: 'area', header: 'Area Kerja', type: 'text', required: true, width: 14 },
    { key: 'hm_awal', header: 'HM Awal', type: 'number', required: true, width: 12 },
    { key: 'hm_akhir', header: 'HM Akhir', type: 'number', required: true, width: 12 },
    { key: 'cek_hm', header: 'Cek HM', type: 'number', width: 10 },
    { key: 'hm_jam_kerja', header: 'HM (Jam Kerja Shift)', type: 'number', width: 14 },
    { key: 'jam_breakdown', header: 'Jam Breakdown', type: 'number', width: 14 },
    { key: 'jam_standby', header: 'Jam Standby', type: 'number', width: 12 },
    { key: 'km_awal', header: 'KM Awal', type: 'number', width: 12 },
    { key: 'km_akhir', header: 'KM Akhir', type: 'number', width: 12 },
    { key: 'cek_km', header: 'Cek KM', type: 'number', width: 10 },
    { key: 'kegiatan', header: 'Kegiatan Unit', type: 'text', width: 22 },
    { key: 'justifikasi', header: 'Justifikasi Breakdown', type: 'text', width: 30 },
  ],
};

// Label ringkas untuk dashboard dan riwayat
module.exports.CODE_LABELS = {
  HEADER_MISSING: 'Kolom template tidak sesuai',
  TOO_MANY_ROWS: 'Jumlah baris melebihi batas',
  UNIT_UNREGISTERED: 'Unit tidak terdaftar',
  REQUIRED_EMPTY: 'Kolom wajib kosong',
  EXCEL_ERROR: 'Sel berisi galat Excel (#REF!, dll.)',
  NOT_NUMERIC: 'Nilai bukan angka',
  BAD_DATE: 'Format tanggal tidak valid',
  HM_AKHIR_LT_AWAL: 'HM Akhir lebih kecil dari HM Awal',
  KM_AKHIR_LT_AWAL: 'KM Akhir lebih kecil dari KM Awal',
  BREAKDOWN_NO_JUSTIFICATION: 'Breakdown tanpa justifikasi',
  DUPLICATE_ROW: 'Data ganda',
  HM_TOO_LARGE: 'Selisih HM tidak wajar',
  DATE_OUT_OF_PERIOD: 'Tanggal di luar periode',
};
