export type SuiteId = 'markets-time' | 'finance-crypto' | 'pdf-tools' | 'image-qr' | 'text-web';

export type ToolId =
  | 'session-clock'
  | 'timezone-planner'
  | 'market-ticker'
  | 'focus-timer'
  | 'currency-converter'
  | 'forex-calculator'
  | 'loan-compound'
  | 'margin-fees'
  | 'pdf-merge-split'
  | 'pdf-compress-rotate'
  | 'pdf-converter'
  | 'pdf-edit-sign'
  | 'pdf-security'
  | 'media-transcriber'
  | 'image-compressor'
  | 'image-converter-pdf'
  | 'qr-barcode'
  | 'word-counter'
  | 'password-generator'
  | 'date-calculator'
  | 'code-meta-tools';

export interface SuiteDefinition {
  id: SuiteId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ToolDefinition {
  id: ToolId;
  number: number;
  suiteId: SuiteId;
  name: string;
  shortName: string;
  description: string;
  keywords: string[];
}

export const SUITES: SuiteDefinition[] = [
  {
    id: 'markets-time',
    label: 'Markets & Time',
    shortLabel: 'Markets',
    description: 'Live global market sessions, time-zone planner, asset charts, and focus timers.',
  },
  {
    id: 'finance-crypto',
    label: 'Finance & Crypto',
    shortLabel: 'Finance',
    description: 'Currency and crypto rates, forex risk sizing, loan amortization, and margin calculators.',
  },
  {
    id: 'pdf-tools',
    label: 'PDF Tools',
    shortLabel: 'PDF',
    description: 'Merge, split, compress, rotate, convert, watermark, number, sign, and secure PDFs locally.',
  },
  {
    id: 'image-qr',
    label: 'Media & QR',
    shortLabel: 'Media/QR',
    description: 'Background video/audio transcriber & voice reader, image compression, PDF merge, and QR/barcodes.',
  },
  {
    id: 'text-web',
    label: 'Text & Web',
    shortLabel: 'Text/Web',
    description: 'Word counters, password security, business-day math, minifiers, and SERP previews.',
  },
];

export const TOOLS: ToolDefinition[] = [
  {
    id: 'session-clock',
    number: 1,
    suiteId: 'markets-time',
    name: 'Forex & Stock Market Session Clock',
    shortName: 'Session Clock',
    description: 'Live open/closed countdowns for Sydney, Tokyo, London, and New York plus overlap alerts.',
    keywords: ['forex', 'market', 'session', 'clock', 'london', 'new york', 'tokyo', 'sydney', 'overlap', 'nyse', 'lse'],
  },
  {
    id: 'timezone-planner',
    number: 2,
    suiteId: 'markets-time',
    name: 'Global Meeting & Time-Zone Planner',
    shortName: 'Time-Zone Planner',
    description: 'Side-by-side city time comparison slider across Kampala, Dubai, London, New York, and Tokyo.',
    keywords: ['timezone', 'time zone', 'meeting', 'world clock', 'kampala', 'dubai', 'london', 'remote', 'slider'],
  },
  {
    id: 'market-ticker',
    number: 3,
    suiteId: 'markets-time',
    name: 'Live Market Ticker & Mini-Chart',
    shortName: 'Market Ticker',
    description: 'Real-time price strip and interactive charts for EUR/USD, GBP/USD, Gold, S&P 500, and Bitcoin.',
    keywords: ['ticker', 'chart', 'eurusd', 'gbpusd', 'usdjpy', 'gold', 'xauusd', 'sp500', 'bitcoin', 'btc', 'prices'],
  },
  {
    id: 'focus-timer',
    number: 4,
    suiteId: 'markets-time',
    name: 'Pomodoro Focus Timer & Countdown Clock',
    shortName: 'Focus Timer',
    description: '25/5 work and study intervals plus custom event countdowns with synthesized audio chimes.',
    keywords: ['pomodoro', 'timer', 'focus', 'study', 'countdown', 'alarm', 'clock', 'productivity'],
  },
  {
    id: 'currency-converter',
    number: 5,
    suiteId: 'finance-crypto',
    name: 'Live Currency & Crypto Converter',
    shortName: 'Currency & Crypto',
    description: 'Instant two-way conversion for major fiat, UGX, KES, NGN, ZAR, and BTC, ETH, USDT, TON.',
    keywords: ['currency', 'converter', 'exchange', 'rate', 'usd', 'eur', 'gbp', 'ugx', 'kes', 'ngn', 'zar', 'btc', 'eth', 'usdt', 'ton'],
  },
  {
    id: 'forex-calculator',
    number: 6,
    suiteId: 'finance-crypto',
    name: 'Forex Position Size & Risk/Reward Calculator',
    shortName: 'Forex Lot Size',
    description: 'Calculate exact standard, mini, and micro lot sizes from balance, risk %, and stop-loss pips.',
    keywords: ['forex', 'position size', 'lot', 'pip', 'risk', 'reward', 'stop loss', 'trading', 'margin'],
  },
  {
    id: 'loan-compound',
    number: 7,
    suiteId: 'finance-crypto',
    name: 'Loan, Mortgage & Compound Interest Calculator',
    shortName: 'Loan & Compound',
    description: 'Monthly repayments, total interest paid, amortization schedule, and compound savings growth.',
    keywords: ['loan', 'mortgage', 'compound', 'interest', 'amortization', 'savings', 'emi', 'repayment'],
  },
  {
    id: 'margin-fees',
    number: 8,
    suiteId: 'finance-crypto',
    name: 'Mobile Money & Bank Fee / Profit Margin Calculator',
    shortName: 'Margin & Fees',
    description: 'Calculate business profit margins, discounts, VAT, and MTN/Airtel/M-Pesa transfer fees.',
    keywords: ['profit', 'margin', 'markup', 'vat', 'tax', 'discount', 'mobile money', 'momo', 'mpesa', 'airtel', 'fees'],
  },
  {
    id: 'pdf-merge-split',
    number: 9,
    suiteId: 'pdf-tools',
    name: 'Merge, Split & Organize PDF Pages',
    shortName: 'Merge & Split PDF',
    description: 'Combine multiple PDFs, extract page ranges, split every page to ZIP, or reorder and delete pages.',
    keywords: ['pdf', 'merge', 'split', 'combine', 'extract', 'organize', 'reorder', 'delete pages', 'remove pages'],
  },
  {
    id: 'pdf-compress-rotate',
    number: 10,
    suiteId: 'pdf-tools',
    name: 'Compress, Rotate & Repair PDF',
    shortName: 'Compress & Rotate',
    description: 'Shrink PDF file sizes, rotate pages 90/180/270 degrees, edit document metadata, and rebuild structure.',
    keywords: ['pdf', 'compress', 'reduce size', 'rotate', 'orientation', 'repair', 'metadata', 'optimize'],
  },
  {
    id: 'pdf-converter',
    number: 11,
    suiteId: 'pdf-tools',
    name: 'PDF Converter (PDF to JPG/PNG/Text & Text/HTML to PDF)',
    shortName: 'PDF Converter',
    description: 'Export PDF pages to high-res JPG/PNG or extracted text/HTML, or convert formatted text/HTML into PDF.',
    keywords: ['pdf', 'convert', 'pdf to jpg', 'pdf to png', 'pdf to text', 'html to pdf', 'extract text', 'zip'],
  },
  {
    id: 'pdf-edit-sign',
    number: 12,
    suiteId: 'pdf-tools',
    name: 'Watermark, Page Numbers & Sign PDF',
    shortName: 'Watermark & Sign',
    description: 'Stamp custom diagonal watermarks, insert formatted page numbers, and draw handwritten PDF signatures.',
    keywords: ['pdf', 'watermark', 'page numbers', 'sign', 'signature', 'stamp', 'edit pdf'],
  },
  {
    id: 'pdf-security',
    number: 13,
    suiteId: 'pdf-tools',
    name: 'Protect & Unlock PDF',
    shortName: 'Protect & Unlock',
    description: 'Encrypt PDFs with user passwords and permissions, or unlock password-protected PDFs locally.',
    keywords: ['pdf', 'protect', 'encrypt', 'password', 'lock', 'unlock', 'decrypt', 'security'],
  },
  {
    id: 'media-transcriber',
    number: 14,
    suiteId: 'image-qr',
    name: 'Background Media Player, Live Transcriber & Voice Translator',
    shortName: 'Media Transcriber',
    description: 'Play any video or audio link in the background, transcribe & translate live with zero APIs, and speak using browser voices.',
    keywords: ['audio', 'video', 'player', 'link', 'youtube', 'vimeo', 'transcribe', 'translate', 'voice', 'speech', 'tts', 'background', 'subtitles', 'srt'],
  },
  {
    id: 'image-compressor',
    number: 15,
    suiteId: 'image-qr',
    name: 'Browser Image Compressor & Resizer',
    shortName: 'Image Compressor',
    description: 'Shrink photos under 200KB or resize exact pixel dimensions in-browser via HTML5 Canvas.',
    keywords: ['image', 'compress', 'resize', 'kb', 'mb', 'passport', 'photo', 'shrink', 'optimize', 'canvas'],
  },
  {
    id: 'image-converter-pdf',
    number: 16,
    suiteId: 'image-qr',
    name: 'Image Format Converter & PDF Merger',
    shortName: 'Converter & PDF',
    description: 'Convert PNG, JPG, and WEBP locally or merge multiple photos into one downloadable PDF.',
    keywords: ['convert', 'png', 'jpg', 'webp', 'pdf', 'merge', 'images to pdf', 'format'],
  },
  {
    id: 'qr-barcode',
    number: 17,
    suiteId: 'image-qr',
    name: 'Custom QR Code & Barcode Generator',
    shortName: 'QR & Barcode',
    description: 'Turn URLs, WhatsApp links, Wi-Fi logins, or SKUs into high-res downloadable QR or Code 128 PNGs.',
    keywords: ['qr', 'barcode', 'code128', 'whatsapp', 'wifi', 'png', 'svg', 'generator', 'scan'],
  },
  {
    id: 'word-counter',
    number: 18,
    suiteId: 'text-web',
    name: 'Word, Character & Reading-Time Counter + Case Converter',
    shortName: 'Word & Case',
    description: 'Count words, characters, sentences, and reading time with one-click case formatting.',
    keywords: ['word', 'character', 'counter', 'reading time', 'uppercase', 'lowercase', 'title case', 'text'],
  },
  {
    id: 'password-generator',
    number: 19,
    suiteId: 'text-web',
    name: 'Strong Password & PIN Generator',
    shortName: 'Password & PIN',
    description: 'Generate cryptographically random passwords, passphrases, and numeric PINs with entropy metrics.',
    keywords: ['password', 'pin', 'generator', 'security', 'entropy', 'random', 'passphrase'],
  },
  {
    id: 'date-calculator',
    number: 20,
    suiteId: 'text-web',
    name: 'Age, Date Duration & Working-Days Calculator',
    shortName: 'Date & Age',
    description: 'Compute exact age in years/months/days, deadline countdowns, and business days between dates.',
    keywords: ['age', 'date', 'duration', 'working days', 'business days', 'deadline', 'exam', 'calendar'],
  },
  {
    id: 'code-meta-tools',
    number: 21,
    suiteId: 'text-web',
    name: 'HTML/CSS/JS Minifier & Meta Tag Previewer',
    shortName: 'Minifier & Meta',
    description: 'Compress web code locally and preview Google SERP, WhatsApp, and OpenGraph link cards.',
    keywords: ['html', 'css', 'js', 'minify', 'minifier', 'meta', 'seo', 'og', 'google', 'whatsapp', 'preview'],
  },
];

export const DEFAULT_FAVORITES: ToolId[] = [
  'session-clock',
  'currency-converter',
  'media-transcriber',
];

export function getToolById(id: ToolId): ToolDefinition {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}
