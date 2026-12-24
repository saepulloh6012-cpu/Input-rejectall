import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon-192.png'],
      manifest: {
        name: 'Temuan Reject', short_name: 'Reject', lang: 'id', display: 'standalone',
        theme_color: '#314745', background_color: '#ffffff', start_url: './',
        icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })),
      },
    }),
  ],
})
