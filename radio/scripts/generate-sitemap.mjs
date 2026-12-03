import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const SITE = 'https://marketing2advertising.com';
const OUTPUTS = [
  resolve('radio/public/sitemap.xml'),
  resolve('radio/dist/sitemap.xml'),
];

const urls = [
  `${SITE}/radio/`,
  `${SITE}/radio/privacy-policy`,
  `${SITE}/radio/terms-and-conditions`,
  `${SITE}/radio/affiliate-disclosure`,
];

try {
  const response = await fetch(`${SITE}/api/radios`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Radio API returned HTTP ${response.status}`);

  const payload = await response.json();
  if (!Array.isArray(payload.stations)) {
    throw new Error('Radio API response did not contain a stations array');
  }

  const seen = new Set();
  for (const station of payload.stations) {
    if (typeof station?.id !== 'string' || !station.id.trim()) continue;
    if (seen.has(station.id)) continue;
    seen.add(station.id);
    urls.push(`${SITE}/radio/listen/${encodeURIComponent(station.id)}`);
  }
  console.log(`Added ${seen.size} station URLs to the radio sitemap.`);
} catch (error) {
  console.warn('Could not load live station list; publishing the radio homepage and policy URLs only.', error);
}

const xmlEscape = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((url) => `  <url><loc>${xmlEscape(url)}</loc></url>`).join('\n') +
  '\n</urlset>\n';

for (const output of OUTPUTS) {
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, xml, 'utf8');
}
console.log(`Generated radio sitemap with ${urls.length} URLs.`);
