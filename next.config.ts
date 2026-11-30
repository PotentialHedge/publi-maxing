import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The production image copies .next/standalone (see Dockerfile).
  output: 'standalone',
  async redirects() {
    // The map used to be called "Route duels" at /routes; old links keep working.
    return [{ source: '/routes', destination: '/map', permanent: true }];
  },
  async rewrites() {
    // iOS asks for the home-screen icon at these fixed names before reading the page's <link rel="apple-touch-icon">.
    const names = ['apple-touch-icon'];
    for (const size of [120, 152, 167, 180, 240]) names.push(`apple-touch-icon-${size}x${size}`);
    return [...names, ...names.map((n) => `${n}-precomposed`)].map((n) => ({
      source: `/${n}.png`,
      destination: '/apple-icon.png',
    }));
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
