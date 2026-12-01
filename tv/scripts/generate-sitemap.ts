import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { BootstrapData, ChannelListResponse } from '../src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'sitemap.xml');

const SITE_BASE = (process.env.SITE_BASE_URL || 'https://marketing2advertising.com/tv').replace(/\/+$/, '');
const API_BASE = (process.env.SITEMAP_API_BASE || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const UPSTREAM_HOST = ['t', 'v', 'i', 'v', 'u', '.', 'c', 'o', 'm'].join('');
const UPSTREAM_ORIGIN = `https://${UPSTREAM_HOST}`;

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

interface SitemapEntry {
  loc: string;
  lastmod: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  priority: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url: string, timeoutMs = 20000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: BROWSER_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function extractSlugsFromRsc(html: string): string[] {
  const pushes = [...html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)]
    .map((m) => m[1])
    .join('')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');

  const slugs: string[] = [];
  const seen = new Set<string>();
  const re = /"slug":"([a-z0-9-]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(pushes)) !== null) {
    const slug = match[1];
    if (!seen.has(slug)) {
      seen.add(slug);
      slugs.push(slug);
    }
  }
  return slugs;
}

function extractServerLineupSlugs(): string[] {
  const serverPath = path.join(ROOT_DIR, 'server.ts');
  if (!fs.existsSync(serverPath)) return [];
  const src = fs.readFileSync(serverPath, 'utf8');
  const slugs: string[] = [];
  const seen = new Set<string>();
  const re = /slug:\s*'([a-z0-9-]+)'/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(src)) !== null) {
    const slug = match[1];
    if (!seen.has(slug)) {
      seen.add(slug);
      slugs.push(slug);
    }
  }
  return slugs;
}

async function loadBootstrapAndCatalog(): Promise<{
  bootstrap: BootstrapData | null;
  allChannelSlugs: string[];
}> {
  let bootstrap: BootstrapData | null = null;
  const slugSet = new Set<string>(extractServerLineupSlugs());

  // Primary path: fetch directly from running local m2a bootstrap + catalog endpoints
  try {
    bootstrap = await fetchJson<BootstrapData>(`${API_BASE}/api/m2a/bootstrap`, 25000);
    console.log(
      `Fetched bootstrap from ${API_BASE}: popularNow=${bootstrap.popularNow?.length ?? 0}, onNow=${bootstrap.onNow.length}, featured=${bootstrap.featured.length}, trending=${bootstrap.trending.length}, newChannels=${bootstrap.newChannels.length}`
    );

    try {
      const catalogRes = await fetchJson<{ slugs: string[] }>(`${API_BASE}/api/m2a/catalog-slugs`, 25000);
      for (const slug of catalogRes.slugs) {
        if (/^[a-z0-9-]+$/.test(slug)) slugSet.add(slug);
      }
    } catch {
      // Fallback: walk paginated /api/m2a/channels?collection=all if /catalog-slugs is unavailable
      const firstPage = await fetchJson<ChannelListResponse>(`${API_BASE}/api/m2a/channels?collection=all&page=1`);
      for (const ch of firstPage.channels) slugSet.add(ch.slug);
      const batchSize = 10;
      for (let p = 2; p <= firstPage.totalPages; p += batchSize) {
        const pages = Array.from(
          { length: Math.min(batchSize, firstPage.totalPages - p + 1) },
          (_, idx) => p + idx
        );
        const results = await Promise.all(
          pages.map((pageNum) =>
            fetchJson<ChannelListResponse>(`${API_BASE}/api/m2a/channels?collection=all&page=${pageNum}`).catch(
              () => null
            )
          )
        );
        for (const res of results) {
          if (!res) continue;
          for (const ch of res.channels) slugSet.add(ch.slug);
        }
      }
    }

    return { bootstrap, allChannelSlugs: Array.from(slugSet) };
  } catch (err) {
    console.warn(
      `Local API (${API_BASE}) unavailable (${err instanceof Error ? err.message : 'unreachable'}); fetching index directly...`
    );
  }

  // Standalone fallback if local server is not running
  const [liveHtml, trendingHtml, newHtml, countryHtml, catHtml, langHtml, sitemapXml] = await Promise.all([
    fetchText(`${UPSTREAM_ORIGIN}/live-tv`).catch(() => ''),
    fetchText(`${UPSTREAM_ORIGIN}/trending-tv`).catch(() => ''),
    fetchText(`${UPSTREAM_ORIGIN}/new-channels`).catch(() => ''),
    fetchText(`${UPSTREAM_ORIGIN}/tv-by-country`).catch(() => ''),
    fetchText(`${UPSTREAM_ORIGIN}/tv-by-category`).catch(() => ''),
    fetchText(`${UPSTREAM_ORIGIN}/tv-by-language`).catch(() => ''),
    fetchText(`${UPSTREAM_ORIGIN}/sitemap/channels/0.xml`, 30000).catch(() => ''),
  ]);

  const prioritySlugs = new Set<string>();
  for (const html of [liveHtml, trendingHtml, newHtml]) {
    for (const slug of extractSlugsFromRsc(html)) {
      prioritySlugs.add(slug);
      slugSet.add(slug);
    }
  }

  const reLoc = /<loc>https:\/\/[^/]+\/watch\/([^<]+)<\/loc>/g;
  let locMatch: RegExpExecArray | null;
  while ((locMatch = reLoc.exec(sitemapXml)) !== null) {
    const slug = locMatch[1].trim();
    if (/^[a-z0-9-]+$/.test(slug)) slugSet.add(slug);
  }

  const countrySlugs = [...countryHtml.matchAll(/\/tv-by-country\/([a-z0-9-]+)/g)].map((m) => m[1]);
  const categorySlugs = [...catHtml.matchAll(/\/tv-by-category\/([a-z0-9-]+)/g)].map((m) => m[1]);
  const languageSlugs = [...langHtml.matchAll(/\/tv-by-language\/([a-z0-9-]+)/g)].map((m) => m[1]);

  bootstrap = {
    totalChannels: slugSet.size,
    totalCountries: new Set(countrySlugs).size,
    onNow: [],
    popularNow: [],
    featured: Array.from(prioritySlugs).map((slug) => ({
      slug,
      name: slug,
      glyph: 'tv',
      countryCode: '',
    })),
    trending: [],
    newChannels: [],
    categories: Array.from(new Set(categorySlugs)).map((slug) => ({ slug, name: slug, count: 0 })),
    regions: [
      {
        code: 'global',
        name: 'Global',
        slug: 'global',
        countries: Array.from(new Set(countrySlugs)).map((slug) => ({
          slug,
          name: slug,
          flag: '',
          count: 0,
        })),
      },
    ],
    languages: Array.from(new Set(languageSlugs)).map((slug) => ({ slug, name: slug, count: 0 })),
  };

  return { bootstrap, allChannelSlugs: Array.from(slugSet) };
}

