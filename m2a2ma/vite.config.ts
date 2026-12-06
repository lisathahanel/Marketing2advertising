import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {TOOLS} from './src/data/tools.ts';
import {
  buildPageSeo,
  buildRobotsTxt,
  buildSitemapXml,
  injectSeoIntoHtml,
  parseRouteLocation,
} from './src/utils/seo.ts';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

function perPageSeoPlugin(): Plugin {
  const siteOrigin = (
    process.env.SITE_URL ||
    process.env.APP_URL ||
    process.env.CF_PAGES_URL ||
    'https://marketing2advertising.com'
  ).replace(/\/+$/, '');

  return {
    name: 'per-page-seo-and-sitemap',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url || '/').split('?')[0];
        const proto = (req.headers['x-forwarded-proto'] as string) || 'http';
        const host = req.headers.host || 'localhost:3000';
        const origin = `${proto}://${host}`;

        if (reqUrl === '/sitemap.xml') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.end(buildSitemapXml(origin));
          return;
        }
        if (reqUrl === '/robots.txt') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(buildRobotsTxt(origin));
          return;
        }
        next();
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const rawUrl = ctx.originalUrl || '/';
        const [pathname, searchPart] = rawUrl.split('?');
        const route = parseRouteLocation(pathname || '/', searchPart ? `?${searchPart}` : '');
        const seo = buildPageSeo(route, siteOrigin);
        return injectSeoIntoHtml(html, seo);
      },
    },
    closeBundle(error?: Error): void {
      if (error) return;
      const distDir = path.resolve(ROOT_DIR, 'dist');
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) return;

      const templateHtml = fs.readFileSync(indexFile, 'utf8');

      // Update root dist/index.html with clean Home JSON-LD & canonical
      const homeHtml = injectSeoIntoHtml(templateHtml, buildPageSeo({type: 'home'}, siteOrigin));
      fs.writeFileSync(indexFile, homeHtml, 'utf8');

      // Pre-render static HTML per tool page so crawlers and direct URLs see per-tool SEO
      for (const tool of TOOLS) {
        const toolDir = path.join(distDir, 'tools', tool.id);
        fs.mkdirSync(toolDir, {recursive: true});
        const toolSeo = buildPageSeo({type: 'tool', toolId: tool.id}, siteOrigin);
        const toolHtml = injectSeoIntoHtml(templateHtml, toolSeo);
        fs.writeFileSync(path.join(toolDir, 'index.html'), toolHtml, 'utf8');
      }

      // Generate sitemap.xml and robots.txt
      fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(siteOrigin), 'utf8');
      fs.writeFileSync(path.join(distDir, 'robots.txt'), buildRobotsTxt(siteOrigin), 'utf8');
    },
  };
}

export default defineConfig(() => {
  const basePath = process.env.VITE_BASE_PATH || '/';
  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      perPageSeoPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'marketing2advertising',
          short_name: 'marketing2advertising',
          description: 'All-in-one client-side hub for markets, finance, PDFs, media transcription, and web utilities.',
          theme_color: '#0f766e',
          background_color: '#f8fafc',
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
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // The root M2A PWA is only the domain homepage and /tools/* app.
          // Do not let Workbox's SPA navigation fallback return the cached
          // homepage for separately published applications or Blogger pages
          // such as /m2a-emailextractor/, /tv/, /radio/, /firimu/, /p/*, etc.
          navigateFallbackDenylist: [/^\\/(?!$|index\\.html$|tools(?:\\/|$))/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {statuses: [0, 200]},
              },
            },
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
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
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
