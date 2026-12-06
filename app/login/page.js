'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Alert, Field } from '@/components/ui';
import Image from 'next/image';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', { method: 'POST', body: { username, password } });
      router.replace('/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <section className="login-side">
        <Image 
          src="/img/logo.png" 
          alt="Logo MCC" 
          width={100} 
          height={100} 
          style={{ objectFit: 'contain' }}
          priority
        />
        <h1>MCC - Monitoring Control Center</h1>
        <p>Pusat kontrol alur data: satu tampilan untuk mengetahui apakah laporan sudah masuk, lengkap, tervalidasi, dan siap digunakan untuk reporting.</p>
        <ul>
          <li>Satu sumber data resmi</li>
          <li>Validasi otomatis sebelum reporting</li>
          <li>Riwayat unggahan terlacak</li>
        </ul>
      </section>
      <section className="login-form">
        <form className="login-box" onSubmit={submit}>
          <h2>Masuk</h2>
          <p className="muted" style={{ marginTop: 0 }}>Gunakan akun yang diberikan administrator.</p>
          <Alert>{error}</Alert>
          <Field label="Username">
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
          </Field>
          <Field label="Password">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</button>
        </form>
      </section>
    </div>
  );
}
