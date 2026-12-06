const BACKEND_URL = (process.env.BACKEND_URL || 'https://receptive-limegreen-penguin-45.hostingersite.com').replace(/\/+$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  allowedDevOrigins: [
    'https://upright-indigo-giraffe-37.hostingersite.com',
    'https://www.upright-indigo-giraffe-37.hostingersite.com',
  ],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;