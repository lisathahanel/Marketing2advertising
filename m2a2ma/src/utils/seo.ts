import { SUITES, SuiteId, TOOLS, ToolDefinition, ToolId, getToolById } from '../data/tools';

export interface ToolFaqItem {
  q: string;
  a: string;
}

export interface ToolSeoDetail {
  seoTitle: string;
  seoDescription: string;
  applicationCategory:
    | 'FinanceApplication'
    | 'UtilitiesApplication'
    | 'MultimediaApplication'
    | 'DeveloperApplication'
    | 'BusinessApplication';
  highlights: string[];
  faqs: ToolFaqItem[];
}

export const SITE_NAME = 'marketing2advertising';
export const DEFAULT_SITE_ORIGIN = 'https://marketing2advertising.com';

export const TOOL_SEO_DETAILS: Record<ToolId, ToolSeoDetail> = {
  'session-clock': {
    seoTitle: 'Forex & Stock Market Session Clock | marketing2advertising',
    seoDescription:
      'Track live open and closed countdowns for Sydney, Tokyo, London, and New York markets with automatic local timezone and overlap alerts.',
    applicationCategory: 'FinanceApplication',
    highlights: [
      'Real-time OPEN/CLOSED status and countdown timers for Sydney, Tokyo, London, and New York.',
      'Glowing London–New York peak liquidity overlap indicator synced to your timezone.',
      '24-hour session timeline and major global equity exchange hours table.',
    ],
    faqs: [
      {
        q: 'When is the London and New York Forex overlap?',
        a: 'The high-volume London–New York session overlap runs between 13:00 and 17:00 UTC on weekdays and adjusts automatically to your selected local timezone.',
      },
      {
        q: 'Does the market clock adjust for Daylight Saving Time?',
        a: 'Yes. Selecting any regional timezone uses browser IANA timezone data so local open and close times stay aligned.',
      },
    ],
  },
  'timezone-planner': {
    seoTitle: 'Global Meeting & Time-Zone Planner | marketing2advertising',
    seoDescription:
      'Compare business hours side by side across Kampala, Dubai, London, New York, and Tokyo using an interactive 24-hour meeting slider.',
    applicationCategory: 'BusinessApplication',
    highlights: [
      'Interactive 24-hour slider updates every global city clock simultaneously.',
      'Instant work-hour badges highlight overlapping daytime slots for remote teams.',
      'Quick presets to add or remove major international business hubs.',
    ],
    faqs: [
      {
        q: 'How do I find the best time for an international call?',
        a: 'Drag the meeting hour slider until the target cities show green Business Hours badges, then copy the scheduled times in one click.',
      },
      {
        q: 'Can I compare custom cities beyond the default list?',
        a: 'Yes, you can add or swap cities from major regions across Africa, Europe, the Middle East, Asia-Pacific, and the Americas.',
      },
    ],
  },
  'market-ticker': {
    seoTitle: 'Live Market Ticker & Price Mini-Chart | marketing2advertising',
    seoDescription:
      'Monitor real-time price strips and interactive trend charts for EUR/USD, GBP/USD, USD/JPY, Gold, S&P 500, and Bitcoin.',
    applicationCategory: 'FinanceApplication',
    highlights: [
      'Live market strip tracking major Forex pairs, commodities, equity indices, and Bitcoin.',
      'Interactive SVG price trend chart with timeframe switching and key level stats.',
      'Runs cleanly in-browser with automatic refreshes and zero account sign-in.',
    ],
    faqs: [
      {
        q: 'Which assets are included in the Live Market Ticker?',
        a: 'It covers EUR/USD, GBP/USD, USD/JPY, Gold (XAU/USD), S&P 500, and Bitcoin (BTC/USD) with interactive mini-charts.',
      },
      {
        q: 'Do I need an API key to view the market charts?',
        a: 'No API key or login is required; quotes and reference series load directly in your browser.',
      },
    ],
  },
  'focus-timer': {
    seoTitle: 'Pomodoro Focus Timer & Countdown Clock | marketing2advertising',
    seoDescription:
      'Stay productive with a 25/5 Pomodoro focus timer and custom event countdown clock featuring synthesized browser audio chimes.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Customizable Focus, Short Break, and Long Break intervals with instant audio alerts.',
      'Persistent custom event countdown clock saved locally across browser reloads.',
      'Synthesized Web Audio chimes work offline with zero external audio downloads.',
    ],
    faqs: [
      {
        q: 'Do my countdown events stay saved if I refresh the page?',
        a: 'Yes. Custom countdown event titles and target dates are stored locally in your browser localStorage.',
      },
      {
        q: 'Does the timer play sound alerts without permissions?',
        a: 'Once you press Start, the timer uses built-in Web Audio API synthesis to chime cleanly when a session completes.',
      },
    ],
  },
  'currency-converter': {
    seoTitle: 'Live Currency & Crypto Converter | marketing2advertising',
    seoDescription:
      'Convert instantly between USD, EUR, GBP, UGX, KES, NGN, ZAR, and BTC, ETH, USDT, or TON with live reference exchange rates.',
    applicationCategory: 'FinanceApplication',
    highlights: [
      'Two-way instant conversion across major global fiat, African currencies, and top cryptocurrencies.',
      'Includes UGX, KES, NGN, ZAR, USD, EUR, GBP, BTC, ETH, USDT, and TON.',
      'One-click currency swap and quick multi-currency comparison table.',
    ],
    faqs: [
      {
        q: 'Which regional and crypto currencies are supported?',
        a: 'You can convert between USD, EUR, GBP, UGX, KES, NGN, ZAR, BTC, ETH, USDT, and TON in either direction.',
      },
      {
        q: 'Does the converter cache recent exchange rates offline?',
        a: 'Yes, the latest fetched rate snapshot is cached locally in your browser so conversions still work if your connection drops.',
      },
    ],
  },
  'forex-calculator': {
    seoTitle: 'Forex Position Size & Risk/Reward Tool | marketing2advertising',
    seoDescription:
      'Calculate exact Forex lot sizes, pip risk value, and take-profit risk-to-reward ratios from account balance and stop-loss pips.',
    applicationCategory: 'FinanceApplication',
    highlights: [
      'Exact standard, mini, and micro lot size calculation based on account risk percentage.',
      'Instant Risk-to-Reward ratio and projected profit breakdown across target pips.',
      'Supports major USD pairs, JPY pairs, and Gold (XAU/USD) pip conventions.',
    ],
    faqs: [
      {
        q: 'How is Forex position size calculated?',
        a: 'Position size divides your dollar risk amount (Balance × Risk %) by the stop-loss distance in pips multiplied by the pip value per standard lot.',
      },
      {
        q: 'Does this support micro lots and mini lots?',
        a: 'Yes, results display exact Standard (1.0), Mini (0.10), and Micro (0.01) lot equivalents side by side.',
      },
    ],
  },
  'loan-compound': {
    seoTitle: 'Loan, Mortgage & Compound Interest Calc | marketing2advertising',
    seoDescription:
      'Estimate monthly loan repayments, total mortgage interest, and compound investment growth with visual principal vs. interest bars.',
    applicationCategory: 'FinanceApplication',
    highlights: [
      'Monthly loan and mortgage EMI schedule showing total principal vs. total interest.',
      'Compound savings growth simulator with recurring monthly contributions.',
      'Visual breakdown bar compares principal paid against cumulative interest cost.',
    ],
    faqs: [
      {
        q: 'Can I switch between Loan/Mortgage and Compound Savings modes?',
        a: 'Yes, both modes are built into the calculator so you can evaluate borrowing costs or long-term compounding.',
      },
      {
        q: 'Does changing the compounding frequency update projections immediately?',
        a: 'Yes, all totals, visual bars, and yearly balances recalculate instantaneously in your browser.',
      },
    ],
  },
  'margin-fees': {
    seoTitle: 'Profit Margin & Mobile Money Fee Calc | marketing2advertising',
    seoDescription:
      'Calculate business profit margins, markups, VAT/tax, discounts, and MTN MoMo, Airtel Money, or M-Pesa withdrawal fee estimates.',
    applicationCategory: 'FinanceApplication',
    highlights: [
      'Compute gross margin %, markup %, net profit, VAT, and discount pricing in one view.',
      'Regional mobile money transfer and cash-out fee estimator for MTN, Airtel, and M-Pesa.',
      'Displays exact net amount received and total cost including transaction charges.',
    ],
    faqs: [
      {
        q: 'What is the difference between margin and markup shown here?',
        a: 'Profit margin measures profit as a percentage of selling price, whereas markup measures profit as a percentage of cost price.',
      },
      {
        q: 'Are mobile money fee tiers customizable?',
        a: 'Yes, you can pick preset regional fee structures or adjust percentages to match your operator tariff.',
      },
    ],
  },
  'pdf-merge-split': {
    seoTitle: 'Merge, Split & Organize PDF Pages Free | marketing2advertising',
    seoDescription:
      'Combine multiple PDF files, extract custom page ranges, split every page into a ZIP, or reorder and delete PDF pages in your browser.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Merge unlimited PDF documents in custom order with zero file upload queues.',
      'Extract exact page ranges or burst all pages into individual downloadable files.',
      'Visual page organizer to rotate, duplicate, reorder, or delete specific pages.',
    ],
    faqs: [
      {
        q: 'Are my PDF documents uploaded to an external server?',
        a: 'Never. All PDF merging, splitting, and page reordering runs 100% locally inside your browser using client-side memory.',
      },
      {
        q: 'Can I test the PDF tools without preparing my own file?',
        a: 'Yes, click Load Sample PDF to generate a multi-page test document immediately.',
      },
    ],
  },
  'pdf-compress-rotate': {
    seoTitle: 'Compress, Rotate & Repair PDF Online | marketing2advertising',
    seoDescription:
      'Reduce PDF file size, rotate individual or all pages 90/180/270 degrees, edit PDF metadata, and rebuild structure privately.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Compress PDFs by stripping unused objects or rasterizing oversized scans cleanly.',
      'Rotate all pages or specific page selections by 90°, 180°, or 270°.',
      'Inspect and repair PDF title, author, subject, and keyword metadata fields.',
    ],
    faqs: [
      {
        q: 'How does browser PDF compression shrink large files?',
        a: 'It offers both lossless stream re-saving and adjustable DPI image optimization to drastically cut scanned PDF sizes.',
      },
      {
        q: 'Can I edit PDF document title and author metadata?',
        a: 'Yes, the built-in metadata editor updates Title, Author, Subject, and Keywords before exporting a fresh PDF.',
      },
    ],
  },
  'pdf-converter': {
    seoTitle: 'PDF to JPG, PNG, Text & HTML Converter | marketing2advertising',
    seoDescription:
      'Convert PDF pages to crisp JPG or PNG images, extract clean text/HTML, or turn formatted notes and HTML markup into a PDF.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Render PDF pages to downloadable JPG or PNG images individually or bundled as a ZIP.',
      'Extract readable plain text per page from multi-page PDF documents.',
      'Generate formatted A4 or Letter PDFs directly from plain text or HTML snippets.',
    ],
    faqs: [
      {
        q: 'Can I choose image quality when exporting PDF to JPG or PNG?',
        a: 'Yes, you can pick output format and render scale before downloading single pages or all pages together.',
      },
      {
        q: 'Does Text/HTML to PDF work offline?',
        a: 'Yes, PDF generation runs completely inside your browser with zero external server requests.',
      },
    ],
  },
  'pdf-edit-sign': {
    seoTitle: 'Watermark, Page Numbers & Sign PDF | marketing2advertising',
    seoDescription:
      'Stamp diagonal text watermarks, insert customizable page numbers, and draw handwritten digital signatures directly onto PDFs.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Add diagonal watermarks with customizable text, opacity, font size, and color.',
      'Insert automatic page numbering (e.g., Page 1 of 5) in header or footer corners.',
      'Draw or preview a crisp handwritten signature and place it onto any PDF page.',
    ],
    faqs: [
      {
        q: 'Can I choose which PDF page receives my signature?',
        a: 'Yes, select any target page number and adjust signature placement and scale before downloading.',
      },
      {
        q: 'Is my drawn signature stored anywhere?',
        a: 'No. Your signature canvas stays purely in memory for the current session and is embedded directly into your local PDF.',
      },
    ],
  },
  'pdf-security': {
    seoTitle: 'Protect & Unlock PDF Password Utility | marketing2advertising',
    seoDescription:
      'Inspect PDF encryption status, prepare password-protected or permission-locked PDF exports, and unlock protected PDFs locally.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Set user/owner passwords and restrict printing, copying, or document modification.',
      'Unlock password-protected PDF files locally when you supply the valid password.',
      'Runs strictly on-device so sensitive contracts never leave your computer.',
    ],
    faqs: [
      {
        q: 'Can I restrict copying or printing on an exported PDF?',
        a: 'Yes, toggle permission checkboxes for printing, copying text, and modifying pages before saving.',
      },
      {
        q: 'How does Unlock PDF work?',
        a: 'Provide the document password to decrypt and save an unlocked copy locally without uploading your file.',
      },
    ],
  },
  'media-transcriber': {
    seoTitle: 'Media Transcriber & Voice Translator | marketing2advertising',
    seoDescription:
      'Play any video or audio link in the background, capture live speech transcripts, translate across languages, and listen with browser voices.',
    applicationCategory: 'MultimediaApplication',
    highlights: [
      'Supports YouTube, Vimeo, direct MP4/MP3/WebM/WAV URLs, and local media files.',
      'Persistent mini-dock keeps media playing and listening as you switch across tools.',
      'Zero-API-key live translation and native browser SpeechSynthesis voice playback.',
    ],
    faqs: [
      {
        q: 'Does playback stop if I open another calculator or PDF tool?',
        a: 'No. The Background Media & Voice Dock stays active so your video, audio, and live transcription keep running.',
      },
      {
        q: 'Can I export the live captions or translated transcript?',
        a: 'Yes, download timestamped .SRT subtitles or clean .TXT transcripts at any moment.',
      },
    ],
  },
  'image-compressor': {
    seoTitle: 'Browser Image Compressor & Resizer | marketing2advertising',
    seoDescription:
      'Shrink oversized photos under 200KB or resize exact pixel dimensions for passports, job portals, and websites via HTML5 Canvas.',
    applicationCategory: 'MultimediaApplication',
    highlights: [
      'Smart target-KB compression shrinks multi-megabyte photos to portal limits.',
      'Lock aspect ratio or set custom width/height pixels for passport and ID uploads.',
      'Live side-by-side size savings comparison with instant JPG, PNG, or WEBP download.',
    ],
    faqs: [
      {
        q: 'Are photos compressed without losing privacy?',
        a: 'Yes. Resizing and compression run 100% locally via HTML5 Canvas—images are never uploaded.',
      },
      {
        q: 'Can I compress multiple images to under 200KB?',
        a: 'Set your target quality or dimension preset and download optimized photos immediately.',
      },
    ],
  },
  'image-converter-pdf': {
    seoTitle: 'Image Format Converter & PDF Merger | marketing2advertising',
    seoDescription:
      'Convert PNG, JPG, and WEBP photos locally or combine multiple images into a single clean downloadable PDF right in your browser.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Batch convert photos between PNG, JPG, and WEBP with transparent-to-white handling.',
      'Combine and reorder multiple images into a unified multi-page PDF document.',
      'Zero file-count limits and instant browser-side generation.',
    ],
    faqs: [
      {
        q: 'Can I reorder photos before merging them into a PDF?',
        a: 'Yes, move uploaded photos up or down in the queue before generating the final PDF.',
      },
      {
        q: 'What happens when converting transparent PNGs to JPG?',
        a: 'Transparent pixels are automatically filled with a clean solid white background instead of turning black.',
      },
    ],
  },
  'qr-barcode': {
    seoTitle: 'Custom QR Code & Code 128 Generator | marketing2advertising',
    seoDescription:
      'Create high-resolution downloadable PNG QR codes and Code 128 barcodes for URLs, WhatsApp links, Wi-Fi logins, and product SKUs.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Dedicated builders for Website URLs, WhatsApp click-to-chat links, Wi-Fi logins, and plain text.',
      'Includes crisp Code 128 linear barcode mode for retail SKUs and inventory labels.',
      'Customize foreground/background colors, error correction level, size, and caption.',
    ],
    faqs: [
      {
        q: 'Can people join my Wi-Fi automatically by scanning the QR code?',
        a: 'Yes, the Wi-Fi mode encodes standard WIFI:T:WPA;S:...;P:... credentials supported by iOS and Android cameras.',
      },
      {
        q: 'What resolution are downloaded QR codes?',
        a: 'Export crisp PNG files up to 1024×1024px suitable for both digital sharing and print.',
      },
    ],
  },
  'word-counter': {
    seoTitle: 'Word Counter & Case Converter Online | marketing2advertising',
    seoDescription:
      'Count words, characters, sentences, paragraphs, and reading time while converting text between UPPERCASE, lowercase, and Title Case.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Live counts for words, characters (with/without spaces), sentences, and paragraphs.',
      'Estimates reading time and speaking duration for articles, scripts, and essays.',
      'One-click UPPERCASE, lowercase, Title Case, Sentence case, and whitespace cleanup.',
    ],
    faqs: [
      {
        q: 'How are reading and speaking times calculated?',
        a: 'Reading time uses an average pace of 200 words per minute, while speaking time estimates 130 words per minute.',
      },
      {
        q: 'Is pasted text saved or sent anywhere?',
        a: 'No. Everything stays purely inside your local browser session.',
      },
    ],
  },
  'password-generator': {
    seoTitle: 'Strong Password, Passphrase & PIN Tool | marketing2advertising',
    seoDescription:
      'Generate cryptographically random passwords, memorable Diceware-style passphrases, and numeric PINs with live entropy strength scores.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Powered by browser Web Crypto API (crypto.getRandomValues) for true randomness.',
      'Switch between complex symbol passwords, multi-word passphrases, and secure PINs.',
      'Real-time bit entropy and crack-resistance indicator with one-click copy.',
    ],
    faqs: [
      {
        q: 'Is this password generator safe to use for banking or accounts?',
        a: 'Yes. Passwords are generated offline in memory using window.crypto.getRandomValues and never transmitted.',
      },
      {
        q: 'Can I exclude ambiguous characters like 0/O or l/1?',
        a: 'Yes, enable the Exclude Ambiguous option to avoid visually similar characters.',
      },
    ],
  },
  'date-calculator': {
    seoTitle: 'Age, Date Duration & Working-Days Calc | marketing2advertising',
    seoDescription:
      'Calculate exact age in years, months, and days, measure countdowns, and count business working days between any two dates.',
    applicationCategory: 'UtilitiesApplication',
    highlights: [
      'Exact chronological age breakdown down to years, months, days, and next birthday.',
      'Business-day calculator automatically excludes Saturdays and Sundays (with optional holiday deduction).',
      'Instant total weeks, hours, and calendar days between contract or exam dates.',
    ],
    faqs: [
      {
        q: 'How does the working-days calculator handle weekends?',
        a: 'It counts Monday through Friday between your start and end dates and lets you subtract custom public holidays.',
      },
      {
        q: 'Does exact age calculation account for leap years?',
        a: 'Yes, calendar month lengths and leap-year February dates are handled accurately.',
      },
    ],
  },
  'code-meta-tools': {
    seoTitle: 'HTML/CSS/JS Minifier & SEO Previewer | marketing2advertising',
    seoDescription:
      'Minify HTML, CSS, and JavaScript safely in-browser, preview Google SERP and WhatsApp OpenGraph cards, and inspect SEO tags per tool.',
    applicationCategory: 'DeveloperApplication',
    highlights: [
      'Compress HTML, CSS, and JavaScript snippets locally with byte-savings percentages.',
      'Live Google SERP, WhatsApp share card, and OpenGraph meta tag generator.',
      'Preload and inspect SEO metadata from any marketing2advertising tool page in one click.',
    ],
    faqs: [
      {
        q: 'Does the JS minifier break quoted URLs or strings?',
        a: 'No, string literals are preserved intact while comments and excess whitespace are safely stripped.',
      },
      {
        q: 'Can I copy ready-to-paste OpenGraph HTML meta tags?',
        a: 'Yes, the generated <title>, description, and og:* tags update live for instant copying.',
      },
    ],
  },
};

