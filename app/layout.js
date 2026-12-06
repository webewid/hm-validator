import './globals.css';

export const metadata = {
  title: 'MCC · Monitoring Control Center',
  description: 'Platform validasi dan monitoring laporan antar departemen',
  icons: {
    icon: '/img/logo.png', // atau '/favicon.ico', '/icon.svg'
    apple: '/img/logo.png', // opsional untuk perangkat iOS
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
