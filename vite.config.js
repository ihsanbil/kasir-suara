import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    // Service worker menyimpan seluruh aplikasi di perangkat, sehingga tetap
    // bisa dibuka tanpa internet dan bisa dipasang di layar utama HP.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Wara, kasir suara warung',
        short_name: 'Wara, kasir suara warung',
        description: 'Catat penjualan warung cukup dengan bicara.',
        lang: 'id',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#0E5A4A',
        background_color: '#EEF2EF',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        // Mesin baca nota besar (sekitar 5 MB), jadi tidak ikut disimpan saat pemasangan.
        // Ia diunduh sekali saat fitur foto nota pertama dipakai, lalu disimpan di HP.
        globIgnores: ['**/tesseract/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/tesseract/'),
            handler: 'CacheFirst',
            options: { cacheName: 'baca-nota', expiration: { maxEntries: 10 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'src/**/*.test.jsx'],
  },
})
