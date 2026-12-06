'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, fmtPeriod, thisMonth } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, Guard, PageHead } from '@/components/ui';

export default function UploadPage() {
  return (
    <Guard perm="uploads.create">
      <Upload />
    </Guard>
  );
}

function Upload() {
  const router = useRouter();
  const { user, can } = useAuth();
  const fileRef = useRef(null);
  const [period, setPeriod] = useState(thisMonth());
  const [deptId, setDeptId] = useState('');
  const [departments, setDepartments] = useState([]);
  const [spec, setSpec] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needsDept = !user.departmentId || can('history.view_all');

  useEffect(() => {
    api('/meta/template-spec').then(setSpec).catch(() => {});
    if (needsDept) api('/meta/lookups').then((d) => setDepartments(d.departments)).catch(() => {});
  }, [needsDept]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    const file = fileRef.current?.files?.[0];
    if (!file) return setError('Pilih file Excel (.xlsx) terlebih dahulu.');
    if (!file.name.toLowerCase().endsWith('.xlsx')) return setError('File harus berformat .xlsx');
    if (needsDept && !user.departmentId && !deptId) return setError('Pilih departemen tujuan.');
    const form = new FormData();
    form.append('period', period);
    if (deptId) form.append('department_id', deptId);
    form.append('file', file);
    setBusy(true);
    try {
      const r = await api('/uploads', { method: 'POST', form });
      sessionStorage.setItem('flash', JSON.stringify({ type: r.status === 'valid' ? 'success' : r.status === 'ditolak' ? 'error' : 'warn', text: r.message }));
      router.push(`/history/detail?id=${r.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Upload Laporan" sub="Unggah laporan HM sesuai template baku. Sistem langsung memeriksa isinya.">
        {can('uploads.template') && <a className="btn" href="/api/meta/template-file">Unduh template (.xlsx)</a>}
      </PageHead>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={submit}>
          <h2>Form upload</h2>
          <Alert>{error}</Alert>
          <Field label="Periode laporan" hint={`Laporan untuk ${fmtPeriod(period)}`}>
            <input type="month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} required />
          </Field>
          {needsDept && (
            <Field label="Departemen" hint={user.departmentId ? `Kosongkan untuk departemen Anda (${user.departmentName}).` : 'Pilih departemen yang laporannya diunggah.'}>
              <select value={deptId} onChange={(e) => setDeptId(e.target.value)}>
                <option value="">{user.departmentId ? `Departemen saya (${user.departmentName})` : '— pilih departemen —'}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="File laporan (.xlsx)" hint="Maksimal 10 MB. Gunakan template baku tanpa mengubah nama atau urutan kolom.">
            <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
          </Field>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Memeriksa file…' : 'Upload & validasi'}</button>
          </div>
        </form>

        <div className="card">
          <h2>Aturan validasi</h2>
          {!spec ? <p className="muted">Memuat…</p> : (
            <>
              <ul className="rules">{spec.rules.map((r) => <li key={r}>{r}</li>)}</ul>
              <h2 style={{ marginTop: 16 }}>Kolom template</h2>
              <div className="col-chips">
                {spec.columns.map((c) => <span key={c.header} className={`col-chip ${c.required ? 'req' : ''}`}>{c.header}{c.required ? ' *' : ''}</span>)}
              </div>
              <p className="muted" style={{ fontSize: 12 }}>* wajib diisi · maksimal {spec.maxRows} baris per file</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
