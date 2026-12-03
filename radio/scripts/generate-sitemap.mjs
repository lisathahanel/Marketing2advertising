import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const SITE = 'https://marketing2advertising.com';
const RADIO_API_URL = process.env.RADIO_API_URL || `${SITE}/api/radios`;
const OUTPUTS = [
  resolve('radio/public/sitemap.xml'),
  resolve('radio/dist/sitemap.xml'),
];

const staticUrls = [
  `${SITE}/radio/`,
  `${SITE}/radio/privacy-policy`,
  `${SITE}/radio/terms-and-conditions`,
  `${SITE}/radio/affiliate-disclosure`,
];

const response = await fetch(RADIO_API_URL, {
  headers: { accept: 'application/json' },
  signal: AbortSignal.timeout(180000),
});
if (!response.ok) {
  throw new Error(`Radio catalog API returned HTTP ${response.status}: ${RADIO_API_URL}`);
}

const payload = await response.json();
if (!Array.isArray(payload.stations) || payload.stations.length === 0) {
  throw new Error('Radio catalog API returned no stations; refusing to publish an incomplete sitemap.');
}

const stationIds = [...new Set(
  payload.stations
    .map((station) => station?.id)
    .filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)),
)];

if (stationIds.length === 0) {
  throw new Error('No valid radio station IDs were returned by the catalog API.');
}

const urls = [
  ...staticUrls,
  ...stationIds.map((id) => `${SITE}/radio/listen/${encodeURIComponent(id)}`),
];

if (!stationIds.includes('rad-rx-radio')) {
  console.warn('The catalog response does not currently contain rad-rx-radio.');
}

const xmlEscape = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((url) => `  <url><loc>${xmlEscape(url)}</loc></url>`).join('\n') +
  '\n</urlset>\n';

for (const output of OUTPUTS) {
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, xml, 'utf8');
}

console.log(`Generated radio sitemap with ${stationIds.length} station pages and ${staticUrls.length} static pages (${urls.length} total URLs).`);
if (stationIds.includes('rad-rx-radio')) {
  console.log(`Verified station URL: ${SITE}/radio/listen/rad-rx-radio`);
}
