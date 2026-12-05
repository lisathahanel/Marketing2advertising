# marketing2advertising

All-in-one, 100% client-side web utility hub featuring 21 tools across five suites—**Markets & Time**, **Finance & Crypto**, **PDF Tools**, **Media & QR**, and **Text & Web**—each served on its own SEO-ready URL (`/tools/<tool-id>`) with pre-rendered static HTML, Schema.org JSON-LD, `sitemap.xml`, `robots.txt`, and offline PWA support.

## Local Development

```bash
npm install
npm run dev
```

Verify types, unit tests, and production bundle before committing:

```bash
npm run check
```

## Deploy to Cloudflare

### Option 1: Cloudflare Pages (Recommended via GitHub Integration)
1. Push this repository to GitHub.
2. In the Cloudflare Dashboard, go to **Workers & Pages -> Create -> Pages -> Connect to Git** and select your repository.
3. Use these build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variable (optional):** `SITE_URL=https://your-domain.com` (defaults automatically to `CF_PAGES_URL` or `https://marketing2advertising.com`)
4. Node `22` is pinned automatically via `.node-version` and `.nvmrc`, edge caching rules load from `public/_headers`, and every `/tools/<tool-id>` route serves pre-rendered SEO HTML directly.

CLI deploy:
```bash
npm run deploy:pages
```

### Option 2: Cloudflare Workers Static Assets
If you prefer deploying as a Cloudflare Worker with static assets (`wrangler.workers.jsonc`):
```bash
npm run deploy:workers
```

## GitHub Workflows & GitHub Pages
- **CI (`.github/workflows/ci.yml`):** Automatically runs `npm run lint`, `npm test`, and `npm run build` on pushes and pull requests to `main` / `master`.
- **Cloudflare Action (`.github/workflows/cloudflare.yml`):** Manual (`workflow_dispatch`) deploy to Cloudflare Pages using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
- **GitHub Pages (`.github/workflows/pages.yml`):** Manual (`workflow_dispatch`) publish to GitHub Pages with SPA `404.html` fallback.
