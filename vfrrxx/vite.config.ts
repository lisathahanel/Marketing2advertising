import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'marketing2advertising — Radio & Arcade',
          short_name: 'M2A Studio',
          description:
            'All-in-one live FM radio tuner and instant browser arcade platform.',
          theme_color: '#09090B',
          background_color: '#09090B',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // The root homepage app owns only /. Keep its offline fallback away from
          // independent apps and static website sections under their own paths.
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/tv(?:\/|$)/,
            /^\/firimu(?:\/|$)/,
            /^\/serie(?:\/|$)/,
            /^\/games?(?:\/|$)/,
            /^\/vidoes(?:\/|$)/,
            /^\/p(?:\/|$)/,
            /^\/postad(?:\/|$)/,
            /^\/blogs?(?:\/|$)/,
            /^\/apps?(?:\/|$)/,
            /^\/ad(?:\/|$)/,
            /^\/m2a-emailextractor(?:\/|$)/,
            /^\/m2abot-main(?:\/|$)/,
            /^\/jobs(?:\/|$)/,
            /^\/2010(?:\/|$)/,
            /^\/2015(?:\/|$)/,
            /^\/2020(?:\/|$)/,
            /^\/2022(?:\/|$)/,
            /^\/2023(?:\/|$)/,
            /^\/2024(?:\/|$)/,
            /^\/2025(?:\/|$)/,
            /^\/2026(?:\/|$)/,
            /^\/2027(?:\/|$)/,
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
