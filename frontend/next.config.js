/** @type {import('next').NextConfig} */
const BACKEND_PORT = process.env.BACKEND_PORT || '8001';

const nextConfig = {
  reactStrictMode: true,
  // Proxy API requests to backend
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `http://127.0.0.1:${BACKEND_PORT}/api/:path*`,
      },
    ]
  },
}

module.exports = nextConfig
