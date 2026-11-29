import type { MetadataRoute } from 'next';

/** For "Add to Home Screen" on Android/Chrome. iOS uses apple-icon.png and `appleWebApp` instead. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'publimaxxing',
    short_name: 'publimaxxing',
    description: 'PubliBike leaderboards, route records and personal stats. Unofficial.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0308',
    theme_color: '#0a0308',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
