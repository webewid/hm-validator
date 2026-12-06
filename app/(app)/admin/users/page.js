'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDateTime } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, Guard, Modal, PageHead, Spinner } from '@/components/ui';

export default function UsersPage() {
  return (
    <Guard perm="users.view">
      <Users />
    </Guard>
  );
}

const EMPTY = { name: '', username: '', password: '', role_id: '', department_id: '', is_active: true };

function Users() {
  const { can, user: me } = useAuth();
  const [rows, setRows] = useState(null);
  const [lookups, setLookups] = useState({ departments: [], roles: [] });
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [u, l] = await Promise.all([api('/users'), api('/meta/lookups')]);
      setRows(u.data); setLookups(l);
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    setSaving(true); setFormError('');
    const body = {
      name: editing.name, username: editing.username, role_id: Number(editing.role_id),
      department_id: editing.department_id ? Number(editing.department_id) : null, is_active: editing.is_active,
    };
    if (editing.password) body.password = editing.password;
    try {
      if (editing.id) await api(`/users/${editing.id}`, { method: 'PUT', body });
      else await api('/users', { method: 'POST', body });
      setEditing(null); load();
    } catch (err) { setFormError(err.message); } finally { setSaving(false); }
  }

  async function remove(u) {
    if (!window.confirm(`Hapus pengguna ${u.name}? Jika sudah punya riwayat upload, nonaktifkan saja.`)) return;
    setError('');
    try { await api(`/users/${u.id}`, { method: 'DELETE' }); load(); } catch (e) { setError(e.message); }
  }

  return (
    <>
      <PageHead title="Pengguna" sub="Kelola akun, role, dan departemen pengguna.">
        {can('users.create') && <button className="btn btn-primary" onClick={() => { setFormError(''); setEditing({ ...EMPTY, role_id: lookups.roles.find((r) => r.name === 'User')?.id || '' }); }}>+ Tambah pengguna</button>}
      </PageHead>
      <Alert>{error}</Alert>
      <div className="card">
        {!rows && !error && <Spinner />}
        {rows && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Departemen</th><th>Status</th><th>Login terakhir</th><th /></tr></thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.username}</td>
                    <td>{u.role_name}</td>
                    <td>{u.department_name || '-'}</td>
                    <td>{u.is_active ? <span className="badge badge-green">Aktif</span> : <span className="badge badge-gray">Nonaktif</span>}</td>
                    <td>{fmtDateTime(u.last_login_at)}</td>
                    <td>
                      <div className="row-actions">
                        {can('users.update') && <button className="btn btn-sm" onClick={() => { setFormError(''); setEditing({ ...u, password: '', department_id: u.department_id || '' }); }}>Ubah</button>}
                        {can('users.delete') && u.id !== me.id && <button className="btn btn-sm btn-danger" onClick={() => remove(u)}>Hapus</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && (
        <Modal title={editing.id ? 'Ubah pengguna' : 'Tambah pengguna'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <Alert>{formError}</Alert>
            <Field label="Nama lengkap"><input type="text" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required autoFocus /></Field>
            <Field label="Username"><input type="text" value={editing.username} onChange={(e) => setEditing({ ...editing, username: e.target.value })} required autoComplete="off" /></Field>
            <Field label={editing.id ? 'Password baru' : 'Password'} hint={editing.id ? 'Kosongkan jika tidak ingin mengubah. Minimal 8 karakter.' : 'Minimal 8 karakter.'}>
              <input type="password" value={editing.password} onChange={(e) => setEditing({ ...editing, password: e.target.value })} required={!editing.id} autoComplete="new-password" />
            </Field>
            <Field label="Role">
              <select value={editing.role_id} onChange={(e) => setEditing({ ...editing, role_id: e.target.value })} required>
                <option value="">— pilih role —</option>
                {lookups.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
            <Field label="Departemen" hint="Pengguna biasa hanya melihat dan mengunggah laporan departemennya sendiri.">
              <select value={editing.department_id} onChange={(e) => setEditing({ ...editing, department_id: e.target.value })}>
                <option value="">— tanpa departemen —</option>
                {lookups.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
            <label className="check"><input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Akun aktif</label>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Batal</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
