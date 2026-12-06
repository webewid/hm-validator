'use client';
import { AuthProvider } from '@/components/AuthContext';
import Shell from '@/components/Shell';

export default function AppLayout({ children }) {
  return (
    <AuthProvider>
      <Shell>{children}</Shell>
    </AuthProvider>
  );
}
