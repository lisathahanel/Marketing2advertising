# M2A FIRIMU

Fast mobile-friendly web application for discovering and streaming Luganda-translated movies, multi-season series, and Ugandan Video Jockey (VJ) collections.

## Features

- Live catalog indexing with automatic background updates
- Paginated Movies, Series, VJs directory, Search, and local Watchlist
- Adaptive theater video player with quality switching, preloading / read-ahead buffering, and HLS + MP4 range streaming
- Dual deployment architecture: runs identically on **Node.js + Express** or **Cloudflare Pages + Pages Functions**

## Local Development

Requirements: **Node.js 22+** and **npm**.

```bash
npm install
npm run dev
```

The development server runs at `http://localhost:3000`.

## Production Build (Node.js)

```bash
npm run build
NODE_ENV=production npm start
```

Optional environment variables (see `.env.example`):

- `PORT` — server port (default `3000`)
- `TOKEN_SECRET` — secret used to sign opaque proxy tokens

## Cloudflare Pages Deployment

This repository includes `wrangler.toml` and `functions/api/[[path]].ts` for zero-config Cloudflare Pages hosting:

1. Build assets with `npm run build` (`dist/`).
2. Deploy via CLI:
   ```bash
   npm run cf:deploy
   ```
   Or connect this GitHub repository directly in the **Cloudflare Pages** dashboard:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - Optional environment variable: `TOKEN_SECRET`

### GitHub Actions Auto-Deploy

The included `.github/workflows/deploy-cloudflare.yml` workflow verifies TypeScript, builds `dist/`, bundles the Cloudflare Pages Function on every push and pull request, and automatically deploys on pushes to `main`/`master` when these GitHub repository secrets are configured:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
