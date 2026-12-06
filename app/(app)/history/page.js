'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDateTime, fmtPeriod, fmtSize } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, Guard, PageHead, Pagination, Spinner, StatusBadge } from '@/components/ui';

export default function HistoryPage() {
  return (
    <Guard perm="history.view">
      <History />
    </Guard>
  );
}

function History() {
  const { can } = useAuth();
  const [filters, setFilters] = useState({ period: '', department_id: '', status: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const q = new URLSearchParams({ page: String(page), pageSize: '20' });
    Object.entries(filters).forEach(([k, v]) => v && q.set(k, v));
    try {
      setData(await api(`/uploads?${q}`));
    } catch (e) {
      setError(e.message);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (can('history.view_all')) api('/meta/lookups').then((d) => setDepartments(d.departments)).catch(() => {});
  }, [can]);

  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };

  async function remove(u) {
    if (!window.confirm(`Hapus riwayat upload #${u.id} (${u.original_name})? Berkas ikut dihapus dari storage.`)) return;
    try {
      await api(`/uploads/${u.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <>
      <PageHead title="Riwayat Upload" sub="Catatan seluruh unggahan laporan: siapa, kapan, dan hasil validasinya." />
      <div className="card">
        <div className="filters">
          <Field label="Periode"><input type="month" value={filters.period} onChange={set('period')} /></Field>
          {can('history.view_all') && (
            <Field label="Departemen">
              <select value={filters.department_id} onChange={set('department_id')}>
                <option value="">Semua</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Status">
            <select value={filters.status} onChange={set('status')}>
              <option value="">Semua</option>
              <option value="valid">Valid</option>
              <option value="perlu_perbaikan">Perlu koreksi</option>
              <option value="ditolak">Ditolak</option>
            </select>
          </Field>
          <button className="btn" onClick={() => { setFilters({ period: '', department_id: '', status: '' }); setPage(1); }}>Reset</button>
        </div>
        <Alert>{error}</Alert>
        {!data && !error && <Spinner />}
        {data && (data.data.length === 0 ? <p className="muted">Belum ada riwayat upload.</p> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Waktu</th><th>Departemen</th><th>Periode</th><th>File</th><th>Oleh</th><th>Status</th><th className="num">Baris</th><th className="num">Temuan</th><th /></tr></thead>
                <tbody>
                  {data.data.map((u) => (
                    <tr key={u.id}>
                      <td>{u.id}</td>
                      <td>{fmtDateTime(u.created_at)}</td>
                      <td>{u.department_name}</td>
                      <td>{fmtPeriod(u.period)}</td>
                      <td>{u.original_name}<div className="muted" style={{ fontSize: 12 }}>{fmtSize(u.file_size)}</div></td>
                      <td>{u.user_name}</td>
                      <td><StatusBadge status={u.status} /></td>
                      <td className="num">{u.total_rows}</td>
                      <td className="num">{u.error_count + u.warning_count}</td>
                      <td>
                        <div className="row-actions">
                          <Link className="btn btn-sm" href={`/history/detail?id=${u.id}`}>Detail</Link>
                          {u.has_file && can('history.download') && <a className="btn btn-sm" href={`/api/uploads/${u.id}/download`}>Unduh</a>}
                          {can('history.delete') && <button className="btn btn-sm btn-danger" onClick={() => remove(u)}>Hapus</button>}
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
    </>
  );
}
