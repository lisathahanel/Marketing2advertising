import fs from 'node:fs';
import path from 'node:path';

const outputDir = path.resolve(process.argv[2] || 'dist/tv');
const sitemapPath = path.join(outputDir, 'sitemap.xml');
const templatePath = path.join(outputDir, 'index.html');
const BASE_URL = 'https://marketing2advertising.com/tv';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function prettifySlug(slug) {
  const acronyms = new Set([
    'tv','hd','sd','uhd','4k','bbc','cnn','nbc','cbs','abc','fox','espn','nhk','dw','rt','tr','uk','us','usa',
    'it','de','fr','es','gr','br','au','ca','jp','kr','in','ru','ua','pl','nl','se','no','dk','fi','pt','mx',
    'ar','co','cl','pe','za','ae','sa','eg','id','my','th','vn','ph','pk','bd','lk','np','mtv','hbo','tnt',
    'tbs','amc','fx','cbc','ctv','rai','zdf','ard','orf','srf','rtve','tf1','m6','nrk','svt','dr','yle','tvp',
    'ert','iptv','live','fifa','nba','ufc','wwe','nrg','ntv','dw','ewtn','sabc','bbc','itv','sky'
  ]);
  const parts = slug.split('-').filter(Boolean);
  return parts.map((part, index) => {
    const lower = part.toLowerCase();
    if (index === parts.length - 1 && lower === 'live' && parts.length > 1) return '';
    if (index === parts.length - 1 && /^[a-z]{2}$/.test(lower) && parts.length > 1) return `(${lower.toUpperCase()})`;
    if (acronyms.has(lower)) return lower.toUpperCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).filter(Boolean).join(' ');
}

function loadKnownChannels() {
  const known = new Map();
  const serverPath = path.resolve('tv/server.ts');
  if (fs.existsSync(serverPath)) {
    const source = fs.readFileSync(serverPath, 'utf8');
    const objectPattern = /slug:\s*'([a-z0-9-]+)'[\s\S]{0,180}?name:\s*'([^']+)'[\s\S]{0,180}?countryName:\s*'([^']*)'/g;
    for (const match of source.matchAll(objectPattern)) {
      known.set(match[1], { name: match[2], country: match[3] });
    }
    const lineupPattern = /slug:\s*'([a-z0-9-]+)'[\s\S]{0,140}?name:\s*'([^']+)'/g;
    for (const match of source.matchAll(lineupPattern)) {
      if (!known.has(match[1])) known.set(match[1], { name: match[2], country: '' });
    }
  }
  const workerPath = path.resolve('tv/worker/index.js');
  if (fs.existsSync(workerPath)) {
    const source = fs.readFileSync(workerPath, 'utf8');
    const tuplePattern = /\["([a-z0-9-]+)","([^"]+)","[^"]+","([A-Z]{2})"/g;
    for (const match of source.matchAll(tuplePattern)) {
      if (!known.has(match[1])) known.set(match[1], {
        name: match[2],
        country: ({ UG: 'Uganda', KE: 'Kenya', ZA: 'South Africa', US: 'United States', GB: 'United Kingdom', FR: 'France', DE: 'Germany' })[match[3]] || '',
      });
    }
  }
  return known;
}

function makeMetadata(slug, known) {
  const entry = known.get(slug);
  const name = entry?.name || prettifySlug(slug);
  const country = entry?.country || '';
  const countryText = country ? ` in ${country}` : '';
  const title = `Watch ${name} Live Online${country ? ` – ${country}` : ''} | M2A TV`;
  const description = `Watch ${name}${countryText} live online on M2A TV. Explore channel information and access its live television broadcast when available.`;
  const canonical = `${BASE_URL}/${slug}`;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: 'M2A TV', url: `${BASE_URL}/` },
    mainEntity: {
      '@type': 'TelevisionChannel',
      name,
      description,
      url: canonical,
      ...(country ? { areaServed: { '@type': 'Country', name: country } } : {}),
    },
    publisher: { '@type': 'Organization', name: 'Marketing2Advertising', url: 'https://marketing2advertising.com/' },
  };
  return { name, title, description, canonical, schema };
}

function inject(html, meta) {
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    '<meta name="robots" content="index,follow,max-image-preview:large" />',
    `<meta name="keywords" content="${escapeHtml([meta.name, meta.name + ' live', 'watch live TV online', 'M2A TV'].join(', '))}" />`,
    `<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(meta.canonical)}" />`,
    '<meta property="og:site_name" content="M2A TV" />',
    '<meta name="twitter:card" content="summary" />',
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<script type="application/ld+json">${JSON.stringify(meta.schema).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');
  return html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/\s*<meta name="description"[^>]*>/i, '')
    .replace(/\s*<meta property="og:title"[^>]*>/i, '')
    .replace(/\s*<meta property="og:description"[^>]*>/i, '')
    .replace(/\s*<link rel="canonical"[^>]*>/i, '')
    .replace('</head>', `    ${tags}\n  </head>`);
}

if (!fs.existsSync(sitemapPath) || !fs.existsSync(templatePath)) {
  throw new Error(`Missing TV sitemap or index template in ${outputDir}`);
}
const sitemap = fs.readFileSync(sitemapPath, 'utf8');
const slugs = [...sitemap.matchAll(/<loc>https:\/\/marketing2advertising\.com\/tv\/([a-z0-9-]+)<\/loc>/g)]
  .map((match) => match[1]);
const uniqueSlugs = [...new Set(slugs)];
const known = loadKnownChannels();
const template = fs.readFileSync(templatePath, 'utf8');

if (uniqueSlugs.length === 0) throw new Error('No channel URLs found in TV sitemap.');
for (const slug of uniqueSlugs) {
  const routeDir = path.join(outputDir, slug);
  fs.mkdirSync(routeDir, { recursive: true });
  const meta = makeMetadata(slug, known);
  fs.writeFileSync(path.join(routeDir, 'index.html'), inject(template, meta), 'utf8');
}
console.log(`Generated ${uniqueSlugs.length} channel HTML pages with unique pre-rendered SEO metadata (${known.size} named channel records).`);
