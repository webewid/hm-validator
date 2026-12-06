'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDateTime, fmtPeriod, thisMonth } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Guard, PageHead, Spinner, StatusBadge } from '@/components/ui';

function Stat({ label, value, sub, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-sub">{sub}</div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Guard perm="dashboard.view">
      <Dashboard />
    </Guard>
  );
}

function Dashboard() {
  const { can } = useAuth();
  const [period, setPeriod] = useState(thisMonth());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await api(`/dashboard?period=${period}`));
    } catch (e) {
      setError(e.message);
    }
  }, [period]);

  useEffect(() => { load(); }, [load]);

  const t = data?.totals;
  return (
    <>
      <PageHead title="Dashboard" sub={`Ringkasan status laporan · ${fmtPeriod(period)}`}>
        <input type="month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} aria-label="Periode" style={{ width: 'auto' }} />
        <button className="btn" onClick={load}>Muat ulang</button>
      </PageHead>
      <Alert>{error}</Alert>
      {!data && !error && <Spinner />}
      {data && (
        <>
          <div className="grid grid-4" style={{ marginBottom: 18 }}>
            <Stat label="Laporan wajib" value={t.wajib} sub="Departemen pelapor" />
            <Stat label="Sudah valid" value={t.valid} sub="Siap digunakan" tone="green" />
            <Stat label="Perlu diperbaiki" value={t.perlu_diperbaiki} sub="Ada temuan validasi" tone="red" />
            <Stat label="Belum masuk" value={t.belum_masuk} sub="Menunggu laporan" tone="amber" />
          </div>

          <div className="card">
            <h2>Status per departemen</h2>
            {data.departments.length === 0 ? (
              <p className="muted">Belum ada departemen pelapor yang terdaftar pada cakupan akun Anda.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Departemen</th><th>Status</th><th>Aktivitas terakhir</th><th className="num">Temuan</th><th /></tr></thead>
                  <tbody>
                    {data.departments.map((d) => (
                      <tr key={d.id}>
                        <td><strong>{d.name}</strong></td>
                        <td>
                          <StatusBadge status={d.status} />{' '}
                          {d.last_rejected && <span className="badge badge-dark" title="Upload terakhir ditolak">Upload ditolak</span>}
                        </td>
                        <td>{fmtDateTime(d.last_upload_at)}</td>
                        <td className="num">{d.status === 'belum_masuk' ? '-' : d.error_count}</td>
                        <td className="num">{d.upload_id && can('history.view') && <Link href={`/history/detail?id=${d.upload_id}`}>Lihat detail</Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h2>Daftar temuan yang perlu ditindaklanjuti</h2>
            {data.findings.length === 0 ? (
              <Alert type="success">Tidak ada temuan. Semua laporan pada periode ini sudah valid.</Alert>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Temuan</th><th>Departemen</th><th className="num">Jumlah</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {data.findings.map((f, i) => (
                      <tr key={i}>
                        <td>{f.title}</td>
                        <td>{f.department}</td>
                        <td className="num">{f.count ?? '-'}</td>
                        <td><StatusBadge status={f.status} /></td>
                        <td className="num">{f.upload_id && can('history.view') && <Link href={`/history/detail?id=${f.upload_id}`}>Rincian</Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
