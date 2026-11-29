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
      // Cross-origin isolation: the ride sync's TLSNotary WASM needs threads (SharedArrayBuffer).
      // Everything cross-origin we load (map tiles, the analytics script) is fetched with CORS.
      {
        source: '/:path*',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        ],
      },
      // The TLSNotary WASM sits under its version tag, so it never changes in place.
      { source: '/tlsn/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/me', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/login/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;
