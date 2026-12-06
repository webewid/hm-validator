'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { Spinner } from './ui';
import Image from 'next/image';

const NAV = [
  { section: null, items: [
    { href: '/', label: 'Dashboard', perm: 'dashboard.view', icon: '▦' },
    { href: '/upload', label: 'Upload Laporan', perm: 'uploads.create', icon: '⬆' },
    { href: '/history', label: 'Riwayat Upload', perm: 'history.view', icon: '☰' },
  ] },
  { section: 'Master Data', items: [
    { href: '/master/units', label: 'Unit', perm: 'units.view', icon: '⛟' },
    { href: '/master/departments', label: 'Departemen', perm: 'departments.view', icon: '▣' },
  ] },
  { section: 'Admin', items: [
    { href: '/admin/users', label: 'Pengguna', perm: 'users.view', icon: '☺' },
    { href: '/admin/roles', label: 'Role & Izin', perm: 'roles.view', icon: '⚿' },
  ] },
];

export default function Shell({ children }) {
  const { user, loading, can, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => { if (!loading && !user) router.replace('/login'); }, [loading, user, router]);
  useEffect(() => { setOpen(false); }, [pathname]);

  if (loading || !user) return <Spinner text="Memuat aplikasi…" />;

  const active = (href) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <Image 
              src="/img/logo.png" 
              alt="Logo MCC" 
              width={40} 
              height={40} 
              style={{ objectFit: 'contain' }}
              priority
            />
          </div>
          <div>
            <div className="brand-title">MCC</div>
            <div className="brand-sub">Monitoring Control Center</div>
          </div>
        </div>
        <nav>
          {NAV.map((group, i) => {
            const items = group.items.filter((it) => can(it.perm));
            if (!items.length) return null;
            return (
              <div key={i} className="nav-group">
                {group.section && <div className="nav-section">{group.section}</div>}
                {items.map((it) => (
                  <Link key={it.href} href={it.href} className={`nav-link ${active(it.href) ? 'active' : ''}`}>
                    <span className="nav-icon" aria-hidden="true">{it.icon}</span>{it.label}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <Link href="/account" className="user-box">
            <div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div>
            <div className="user-meta">
              <strong>{user.name}</strong>
              <span>{user.role}{user.departmentName ? ` · ${user.departmentName}` : ''}</span>
            </div>
          </Link>
          <button className="btn btn-ghost btn-block" onClick={logout}>Keluar</button>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="btn-icon menu-btn" onClick={() => setOpen(true)} aria-label="Buka menu">☰</button>
          <span className="topbar-title">MCE Data Control</span>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
