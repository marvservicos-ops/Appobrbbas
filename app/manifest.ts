import type { MetadataRoute } from 'next'

// Ícones do app instalado (Android, Chrome desktop). O iPhone usa app/apple-icon.png.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MARV Gestão',
    short_name: 'MARV',
    description: 'Plataforma de gestão de obras para engenharia mecânica',
    start_url: '/',
    display: 'standalone',
    background_color: '#0A1A2F',
    theme_color: '#F8FAFC',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