export type AppRoute =
  | { type: 'home'; suiteFilter?: SuiteId }
  | { type: 'tool'; toolId: ToolId };

export interface PageSeoData {
  routeType: 'home' | 'tool';
  toolId?: ToolId;
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogType: 'website';
  ogSiteName: string;
  jsonLd: Record<string, unknown>;
}

export function getToolPath(toolId: ToolId): string {
  return `/tools/${toolId}`;
}

export function normalizeOrigin(origin?: string): string {
  const clean = (origin || DEFAULT_SITE_ORIGIN).trim().replace(/\/+$/, '');
  return clean || DEFAULT_SITE_ORIGIN;
}

export function parseRouteLocation(pathname: string, search = ''): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const segments = cleanPath.split('/').filter(Boolean);

  // Match /tools/<toolId>
  if (segments.length === 2 && segments[0].toLowerCase() === 'tools') {
    const candidate = segments[1].toLowerCase() as ToolId;
    if (TOOLS.some((t) => t.id === candidate)) {
      return { type: 'tool', toolId: candidate };
    }
  }

  // Match direct /<toolId> alias
  if (segments.length === 1) {
    const candidate = segments[0].toLowerCase() as ToolId;
    if (TOOLS.some((t) => t.id === candidate)) {
      return { type: 'tool', toolId: candidate };
    }
  }

  // Legacy query param ?tool=<toolId> or suite filter ?suite=<suiteId>
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const paramTool = params.get('tool')?.toLowerCase() as ToolId | undefined;
    if (paramTool && TOOLS.some((t) => t.id === paramTool)) {
      return { type: 'tool', toolId: paramTool };
    }
    const paramSuite = params.get('suite')?.toLowerCase() as SuiteId | undefined;
    if (paramSuite && SUITES.some((s) => s.id === paramSuite)) {
      return { type: 'home', suiteFilter: paramSuite };
    }
  } catch {
    // ignore malformed query strings
  }

  return { type: 'home' };
}

