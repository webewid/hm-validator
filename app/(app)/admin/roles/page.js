'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, Guard, Modal, PageHead, Spinner } from '@/components/ui';

export default function RolesPage() {
  return (
    <Guard perm="roles.view">
      <Roles />
    </Guard>
  );
}

function Roles() {
  const { can, user: me } = useAuth();
  const [roles, setRoles] = useState(null);
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([api('/roles'), api('/meta/permissions')]);
      setRoles(r.data); setGroups(p.groups);
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = (perm) => setEditing((e) => ({ ...e, permissions: e.permissions.includes(perm) ? e.permissions.filter((p) => p !== perm) : [...e.permissions, perm] }));
  const toggleGroup = (g, on) => setEditing((e) => {
    const perms = g.actions.map((a) => a.permission);
    const rest = e.permissions.filter((p) => !perms.includes(p));
    return { ...e, permissions: on ? [...rest, ...perms.filter((p) => me.isSuper || me.permissions.includes(p))] : rest };
  });

  async function save(e) {
    e.preventDefault();
    setSaving(true); setFormError('');
    const body = { name: editing.name, description: editing.description || null, permissions: editing.permissions };
    try {
      if (editing.id) await api(`/roles/${editing.id}`, { method: 'PUT', body });
      else await api('/roles', { method: 'POST', body });
      setEditing(null); load();
    } catch (err) { setFormError(err.message); } finally { setSaving(false); }
  }

  async function remove(r) {
    if (!window.confirm(`Hapus role ${r.name}?`)) return;
    setError('');
    try { await api(`/roles/${r.id}`, { method: 'DELETE' }); load(); } catch (e) { setError(e.message); }
  }

  const canGrant = (perm) => me.isSuper || me.permissions.includes(perm);

  return (
    <>
      <PageHead title="Role & Izin" sub="Atur izin akses per menu untuk setiap role. Role baru dapat dibuat sesuai kebutuhan.">
        {can('roles.create') && <button className="btn btn-primary" onClick={() => { setFormError(''); setEditing({ name: '', description: '', permissions: [] }); }}>+ Tambah role</button>}
      </PageHead>
      <Alert>{error}</Alert>
      <div className="card">
        {!roles && !error && <Spinner />}
        {roles && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Role</th><th>Keterangan</th><th className="num">Izin</th><th className="num">Pengguna</th><th /></tr></thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.name}</strong> {r.is_super && <span className="badge badge-dark">Akses penuh</span>} {r.is_system && !r.is_super && <span className="badge badge-gray">Bawaan</span>}</td>
                    <td>{r.description || '-'}</td>
                    <td className="num">{r.is_super ? 'Semua' : r.permissions.length}</td>
                    <td className="num">{r.user_count}</td>
                    <td>
                      <div className="row-actions">
                        {can('roles.update') && !r.is_super && <button className="btn btn-sm" onClick={() => { setFormError(''); setEditing({ ...r, description: r.description || '' }); }}>Atur izin</button>}
                        {can('roles.delete') && !r.is_system && <button className="btn btn-sm btn-danger" onClick={() => remove(r)}>Hapus</button>}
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
        <Modal title={editing.id ? `Atur izin: ${editing.name}` : 'Tambah role'} onClose={() => setEditing(null)} wide>
          <form onSubmit={save}>
            <Alert>{formError}</Alert>
            <div className="grid grid-2">
              <Field label="Nama role"><input type="text" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required autoFocus /></Field>
              <Field label="Keterangan"><input type="text" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field>
            </div>
            <p className="muted" style={{ margin: '4px 0 10px' }}>Centang izin yang boleh dilakukan role ini pada tiap menu. Izin “semua departemen” memperluas data yang terlihat ke seluruh departemen.{!me.isSuper && ' Anda hanya dapat memberikan izin yang Anda miliki.'}</p>
            <div className="perm-grid">
              {groups.map((g) => {
                const allOn = g.actions.every((a) => editing.permissions.includes(a.permission));
                return (
                  <div key={g.key} className="perm-card">
                    <div className="perm-card-head">
                      <strong>{g.label}</strong>
                      <button type="button" className="link-btn" onClick={() => toggleGroup(g, !allOn)}>{allOn ? 'Kosongkan' : 'Pilih semua'}</button>
                    </div>
                    {g.actions.map((a) => (
                      <label key={a.permission} className="check" style={{ opacity: canGrant(a.permission) ? 1 : 0.5 }}>
                        <input type="checkbox" checked={editing.permissions.includes(a.permission)} disabled={!canGrant(a.permission)} onChange={() => toggle(a.permission)} />
                        {a.label}
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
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
