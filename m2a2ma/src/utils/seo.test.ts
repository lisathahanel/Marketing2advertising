import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../data/tools';
import {
  buildPageSeo,
  buildRobotsTxt,
  buildSitemapXml,
  getToolPath,
  injectSeoIntoHtml,
  parseRouteLocation,
  TOOL_SEO_DETAILS,
} from './seo';

test('every tool in TOOLS has unique SEO title and 100-165 char description', () => {
  const seenTitles = new Set<string>();
  for (const tool of TOOLS) {
    const detail = TOOL_SEO_DETAILS[tool.id];
    assert.ok(detail, `Missing SEO detail for ${tool.id}`);
    assert.ok(detail.seoTitle.includes('marketing2advertising'));
    assert.ok(!seenTitles.has(detail.seoTitle), `Duplicate SEO title: ${detail.seoTitle}`);
    seenTitles.add(detail.seoTitle);
    assert.ok(
      detail.seoDescription.length >= 100 && detail.seoDescription.length <= 165,
      `Description length out of bounds for ${tool.id}: ${detail.seoDescription.length}`
    );
    assert.ok(detail.faqs.length >= 2);
  }
});

test('parseRouteLocation resolves /tools/:id, /:id aliases, ?tool= legacy URLs, and home /', () => {
  assert.deepEqual(parseRouteLocation('/'), { type: 'home' });
  assert.deepEqual(parseRouteLocation('/tools/currency-converter'), {
    type: 'tool',
    toolId: 'currency-converter',
  });
  assert.deepEqual(parseRouteLocation('/tools/pdf-merge-split/'), {
    type: 'tool',
    toolId: 'pdf-merge-split',
  });
  assert.deepEqual(parseRouteLocation('/qr-barcode'), {
    type: 'tool',
    toolId: 'qr-barcode',
  });
  assert.deepEqual(parseRouteLocation('/', '?tool=forex-calculator'), {
    type: 'tool',
    toolId: 'forex-calculator',
  });
  assert.deepEqual(parseRouteLocation('/', '?suite=pdf-tools'), {
    type: 'home',
    suiteFilter: 'pdf-tools',
  });
  assert.deepEqual(parseRouteLocation('/tools/non-existent'), { type: 'home' });
});

test('buildPageSeo generates unique canonical URLs and rich Schema.org graph per tool', () => {
  const homeSeo = buildPageSeo({ type: 'home' }, 'https://example.com');
  assert.equal(homeSeo.canonicalUrl, 'https://example.com/');
  const homeGraph = (homeSeo.jsonLd['@graph'] as Array<Record<string, unknown>>);
  assert.equal(homeGraph[0]['@type'], 'WebSite');
  assert.equal(homeGraph[1]['@type'], 'CollectionPage');

  const toolSeo = buildPageSeo(
    { type: 'tool', toolId: 'media-transcriber' },
    'https://example.com'
  );
  assert.equal(toolSeo.canonicalUrl, 'https://example.com/tools/media-transcriber');
  assert.ok(toolSeo.title.includes('Media Transcriber'));
  const graph = toolSeo.jsonLd['@graph'] as Array<Record<string, unknown>>;
  assert.equal(graph[0]['@type'], 'WebApplication');
  assert.equal(graph[1]['@type'], 'BreadcrumbList');
  assert.equal(graph[2]['@type'], 'FAQPage');
});

test('injectSeoIntoHtml updates title, canonical, og, twitter, and JSON-LD script cleanly', () => {
  const baseHtml = `<!doctype html><html><head>
    <title>Old</title>
    <meta name="description" content="Old desc" />
    <meta property="og:title" content="Old" />
    <meta property="og:description" content="Old desc" />
    <meta name="twitter:card" content="summary_large_image" />
  </head><body></body></html>`;

  const seo = buildPageSeo({ type: 'tool', toolId: 'loan-compound' }, 'https://marketing2advertising.com');
  const injected = injectSeoIntoHtml(baseHtml, seo);

  const escapedTitle = seo.title.replace(/&/g, '&amp;');
  assert.ok(injected.includes(`<title>${escapedTitle}</title>`));
  assert.ok(injected.includes('<link rel="canonical" href="https://marketing2advertising.com/tools/loan-compound" />'));
  assert.ok(injected.includes('<meta property="og:url" content="https://marketing2advertising.com/tools/loan-compound" />'));
  assert.ok(injected.includes(`<meta name="twitter:title" content="${escapedTitle}" />`));
  assert.ok(injected.includes('<script type="application/ld+json" id="seo-jsonld">'));
});

test('buildSitemapXml and buildRobotsTxt include home and all 21 tool URLs', () => {
  const xml = buildSitemapXml('https://marketing2advertising.com');
  assert.ok(xml.includes('<loc>https://marketing2advertising.com/</loc>'));
  for (const tool of TOOLS) {
    assert.ok(xml.includes(`<loc>https://marketing2advertising.com${getToolPath(tool.id)}</loc>`));
  }
  const robots = buildRobotsTxt('https://marketing2advertising.com');
  assert.ok(robots.includes('Sitemap: https://marketing2advertising.com/sitemap.xml'));
});
