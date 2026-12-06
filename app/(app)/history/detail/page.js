'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { api, fmtDateTime, fmtPeriod, fmtSize } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Guard, PageHead, Spinner, StatusBadge } from '@/components/ui';

export default function DetailPage() {
  return (
    <Guard perm="history.view">
      <Suspense fallback={<Spinner />}>
        <Detail />
      </Suspense>
    </Guard>
  );
}

function Detail() {
  const id = useSearchParams().get('id');
  const { can } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    try {
      const f = sessionStorage.getItem('flash');
      if (f) { setFlash(JSON.parse(f)); sessionStorage.removeItem('flash'); }
    } catch { /* abaikan */ }
    if (!/^\d+$/.test(id || '')) { setError('ID upload tidak valid'); return; }
    api(`/uploads/${id}`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  const shown = useMemo(() => (data ? data.findings.filter((f) => filter === 'all' || f.severity === filter) : []), [data, filter]);

  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  const u = data.upload;

  return (
    <>
      <PageHead title={`Upload #${u.id}`} sub={`${u.department_name} · ${fmtPeriod(u.period)}`}>
        <Link className="btn" href="/history">← Riwayat</Link>
        {u.has_file && can('history.download') && <a className="btn btn-primary" href={`/api/uploads/${u.id}/download`}>Unduh berkas</a>}
      </PageHead>
      {flash && <Alert type={flash.type === 'success' ? 'success' : flash.type === 'warn' ? 'warn' : 'error'} onClose={() => setFlash(null)}>{flash.text}</Alert>}
      {u.status === 'ditolak' && <Alert>Upload ditolak dan berkas tidak disimpan. {u.note}</Alert>}

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Ringkasan</h2>
          <dl className="kv">
            <dt>Status</dt><dd><StatusBadge status={u.status} /></dd>
            <dt>File</dt><dd>{u.original_name} <span className="muted">({fmtSize(u.file_size)})</span></dd>
            <dt>Diunggah oleh</dt><dd>{u.user_name}</dd>
            <dt>Waktu</dt><dd>{fmtDateTime(u.created_at)}</dd>
            <dt>Jumlah baris</dt><dd>{u.total_rows}</dd>
            <dt>Temuan</dt><dd><span className="sev-error">{u.error_count} kesalahan</span> · <span className="sev-warning">{u.warning_count} peringatan</span></dd>
          </dl>
        </div>
        <div className="card">
          <h2>Jenis temuan</h2>
          {data.summary.length === 0 ? <p className="muted">Tidak ada temuan.</p> : data.summary.map((s) => (
            <span key={`${s.code}-${s.severity}`} className="chip"><span className={`sev-${s.severity}`}>{s.count}×</span> {s.label}</span>
          ))}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Rincian temuan</h2>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 'auto' }} aria-label="Filter temuan">
            <option value="all">Semua</option>
            <option value="error">Kesalahan</option>
            <option value="warning">Peringatan</option>
          </select>
        </div>
        {data.truncated && <Alert type="info">Menampilkan {data.findings.length} temuan pertama dari {u.error_count + u.warning_count}. Perbaiki lalu unggah ulang untuk melihat sisanya.</Alert>}
        {shown.length === 0 ? <p className="muted">Tidak ada temuan untuk ditampilkan.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Baris</th><th>Kolom</th><th>Jenis</th><th>Keterangan</th></tr></thead>
              <tbody>
                {shown.map((f, i) => (
                  <tr key={i}>
                    <td>{f.row_no ?? '-'}</td>
                    <td>{f.column_name || '-'}</td>
                    <td><span className={`sev-${f.severity}`}>{f.severity === 'error' ? 'Kesalahan' : 'Peringatan'}</span></td>
                    <td>{f.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
