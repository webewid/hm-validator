'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, Guard, Modal, PageHead, Spinner } from '@/components/ui';

export default function DepartmentsPage() {
  return (
    <Guard perm="departments.view">
      <Departments />
    </Guard>
  );
}

const EMPTY = { name: '', code: '', is_reporting: true, is_active: true };

function Departments() {
  const { can } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { setRows((await api('/departments')).data); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    setSaving(true); setFormError('');
    const body = { name: editing.name, code: editing.code || null, is_reporting: editing.is_reporting, is_active: editing.is_active };
    try {
      if (editing.id) await api(`/departments/${editing.id}`, { method: 'PUT', body });
      else await api('/departments', { method: 'POST', body });
      setEditing(null); load();
    } catch (err) { setFormError(err.message); } finally { setSaving(false); }
  }

  async function remove(d) {
    if (!window.confirm(`Hapus departemen ${d.name}?`)) return;
    setError('');
    try { await api(`/departments/${d.id}`, { method: 'DELETE' }); load(); } catch (e) { setError(e.message); }
  }

  return (
    <>
      <PageHead title="Master Departemen" sub="Departemen pelapor menentukan jumlah “laporan wajib” pada dashboard.">
        {can('departments.create') && <button className="btn btn-primary" onClick={() => { setFormError(''); setEditing({ ...EMPTY }); }}>+ Tambah departemen</button>}
      </PageHead>
      <Alert>{error}</Alert>
      <div className="card">
        {!rows && !error && <Spinner />}
        {rows && (rows.length === 0 ? <p className="muted">Belum ada departemen.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Nama</th><th>Kode</th><th>Pelapor</th><th>Status</th><th className="num">Pengguna</th><th /></tr></thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong></td>
                    <td>{d.code || '-'}</td>
                    <td>{d.is_reporting ? 'Ya (wajib lapor)' : 'Tidak'}</td>
                    <td>{d.is_active ? <span className="badge badge-green">Aktif</span> : <span className="badge badge-gray">Nonaktif</span>}</td>
                    <td className="num">{d.user_count}</td>
                    <td>
                      <div className="row-actions">
                        {can('departments.update') && <button className="btn btn-sm" onClick={() => { setFormError(''); setEditing({ ...d, code: d.code || '' }); }}>Ubah</button>}
                        {can('departments.delete') && <button className="btn btn-sm btn-danger" onClick={() => remove(d)}>Hapus</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      {editing && (
        <Modal title={editing.id ? 'Ubah departemen' : 'Tambah departemen'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <Alert>{formError}</Alert>
            <Field label="Nama departemen"><input type="text" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required autoFocus /></Field>
            <Field label="Kode (opsional)"><input type="text" value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value })} maxLength={20} /></Field>
            <label className="check"><input type="checkbox" checked={editing.is_reporting} onChange={(e) => setEditing({ ...editing, is_reporting: e.target.checked })} /> Departemen pelapor (dihitung sebagai laporan wajib)</label>
            <label className="check"><input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Aktif</label>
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
