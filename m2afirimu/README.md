# M2A FIRIMU

M2A FIRIMU is a React/Vite application for discovering movies, multi-season series, and curated VJ collections. It is published as a sub-application of the main Marketing2Advertising website.

## Production architecture

- **GitHub Pages** serves the static application at `https://marketing2advertising.com/m2afirimu/`.
- **Cloudflare Worker** handles the application API at `https://marketing2advertising.com/m2afirimu/api/*`.
- The Worker proxies catalogue metadata, posters, HLS playlists, and video byte-range requests. It does not serve or replace the rest of the M2A website.
- The repository workflow builds the FIRIMU frontend into the main Pages artifact and deploys the API Worker separately.

## Local development

Requirements: **Node.js 22+** and **Bun** (the repository CI uses Bun).

```bash
bun install
bun run dev
```

The local Express development server runs at `http://localhost:3000/m2afirimu/`.

## Build and type-check

```bash
bun run lint
bun run build
```

## Cloudflare Worker

The Worker configuration is `wrangler.jsonc`. The production route is restricted to:

```
marketing2advertising.com/m2afirimu/api/*
```

To test the API Worker locally:

```bash
bun run cf:dev
```

To deploy the API Worker manually (the main GitHub Actions workflow already does this):

```bash
bun run cf:deploy
```

Set a private `TOKEN_SECRET` in the Cloudflare Worker settings or with Wrangler before relying on opaque media/video tokens in production:

```bash
npx wrangler secret put TOKEN_SECRET --config wrangler.jsonc
```

Never commit the secret or put it in a public environment file.

## GitHub Actions

The main workflow `.github/workflows/deploy-pages.yml`:

1. Builds the M2A site and its standalone applications.
2. Builds FIRIMU with the `/m2afirimu/` base path.
3. Publishes the static app under `dist/m2afirimu/`, including a fallback for direct movie/series/episode links.
4. Validates and deploys the FIRIMU API Worker to Cloudflare.

Required GitHub repository secrets for the Cloudflare deployment are `CLOUDFLARE_API_TOKEN` and the account ID configured in the workflow. The Worker secret `TOKEN_SECRET` is configured separately in Cloudflare and is not stored in GitHub source.
