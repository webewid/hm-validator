'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, Guard, Modal, PageHead, Pagination, Spinner } from '@/components/ui';

export default function UnitsPage() {
  return (
    <Guard perm="units.view">
      <Units />
    </Guard>
  );
}

const EMPTY = { unit_code: '', unit_name: '', unit_type: '', is_active: true };

function Units() {
  const { can } = useAuth();
  const importRef = useRef(null);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [editing, setEditing] = useState(null); // {id?, ...fields}
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await api(`/units?q=${encodeURIComponent(search)}&page=${page}&pageSize=20`));
    } catch (e) {
      setError(e.message);
    }
  }, [search, page]);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    const body = { unit_code: editing.unit_code, unit_name: editing.unit_name || null, unit_type: editing.unit_type || null, is_active: editing.is_active };
    try {
      if (editing.id) await api(`/units/${editing.id}`, { method: 'PUT', body });
      else await api('/units', { method: 'POST', body });
      setEditing(null);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(u) {
    if (!window.confirm(`Hapus unit ${u.unit_code}?`)) return;
    try { await api(`/units/${u.id}`, { method: 'DELETE' }); load(); } catch (e) { setError(e.message); }
  }

  async function doImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(''); setInfo('');
    const form = new FormData();
    form.append('file', file);
    try {
      const r = await api('/units/import', { method: 'POST', form });
      setInfo(`Impor selesai: ${r.added} unit ditambahkan, ${r.skipped} sudah ada (dilewati), ${r.invalid} baris tidak valid.`);
      setPage(1); load();
    } catch (err) {
      setError(err.message);
    } finally {
      e.target.value = '';
    }
  }

  return (
    <>
      <PageHead title="Master Unit" sub="Daftar unit resmi. Laporan yang memuat unit di luar daftar ini akan ditolak.">
        {can('units.import') && (
          <>
            <input ref={importRef} type="file" accept=".xlsx" onChange={doImport} hidden />
            <button className="btn" onClick={() => importRef.current?.click()}>Impor dari Excel</button>
          </>
        )}
        {can('units.create') && <button className="btn btn-primary" onClick={() => { setFormError(''); setEditing({ ...EMPTY }); }}>+ Tambah unit</button>}
      </PageHead>
      <Alert type="success" onClose={() => setInfo('')}>{info}</Alert>
      <Alert>{error}</Alert>
      <div className="card">
        <form className="filters" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(q); }}>
          <Field label="Cari unit"><input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="No lambung, nama, atau tipe" /></Field>
          <button className="btn">Cari</button>
        </form>
        {can('units.import') && <p className="muted" style={{ fontSize: 12 }}>Format impor: file .xlsx dengan kolom <strong>No Lambung</strong> (wajib), serta <strong>Nama Unit</strong> dan <strong>Tipe</strong> (opsional).</p>}
        {!data && !error && <Spinner />}
        {data && (data.data.length === 0 ? <p className="muted">Belum ada unit.</p> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>No Lambung</th><th>Nama Unit</th><th>Tipe</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {data.data.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.unit_code}</strong></td>
                      <td>{u.unit_name || '-'}</td>
                      <td>{u.unit_type || '-'}</td>
                      <td>{u.is_active ? <span className="badge badge-green">Aktif</span> : <span className="badge badge-gray">Nonaktif</span>}</td>
                      <td>
                        <div className="row-actions">
                          {can('units.update') && <button className="btn btn-sm" onClick={() => { setFormError(''); setEditing({ ...u, unit_name: u.unit_name || '', unit_type: u.unit_type || '' }); }}>Ubah</button>}
                          {can('units.delete') && <button className="btn btn-sm btn-danger" onClick={() => remove(u)}>Hapus</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ))}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Ubah unit' : 'Tambah unit'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <Alert>{formError}</Alert>
            <Field label="No Lambung" hint="Contoh: FT 08. Spasi dan huruf besar/kecil tidak dibedakan saat pencocokan."><input type="text" value={editing.unit_code} onChange={(e) => setEditing({ ...editing, unit_code: e.target.value })} required autoFocus /></Field>
            <Field label="Nama Unit"><input type="text" value={editing.unit_name} onChange={(e) => setEditing({ ...editing, unit_name: e.target.value })} /></Field>
            <Field label="Tipe"><input type="text" value={editing.unit_type} onChange={(e) => setEditing({ ...editing, unit_type: e.target.value })} /></Field>
            <label className="check"><input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Unit aktif (hanya unit aktif yang diterima saat upload)</label>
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
