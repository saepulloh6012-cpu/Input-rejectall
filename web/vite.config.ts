import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.BASE_PATH || '/', // GitHub Pages: /Input-rejectall/
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // jangan memuat ulang sendiri saat PIC sedang mengisi form
      workbox: { globPatterns: ['**/*.{js,css,html,svg}'], navigateFallbackDenylist: [/^\/api\//] },
      manifest: { name: 'Temuan Reject', short_name: 'Reject', lang: 'id', display: 'standalone', theme_color: '#314745', background_color: '#ffffff', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }] },
    }),
  ],
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
