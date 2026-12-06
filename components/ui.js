'use client';
import { useEffect } from 'react';
import { useAuth } from './AuthContext';

const STATUS = {
  valid: ['Valid', 'green'],
  perlu_perbaikan: ['Perlu koreksi', 'red'],
  perlu_diperbaiki: ['Perlu koreksi', 'red'],
  perlu_koreksi: ['Perlu koreksi', 'red'],
  belum_masuk: ['Belum masuk', 'amber'],
  ditolak: ['Ditolak', 'dark'],
};

export function StatusBadge({ status }) {
  const [label, tone] = STATUS[status] || [status, 'gray'];
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

export function Alert({ type = 'error', children, onClose }) {
  if (!children) return null;
  return (
    <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && <button className="alert-x" onClick={onClose} aria-label="Tutup">×</button>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Tutup">×</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <div className="pager muted">{total} data</div>;
  return (
    <div className="pager">
      <span className="muted">{total} data · halaman {page} dari {pages}</span>
      <div>
        <button className="btn btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Sebelumnya</button>
        <button className="btn btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Berikutnya</button>
      </div>
    </div>
  );
}

export function Guard({ perm, children }) {
  const { can } = useAuth();
  if (!can(perm)) {
    return (
      <div className="card empty">
        <h3>Akses dibatasi</h3>
        <p className="muted">Akun Anda tidak memiliki izin untuk membuka halaman ini.</p>
      </div>
    );
  }
  return children;
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      <div className="page-actions">{children}</div>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Spinner({ text = 'Memuat…' }) {
  return <div className="loading">{text}</div>;
}
