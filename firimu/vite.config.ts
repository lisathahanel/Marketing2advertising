import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const appBasePath = process.env.VITE_APP_BASE_PATH || appBasePath;
  const appPath = appBasePath.replace(/\/$/, '');
  return {
    base: appBasePath,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: appBasePath,
          name: 'FIRIMU',
          short_name: 'Firimu',
          description: 'Explore movies, series, episodes and Video Jockey collections in FIRIMU.',
          theme_color: '#040714',
          background_color: '#040714',
          display: 'standalone',
          start_url: appBasePath,
          scope: appBasePath,
          icons: [
            {
              src: `${appPath}/pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: `${appPath}/index.html`,
          navigateFallbackDenylist: [
            new RegExp(`^${appPath}/api/`),
            new RegExp(`^${appPath}/sitemap\\.xmlimport tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const appBasePath = process.env.VITE_APP_BASE_PATH || appBasePath;
  const appPath = appBasePath.replace(/\/$/, '');
  return {
    base: appBasePath,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: appBasePath,
          name: 'FIRIMU',
          short_name: 'Firimu',
          description: 'Explore movies, series, episodes and Video Jockey collections in FIRIMU.',
          theme_color: '#040714',
          background_color: '#040714',
          display: 'standalone',
          start_url: appBasePath,
          scope: appBasePath,
          icons: [
            {
              src: `${appPath}/pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: `${appPath}/index.html`,
          navigateFallbackDenylist: [
            new RegExp(`^${appPath}/api/`),
            ),
            /^\/firimu\/robots\.txt$/,
            new RegExp(`^${appPath}/offline\\.htmlimport tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const appBasePath = process.env.VITE_APP_BASE_PATH || appBasePath;
  const appPath = appBasePath.replace(/\/$/, '');
  return {
    base: appBasePath,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: appBasePath,
          name: 'FIRIMU',
          short_name: 'Firimu',
          description: 'Explore movies, series, episodes and Video Jockey collections in FIRIMU.',
          theme_color: '#040714',
          background_color: '#040714',
          display: 'standalone',
          start_url: appBasePath,
          scope: appBasePath,
          icons: [
            {
              src: `${appPath}/pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: `${appPath}/index.html`,
          navigateFallbackDenylist: [
            new RegExp(`^${appPath}/api/`),
            new RegExp(`^${appPath}/sitemap\\.xmlimport tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const appBasePath = process.env.VITE_APP_BASE_PATH || appBasePath;
  const appPath = appBasePath.replace(/\/$/, '');
  return {
    base: appBasePath,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: appBasePath,
          name: 'FIRIMU',
          short_name: 'Firimu',
          description: 'Explore movies, series, episodes and Video Jockey collections in FIRIMU.',
          theme_color: '#040714',
          background_color: '#040714',
          display: 'standalone',
          start_url: appBasePath,
          scope: appBasePath,
          icons: [
            {
              src: `${appPath}/pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${appPath}/pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: `${appPath}/index.html`,
          navigateFallbackDenylist: [
            new RegExp(`^${appPath}/api/`),
            ),
            /^\/firimu\/robots\.txt$/,
            ),
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(?:[a-z0-9-]+\.)*(?:bp\.blogspot\.com|googleusercontent\.com)\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'firimu-posters-cache',
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: new RegExp(`${appPath}/api/.*`, 'i'),
              handler: 'NetworkFirst',
              options: {
                cacheName: `${appPath.slice(1)}-api-cache`,
                networkTimeoutSeconds: 8,
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs still resolve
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
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
