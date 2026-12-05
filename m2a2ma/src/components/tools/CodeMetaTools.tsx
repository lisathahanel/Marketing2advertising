import { useMemo, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { TOOLS, ToolId } from '../../data/tools';
import { buildPageSeo } from '../../utils/seo';
import { minifyCode } from '../../utils/textAndCode';

const SAMPLE_SNIPPETS: Record<'html' | 'css' | 'js', string> = {
  html: `<!-- Main Header -->\n<header class="site-header">\n  <a href="/">marketing2advertising</a>\n  <nav>\n    <a href="#markets">Markets</a>\n    <a href="#finance">Finance</a>\n  </nav>\n</header>`,
  css: `/* Card Surface */\n.market-card {\n  background-color: #ffffff;\n  border: 1px solid #e2e8f0;\n  border-radius: 12px;\n  padding: 20px;\n}`,
  js: `// Calculate risk amount\nfunction calcRisk(balance, pct) {\n  const message = "Risk updated";\n  return (balance * pct) / 100;\n}`,
};

export default function CodeMetaTools() {
  const [tab, setTab] = useState<'minifier' | 'meta'>('minifier');

  // Minifier state
  const [lang, setLang] = useState<'html' | 'css' | 'js'>('css');
  const [sourceCode, setSourceCode] = useState(SAMPLE_SNIPPETS.css);
  const [copiedMin, setCopiedMin] = useState(false);

  // Meta tag previewer state
  const [metaTitle, setMetaTitle] = useState('marketing2advertising — Free Market, Finance, PDF & Web Tools');
  const [metaDesc, setMetaDesc] = useState(
    'Track live London and New York market sessions, convert fiat and crypto rates, compress images in-browser, and generate QR codes instantly.'
  );
  const [metaUrl, setMetaUrl] = useState('https://marketing2advertising.com/tools');
  const [siteName, setSiteName] = useState('marketing2advertising');
  const [copiedMeta, setCopiedMeta] = useState(false);

  const minResult = useMemo(() => minifyCode(sourceCode, lang), [sourceCode, lang]);

  const metaHtmlSnippet = useMemo(() => {
    const safeTitle = metaTitle.replace(/"/g, '&quot;');
    const safeDesc = metaDesc.replace(/"/g, '&quot;');
    const safeUrl = metaUrl.replace(/"/g, '&quot;');
    return `<title>${safeTitle}</title>
<meta name="description" content="${safeDesc}" />
<meta property="og:title" content="${safeTitle}" />
<meta property="og:description" content="${safeDesc}" />
<meta property="og:url" content="${safeUrl}" />
<meta property="og:site_name" content="${siteName}" />
<meta property="og:type" content="website" />`;
  }, [metaTitle, metaDesc, metaUrl, siteName]);

  const copyText = async (text: string, which: 'min' | 'meta') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'min') {
        setCopiedMin(true);
        setTimeout(() => setCopiedMin(false), 1600);
      } else {
        setCopiedMeta(true);
        setTimeout(() => setCopiedMeta(false), 1600);
      }
    } catch {
      // ignore
    }
  };

  let displayHost = 'marketing2advertising.com';
  let displayPath = '/tools';
  try {
    const parsed = new URL(metaUrl.startsWith('http') ? metaUrl : `https://${metaUrl}`);
    displayHost = parsed.hostname;
    displayPath = parsed.pathname === '/' ? '' : parsed.pathname;
  } catch {
    // keep fallback
  }

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        <button
          type="button"
          onClick={() => setTab('minifier')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'minifier'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          HTML / CSS / JS Minifier
        </button>
        <button
          type="button"
          onClick={() => setTab('meta')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'meta'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Google & WhatsApp Meta Previewer
        </button>
      </div>

      {tab === 'minifier' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              {(['html', 'css', 'js'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => {
                    setLang(l);
                    setSourceCode(SAMPLE_SNIPPETS[l]);
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-mono font-semibold uppercase ${
                    lang === l
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
              <span className="text-slate-500 dark:text-slate-400">
                {minResult.originalBytes} B → {minResult.minifiedBytes} B
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Saved {Math.max(0, minResult.savingsPct).toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="min-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Source {lang.toUpperCase()}
              </label>
              <textarea
                id="min-input"
                rows={9}
                value={sourceCode}
                onChange={(e) => setSourceCode(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="min-output" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Minified Output
                </label>
                <button
                  type="button"
                  onClick={() => copyText(minResult.minified, 'min')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  {copiedMin ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedMin ? 'Copied' : 'Copy Output'}</span>
                </button>
              </div>
              <textarea
                id="min-output"
                rows={9}
                readOnly
                value={minResult.minified}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.05fr]">
          {/* Inputs */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <label htmlFor="meta-page-preset" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Load Page SEO Preset
              </label>
              <select
                id="meta-page-preset"
                defaultValue="home"
                onChange={(e) => {
                  const val = e.target.value;
                  const origin =
                    typeof window !== 'undefined' && window.location.origin
                      ? window.location.origin
                      : 'https://marketing2advertising.com';
                  const seo =
                    val === 'home'
                      ? buildPageSeo({ type: 'home' }, origin)
                      : buildPageSeo({ type: 'tool', toolId: val as ToolId }, origin);
                  setMetaTitle(seo.title);
                  setMetaDesc(seo.description);
                  setMetaUrl(seo.canonicalUrl);
                  setSiteName(seo.ogSiteName);
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="home">Home Hub — All 21 Tools (/)</option>
                {TOOLS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.number}. {t.shortName} (/tools/{t.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="meta-title" className="font-medium text-slate-600 dark:text-slate-400">
                  SEO Title Tag
                </label>
                <span className={`font-mono ${metaTitle.length > 60 ? 'text-amber-600' : 'text-slate-400'}`}>
                  {metaTitle.length}/60 chars
                </span>
              </div>
              <input
                id="meta-title"
                type="text"
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="meta-desc" className="font-medium text-slate-600 dark:text-slate-400">
                  Meta Description
                </label>
                <span className={`font-mono ${metaDesc.length > 160 ? 'text-amber-600' : 'text-slate-400'}`}>
                  {metaDesc.length}/160 chars
                </span>
              </div>
              <textarea
                id="meta-desc"
                rows={3}
                value={metaDesc}
                onChange={(e) => setMetaDesc(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="meta-url" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Canonical URL
                </label>
                <input
                  id="meta-url"
                  type="text"
                  value={metaUrl}
                  onChange={(e) => setMetaUrl(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="meta-site" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Site Name
                </label>
                <input
                  id="meta-site"
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Ready-to-Paste &lt;head&gt; Tags
                </span>
                <button
                  type="button"
                  onClick={() => copyText(metaHtmlSnippet, 'meta')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  {copiedMeta ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedMeta ? 'Copied HTML' : 'Copy Tags'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {metaHtmlSnippet}
              </pre>
            </div>
          </div>

          {/* Live Previews */}
          <div className="space-y-4">
            {/* Google SERP Preview */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Google Search Result Preview
              </p>
              <div className="space-y-1">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{siteName}</span>
                  <span className="mx-1">·</span>
                  <span>
                    {displayHost}
                    {displayPath}
                  </span>
                </div>
                <h4 className="text-lg font-medium text-blue-700 dark:text-blue-400 leading-snug line-clamp-1">
                  {metaTitle || 'Untitled Page'}
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                  {metaDesc || 'Add a meta description to preview how Google displays your snippet.'}
                </p>
              </div>
            </div>

            {/* WhatsApp Link Preview */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-slate-900 p-5">
              <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                WhatsApp Share Card Preview
              </p>
              <div className="max-w-md rounded-lg bg-emerald-100/80 dark:bg-emerald-950/50 p-2.5">
                <div className="rounded-md bg-white/90 dark:bg-slate-950/80 p-3 space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {metaTitle || 'Untitled Page'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {metaDesc}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-500">{displayHost}</p>
                </div>
                <p className="mt-2 px-1 text-xs text-blue-700 dark:text-blue-400 underline break-all">
                  {metaUrl}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
