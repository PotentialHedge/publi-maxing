import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The production image copies .next/standalone (see Dockerfile).
  output: 'standalone',
  async redirects() {
    // The map used to be called "Route duels" at /routes; old links keep working.
    return [{ source: '/routes', destination: '/map', permanent: true }];
  },
  async headers() {
    return [
      { source: '/me', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/login/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;