async function generateSitemap() {
  const lastmod = new Date().toISOString().slice(0, 10);
  const { bootstrap, allChannelSlugs } = await loadBootstrapAndCatalog();

  const entries = new Map<string, SitemapEntry>();
  const addEntry = (
    relativePath: string,
    changefreq: SitemapEntry['changefreq'],
    priority: string
  ) => {
    const normalizedPath = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
    const loc = normalizedPath === '/' ? `${SITE_BASE}/` : `${SITE_BASE}${normalizedPath}`;
    const existing = entries.get(loc);
    if (!existing || Number.parseFloat(priority) > Number.parseFloat(existing.priority)) {
      entries.set(loc, { loc, lastmod, changefreq, priority });
    }
  };

  // 1. Primary hub route
  addEntry('/', 'hourly', '1.0');

  // 2. Priority channels from bootstrap (Popular Now, On Now, Featured, Trending, New)
  const priorityChannels = [
    ...(bootstrap?.popularNow ?? []),
    ...(bootstrap?.onNow ?? []),
    ...(bootstrap?.featured ?? []),
    ...(bootstrap?.trending ?? []),
    ...(bootstrap?.newChannels ?? []),
  ];

  for (const ch of priorityChannels) {
    if (ch.slug && /^[a-z0-9-]+$/.test(ch.slug)) {
      addEntry(`/${ch.slug}`, 'hourly', '0.9');
    }
  }

  // 3. Core directory views
  addEntry('/countries', 'daily', '0.8');
  addEntry('/guide', 'hourly', '0.8');
  addEntry('/categories', 'daily', '0.8');
  addEntry('/offline', 'weekly', '0.6');

  // 4. Country, Category, and Language directory routes from bootstrap
  for (const region of bootstrap?.regions ?? []) {
    for (const country of region.countries) {
      if (country.slug && /^[a-z0-9-]+$/.test(country.slug)) {
        addEntry(`/country/${country.slug}`, 'daily', '0.8');
      }
    }
  }

  for (const cat of bootstrap?.categories ?? []) {
    if (cat.slug && /^[a-z0-9-]+$/.test(cat.slug)) {
      addEntry(`/category/${cat.slug}`, 'daily', '0.8');
    }
  }

  for (const lang of bootstrap?.languages ?? []) {
    if (lang.slug && /^[a-z0-9-]+$/.test(lang.slug)) {
      addEntry(`/language/${lang.slug}`, 'daily', '0.8');
    }
  }

  // 5. All remaining indexed TV channels from full catalog
  for (const slug of allChannelSlugs) {
    if (slug && /^[a-z0-9-]+$/.test(slug)) {
      addEntry(`/${slug}`, 'daily', '0.8');
    }
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries.values()) {
    lines.push('<url>');
    lines.push(`<loc>${escapeXml(entry.loc)}</loc>`);
    lines.push(`<lastmod>${entry.lastmod}</lastmod>`);
    lines.push(`<changefreq>${entry.changefreq}</changefreq>`);
    lines.push(`<priority>${entry.priority}</priority>`);
    lines.push('</url>');
  }

  lines.push('</urlset>');

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${lines.join('\n')}\n`, 'utf8');

  console.log(`Generated ${OUTPUT_PATH} with ${entries.size} URLs (lastmod=${lastmod}).`);
}

generateSitemap().catch((err) => {
  console.error('Failed to generate sitemap:', err);
  process.exit(1);
});
