// Daftar izin per menu. Izin disimpan sebagai "<menu>.<aksi>", contoh: units.create
const GROUPS = [
  { key: 'dashboard', label: 'Dashboard', actions: [['view', 'Lihat dashboard'], ['view_all', 'Lihat semua departemen']] },
  { key: 'uploads', label: 'Upload Laporan', actions: [['create', 'Upload laporan'], ['template', 'Unduh template']] },
  { key: 'history', label: 'Riwayat Upload', actions: [['view', 'Lihat riwayat'], ['view_all', 'Lihat semua departemen'], ['download', 'Unduh berkas'], ['delete', 'Hapus riwayat']] },
  { key: 'units', label: 'Master Unit', actions: [['view', 'Lihat'], ['create', 'Tambah'], ['update', 'Ubah'], ['delete', 'Hapus'], ['import', 'Impor dari Excel']] },
  { key: 'departments', label: 'Master Departemen', actions: [['view', 'Lihat'], ['create', 'Tambah'], ['update', 'Ubah'], ['delete', 'Hapus']] },
  { key: 'users', label: 'Admin: Pengguna', actions: [['view', 'Lihat'], ['create', 'Tambah'], ['update', 'Ubah / reset password'], ['delete', 'Hapus']] },
  { key: 'roles', label: 'Admin: Role & Izin', actions: [['view', 'Lihat'], ['create', 'Tambah'], ['update', 'Ubah'], ['delete', 'Hapus']] },
];

const ALL = GROUPS.flatMap((g) => g.actions.map(([a]) => `${g.key}.${a}`));

const ADMIN_DEFAULT = ALL.filter((p) => !['users.delete', 'roles.create', 'roles.update', 'roles.delete'].includes(p));
const USER_DEFAULT = ['dashboard.view', 'uploads.create', 'uploads.template', 'history.view', 'history.download'];

module.exports = { GROUPS, ALL, ADMIN_DEFAULT, USER_DEFAULT };
