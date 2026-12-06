// Mode pengembangan (npm run dev): permintaan /api/* diteruskan ke backend Express.
// Mode produksi (npm run build): website diekspor menjadi file statis di folder "out"
// dan disajikan langsung oleh backend, jadi tidak perlu menjalankan server Next.js sama sekali.
const isProd = process.env.NODE_ENV === 'production';
// Jika dibuka dari HP/perangkat lain lewat IP LAN, pastikan BACKEND_URL mengarah ke IP LAN
// yang dapat dijangkau oleh server Next.js (misalnya http://192.168.1.50:4000).
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';

/** @type {import('next').NextConfig} */
const nextConfig = isProd
  ? {
      output: 'export',
      images: { unoptimized: true },
      poweredByHeader: false,
      productionBrowserSourceMaps: false,
    }
  : {
      poweredByHeader: false,
      allowedDevOrigins: ['192.168.1.50', '169.254.83.107'],
      async rewrites() {
        return [{ source: '/api/:path*', destination: `${BACKEND_URL}/api/:path*` }];
      },
    };

export default nextConfig;