'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Alert, Field, PageHead } from '@/components/ui';

export default function AccountPage() {
  const { user } = useAuth();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setOk('');
    if (form.new_password !== form.confirm) return setError('Konfirmasi password tidak sama.');
    setBusy(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: { current_password: form.current_password, new_password: form.new_password } });
      setOk('Password berhasil diubah.');
      setForm({ current_password: '', new_password: '', confirm: '' });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="Akun Saya" />
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Profil</h2>
          <dl className="kv">
            <dt>Nama</dt><dd>{user.name}</dd>
            <dt>Username</dt><dd>{user.username}</dd>
            <dt>Role</dt><dd>{user.role}</dd>
            <dt>Departemen</dt><dd>{user.departmentName || '-'}</dd>
          </dl>
        </div>
        <form className="card" onSubmit={submit}>
          <h2>Ganti password</h2>
          <Alert>{error}</Alert>
          <Alert type="success">{ok}</Alert>
          <Field label="Password saat ini"><input type="password" value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} required autoComplete="current-password" /></Field>
          <Field label="Password baru" hint="Minimal 8 karakter."><input type="password" value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} required minLength={8} autoComplete="new-password" /></Field>
          <Field label="Ulangi password baru"><input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required autoComplete="new-password" /></Field>
          <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Ubah password'}</button></div>
        </form>
      </div>
    </>
  );
}
