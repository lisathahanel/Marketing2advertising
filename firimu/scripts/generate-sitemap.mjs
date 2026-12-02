#!/usr/bin/env node

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(ROOT, '../public');
const OUTPUT = resolve(PUBLIC_DIR, 'sitemap.xml');
const BLOGGER_ORIGIN = 'https://www.marketing2advertising.com';
const CANONICAL_ORIGIN = 'https://marketing2advertising.com';
const FIRIMU_BASE = `${CANONICAL_ORIGIN}/firimu`;
const PAGE_SIZE = 150;
const MAX_PAGES_PER_LABEL = 100;
const LABELS = ['nakamovies', 'nakaseries'];
const STATIC_PATHS = [
  '/',
  '/search',
  '/search/label/nakamovies',
  '/search/label/nakaseries',
  '/p/about',
  '/p/contact-us',
  '/p/terms-and-conditions',
  '/p/privacy-policy',
];
const GENRES = [
  'Action',
  'Adventure',
  'Scifi',
  'Comedy',
  'Crime',
  'Horror',
  'Animation And Fantasy',
];
const VJS = ['Vj Junior', 'Vj Emmy', 'Vj Mark', 'Vj KeVo', 'Vj Jingo', 'Vj Muba', 'Vj Ulio'];

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function validLastmod(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

async function fetchFeedPage(label, startIndex) {
  const url = new URL(`/feeds/posts/default/-/${encodeURIComponent(label)}`, BLOGGER_ORIGIN);
  url.searchParams.set('alt', 'json');
  url.searchParams.set('max-results', String(PAGE_SIZE));
  url.searchParams.set('start-index', String(startIndex));

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://www.marketing2advertising.com/',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Blogger feed for ${label} returned HTTP ${response.status}`);
  }

  const body = await response.text();
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(`Blogger feed for ${label} did not return valid JSON`);
  }
  if (!data?.feed || !Array.isArray(data.feed.entry ?? [])) {
    throw new Error(`Blogger feed for ${label} has an unexpected response format`);
  }
  return data.feed;
}

async function fetchLabelUrls(label) {
  const urls = new Map();
  let startIndex = 1;
  let pageCount = 0;
  let expectedTotal = Infinity;

  while (startIndex <= expectedTotal && pageCount < MAX_PAGES_PER_LABEL) {
    const feed = await fetchFeedPage(label, startIndex);
    const entries = feed.entry ?? [];
    const parsedTotal = Number.parseInt(feed['openSearch$totalResults']?.$t ?? '0', 10);
    if (Number.isFinite(parsedTotal)) expectedTotal = parsedTotal;

    for (const entry of entries) {
      const categories = (entry.category ?? [])
        .map((category) => String(category.term ?? '').trim().toLowerCase());
      if (!categories.includes(label)) continue;

      const alternate = entry.link?.find((link) => link.rel === 'alternate')?.href;
      if (!alternate) continue;

      let parsedUrl;
      try {
        parsedUrl = new URL(alternate);
      } catch {
        continue;
      }
      if (
        parsedUrl.hostname !== 'www.marketing2advertising.com' &&
        parsedUrl.hostname !== 'marketing2advertising.com'
      ) continue;
      if (!/^\/(\d{4})\/(\d{2})\/[^/]+\/?$/.test(parsedUrl.pathname)) continue;

      const canonicalPath = parsedUrl.pathname.replace(/\/$/, '');
      const lastmod = validLastmod(entry.updated?.$t ?? entry.published?.$t);
      const existing = urls.get(canonicalPath);
      if (!existing || (lastmod && (!existing.lastmod || lastmod > existing.lastmod))) {
        urls.set(canonicalPath, { lastmod });
      }
    }

    pageCount += 1;
    if (entries.length < PAGE_SIZE) break;
    startIndex += entries.length;
  }

  if (pageCount === 0) {
    throw new Error(`No Blogger feed pages were read for ${label}`);
  }
  if (pageCount >= MAX_PAGES_PER_LABEL && startIndex <= expectedTotal) {
    throw new Error(`Blogger feed for ${label} exceeded the ${MAX_PAGES_PER_LABEL}-page safety limit`);
  }
  return urls;
}

async function main() {
  const [movieUrls, seriesUrls] = await Promise.all(LABELS.map(fetchLabelUrls));
  const posts = new Map([...movieUrls, ...seriesUrls]);

  const entries = new Map();
  const add = (path, lastmod = '') => {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    const loc = `${FIRIMU_BASE}${normalized === '/' ? '/' : normalized}`;
    const previous = entries.get(loc);
    entries.set(loc, {
      loc,
      lastmod: lastmod || previous?.lastmod || '',
    });
  };

  for (const path of STATIC_PATHS) add(path);
  for (const genre of GENRES) add(`/search/label/${encodeURIComponent(genre)}`);
  for (const vj of VJS) add(`/search/label/${encodeURIComponent(vj)}`);
  for (const [path, item] of posts) add(path, item.lastmod);

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...Array.from(entries.values()).map(({ loc, lastmod }) => [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      ...(lastmod ? [`    <lastmod>${escapeXml(lastmod)}</lastmod>`] : []),
      '  </url>',
    ].join('\n')),
    '</urlset>',
    '',
  ].join('\n');

  await mkdir(PUBLIC_DIR, { recursive: true });
  await writeFile(OUTPUT, xml, 'utf8');
  console.log(`Generated Firimu sitemap with ${posts.size} movie/series URLs and ${entries.size} total URLs: ${OUTPUT}`);
}

main().catch((error) => {
  console.error('Firimu sitemap generation failed:', error);
  process.exitCode = 1;
});