export function buildPageSeo(route: AppRoute, origin?: string): PageSeoData {
  const baseOrigin = normalizeOrigin(origin);

  if (route.type === 'tool') {
    const tool: ToolDefinition = getToolById(route.toolId);
    const detail = TOOL_SEO_DETAILS[tool.id];
    const suite = SUITES.find((s) => s.id === tool.suiteId) ?? SUITES[0];
    const canonicalUrl = `${baseOrigin}${getToolPath(tool.id)}`;

    return {
      routeType: 'tool',
      toolId: tool.id,
      title: detail.seoTitle,
      description: detail.seoDescription,
      keywords: [...tool.keywords, suite.label.toLowerCase(), SITE_NAME].join(', '),
      canonicalUrl,
      ogType: 'website',
      ogSiteName: SITE_NAME,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebApplication',
            name: tool.name,
            alternateName: tool.shortName,
            url: canonicalUrl,
            description: detail.seoDescription,
            applicationCategory: detail.applicationCategory,
            operatingSystem: 'All',
            isAccessibleForFree: true,
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
            },
            publisher: {
              '@type': 'Organization',
              name: SITE_NAME,
              url: `${baseOrigin}/`,
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: SITE_NAME,
                item: `${baseOrigin}/`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: suite.label,
                item: `${baseOrigin}/?suite=${suite.id}`,
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: tool.shortName,
                item: canonicalUrl,
              },
            ],
          },
          {
            '@type': 'FAQPage',
            mainEntity: detail.faqs.map((faq) => ({
              '@type': 'Question',
              name: faq.q,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faq.a,
              },
            })),
          },
        ],
      },
    };
  }

  const homeUrl = `${baseOrigin}/`;
  const homeTitle = `${SITE_NAME} — 21 Free Market, Finance, PDF, Media & Web Tools`;
  const homeDescription =
    'Open any of 21 free browser-based apps on its own page: live market clocks, forex & loan calculators, PDF tools, media transcriber, image & QR utilities.';

  return {
    routeType: 'home',
    title: homeTitle,
    description: homeDescription,
    keywords:
      'marketing2advertising, online tools, forex session clock, currency converter, pdf tools, media transcriber, qr generator, image compressor',
    canonicalUrl: homeUrl,
    ogType: 'website',
    ogSiteName: SITE_NAME,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: SITE_NAME,
          url: homeUrl,
          description: homeDescription,
        },
        {
          '@type': 'CollectionPage',
          name: homeTitle,
          url: homeUrl,
          description: homeDescription,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: TOOLS.length,
            itemListElement: TOOLS.map((tool, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: tool.name,
              url: `${baseOrigin}${getToolPath(tool.id)}`,
            })),
          },
        },
      ],
    },
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function injectSeoIntoHtml(htmlTemplate: string, seo: PageSeoData): string {
  const safeTitle = escapeHtmlText(seo.title);
  const safeTitleAttr = escapeHtmlAttr(seo.title);
  const safeDescAttr = escapeHtmlAttr(seo.description);
  const safeKeywordsAttr = escapeHtmlAttr(seo.keywords);
  const safeCanonicalAttr = escapeHtmlAttr(seo.canonicalUrl);
  const safeSiteNameAttr = escapeHtmlAttr(seo.ogSiteName);
  const safeJsonLd = JSON.stringify(seo.jsonLd).replace(/<\/script/gi, '<\\/script');

  let out = htmlTemplate;

  const replaceOrInsert = (pattern: RegExp, tag: string) => {
    if (pattern.test(out)) {
      out = out.replace(pattern, () => tag);
    } else {
      out = out.replace('</head>', () => `    ${tag}\n  </head>`);
    }
  };

  replaceOrInsert(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  replaceOrInsert(
    /<meta\s+name=["']description["'][\s\S]*?\/?>/i,
    `<meta name="description" content="${safeDescAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+name=["']keywords["'][\s\S]*?\/?>/i,
    `<meta name="keywords" content="${safeKeywordsAttr}" />`
  );
  replaceOrInsert(
    /<link\s+rel=["']canonical["'][\s\S]*?\/?>/i,
    `<link rel="canonical" href="${safeCanonicalAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+property=["']og:type["'][\s\S]*?\/?>/i,
    `<meta property="og:type" content="${seo.ogType}" />`
  );
  replaceOrInsert(
    /<meta\s+property=["']og:site_name["'][\s\S]*?\/?>/i,
    `<meta property="og:site_name" content="${safeSiteNameAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+property=["']og:url["'][\s\S]*?\/?>/i,
    `<meta property="og:url" content="${safeCanonicalAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+property=["']og:title["'][\s\S]*?\/?>/i,
    `<meta property="og:title" content="${safeTitleAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+property=["']og:description["'][\s\S]*?\/?>/i,
    `<meta property="og:description" content="${safeDescAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+name=["']twitter:card["'][\s\S]*?\/?>/i,
    `<meta name="twitter:card" content="summary_large_image" />`
  );
  replaceOrInsert(
    /<meta\s+name=["']twitter:title["'][\s\S]*?\/?>/i,
    `<meta name="twitter:title" content="${safeTitleAttr}" />`
  );
  replaceOrInsert(
    /<meta\s+name=["']twitter:description["'][\s\S]*?\/?>/i,
    `<meta name="twitter:description" content="${safeDescAttr}" />`
  );
  replaceOrInsert(
    /<script\s+type=["']application\/ld\+json["'](?:\s+id=["']seo-jsonld["'])?[\s\S]*?<\/script>/i,
    `<script type="application/ld+json" id="seo-jsonld">${safeJsonLd}</script>`
  );

  return out;
}

export function buildSitemapXml(origin?: string): string {
  const baseOrigin = normalizeOrigin(origin);
  const urls = [
    { loc: `${baseOrigin}/`, priority: '1.0', changefreq: 'daily' },
    ...TOOLS.map((tool) => ({
      loc: `${baseOrigin}${getToolPath(tool.id)}`,
      priority: '0.9',
      changefreq: 'weekly',
    })),
  ];

  const entries = urls
    .map(
      (u) => `  <url>\n    <loc>${escapeHtmlText(u.loc)}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildRobotsTxt(origin?: string): string {
  const baseOrigin = normalizeOrigin(origin);
  return `User-agent: *\nAllow: /\n\nSitemap: ${baseOrigin}/sitemap.xml\n`;
}
