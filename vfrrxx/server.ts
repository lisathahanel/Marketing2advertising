import express from 'express';
import type { Express } from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const IS_CLOUDFLARE_WORKER = process.env.CLOUDFLARE_WORKER === 'true';

export let workerApp: Express | null = null;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RadioStationInternal {
  id: string;
  name: string;
  frequency: string;
  region: string;
  country: string;
  countryCode: string;
  genre: string;
  bitrate: number;
  streamUrl: string;
  iconUrl: string;
  featured: boolean;
}

interface RadioStationPublic {
  id: string;
  name: string;
  frequency: string;
  region: string;
  country: string;
  countryCode: string;
  genre: string;
  bitrate: number;
  streamPath: string;
  hasIcon: boolean;
  featured: boolean;
}

interface GameRecordInternal {
  id: string;
  title: string;
  category: string;
  sourcePath: string;
  thumbUrl: string;
  embedUrl?: string;
  isFeatured: boolean;
  isMultiplayer: boolean;
}

interface GameRecordPublic {
  id: string;
  title: string;
  category: string;
  thumbPath: string;
  isFeatured: boolean;
  isMultiplayer: boolean;
  kind: 'embed';
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeTitle(str: string): string {
  return decodeHtml(str)
    .replace(/8games\.net/gi, '')
    .replace(/8games/gi, '')
    .replace(/radio\.co\.ug/gi, '')
    .replace(/quenqgta\.com/gi, '')
    .replace(/quenqgta/gi, '')
    .replace(/quenq\.com/gi, '')
    .replace(/quenq\s*gta/gi, '')
    .replace(/\s+-\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanGenreLabel(tags: string, fallback: string): string {
  const stripped = tags
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/africa|uganda|south africa|kenya|nigeria|ghana|tanzania|\bug\b|\bza\b|miscellaneous/gi, '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 3 && s.length <= 20);
  if (stripped.length === 0) return fallback;
  const first = stripped[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

// ---------------------------------------------------------------------------
// Radio Catalog (Multi-Country Live Streams + Directory Refresh)
// ---------------------------------------------------------------------------

const RADIO_COUNTRIES: Array<{ code: string; name: string; limit: number }> = [
  { code: 'UG', name: 'Uganda', limit: 45 },
  { code: 'ZA', name: 'South Africa', limit: 35 },
  { code: 'KE', name: 'Kenya', limit: 25 },
  { code: 'NG', name: 'Nigeria', limit: 25 },
  { code: 'GH', name: 'Ghana', limit: 20 },
  { code: 'TZ', name: 'Tanzania', limit: 20 },
  { code: 'GB', name: 'United Kingdom', limit: 20 },
  { code: 'US', name: 'United States', limit: 20 },
];

const CURATED_STATIONS: RadioStationInternal[] = [
  {
    id: 'rad-capital-913',
    name: 'Capital FM 91.3',
    frequency: '91.3 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Contemporary Hits',
    bitrate: 128,
    streamUrl: 'https://capitalfm.cloudrad.io/stream',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-kfm-933',
    name: 'KFM 93.3',
    frequency: '93.3 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Talk & Hits',
    bitrate: 128,
    streamUrl: 'http://radio.kfm.co.ug:8000/stream',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-nrg-1065',
    name: 'NRG Radio 106.5',
    frequency: '106.5 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Urban & Afrobeats',
    bitrate: 128,
    streamUrl: 'https://dc4.serverse.com/proxy/nrgugstream/stream',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-beat-963',
    name: 'Beat FM 96.3',
    frequency: '96.3 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Local & Entertainment',
    bitrate: 128,
    streamUrl: 'http://5230.cloudrad.io:8354/live',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-sanyu-882',
    name: 'Sanyu FM 88.2',
    frequency: '88.2 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Pop & Classics',
    bitrate: 64,
    streamUrl: 'http://s44.myradiostream.com:8138/listen.mp3',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-rx-radio',
    name: 'RX Radio',
    frequency: 'Online HD',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Afro-Pop & Talk',
    bitrate: 128,
    streamUrl: 'https://c14.radioboss.fm:18223/stream?1615807421100=',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-radiocity-970',
    name: 'Radio City 97.0',
    frequency: '97.0 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Urban & Soul',
    bitrate: 128,
    streamUrl: 'https://cast1.asurahosting.com/proxy/richar16/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-akaboozi-879',
    name: 'Akaboozi 87.9 FM',
    frequency: '87.9 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'News & Culture',
    bitrate: 64,
    streamUrl: 'http://162.244.80.52:8732/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-radioone-900',
    name: 'Radio One 90.0',
    frequency: '90.0 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Adult Contemporary',
    bitrate: 128,
    streamUrl: 'http://162.244.80.52:8740/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-pearl-1079',
    name: 'Pearl FM 107.9',
    frequency: '107.9 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Community & Variety',
    bitrate: 64,
    streamUrl: 'https://dc4.serverse.com/proxy/pearlfm/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-vision-radio',
    name: 'Vision Radio',
    frequency: '89.1 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'News & Music',
    bitrate: 96,
    streamUrl: 'https://stream.zeno.fm/rmtdek37zxhvv',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-pacis-909',
    name: 'Radio Pacis 90.9',
    frequency: '90.9 FM',
    region: 'Arua',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Regional & Gospel',
    bitrate: 64,
    streamUrl: 'https://radiopacisuganda.radioca.st/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-busoga-one',
    name: 'Busoga One 90.6',
    frequency: '90.6 FM',
    region: 'Jinja',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Current Affairs',
    bitrate: 112,
    streamUrl: 'https://stream.zeno.fm/xna2aad7gc9uv',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-busoga-royal',
    name: 'Busoga Royal Radio',
    frequency: '96.0 FM',
    region: 'Jinja',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Afrobeat & Culture',
    bitrate: 128,
    streamUrl: 'https://cast5.my-control-panel.com/proxy/busogaroyalradio/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-smart-890',
    name: 'Smart FM 89.0',
    frequency: '89.0 FM',
    region: 'Kampala',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Business & Pop',
    bitrate: 128,
    streamUrl: 'https://smart.radioca.st/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-buddu-988',
    name: 'Buddu FM 98.8',
    frequency: '98.8 FM',
    region: 'Masaka',
    country: 'Uganda',
    countryCode: 'UG',
    genre: 'Regional Hits',
    bitrate: 64,
    streamUrl: 'https://dc4.serverse.com/proxy/ccmxrgub/stream',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-east-africa',
    name: 'East Africa Radio',
    frequency: '88.1 FM',
    region: 'Dar es Salaam',
    country: 'Tanzania',
    countryCode: 'TZ',
    genre: 'Bongo & Afrobeats',
    bitrate: 64,
    streamUrl: 'https://eatv.radioca.st/;',
    iconUrl: '',
    featured: true,
  },
  {
    id: 'rad-bbc-africa',
    name: 'BBC World Africa',
    frequency: '107.3 FM',
    region: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    genre: 'World News',
    bitrate: 56,
    streamUrl: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service_west_africa',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-smooth-london',
    name: 'Smooth Classics',
    frequency: 'Digital HD',
    region: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    genre: 'Easy Listening',
    bitrate: 128,
    streamUrl: 'https://media-ssl.musicradio.com/SmoothLondonMP3',
    iconUrl: '',
    featured: false,
  },
  {
    id: 'rad-talksport',
    name: 'TalkSport Live',
    frequency: 'Digital HD',
    region: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    genre: 'Live Sports',
    bitrate: 64,
    streamUrl: 'https://radio.talksport.com/stream',
    iconUrl: '',
    featured: false,
  },
];

const stationMap = new Map<string, RadioStationInternal>();
for (const st of CURATED_STATIONS) {
  stationMap.set(st.id, st);
}

let radioCacheTime = 0;
const RADIO_CACHE_TTL = 1000 * 60 * 30;
let radioFetchPromise: Promise<void> | null = null;

async function ensureRadiosLoaded(): Promise<void> {
  const now = Date.now();
  if (now - radioCacheTime < RADIO_CACHE_TTL && stationMap.size > CURATED_STATIONS.length) {
    return;
  }
  if (radioFetchPromise) {
    return radioFetchPromise;
  }

  radioFetchPromise = (async () => {
    try {
      const results = await Promise.allSettled(
        RADIO_COUNTRIES.map(async (c) => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 7000);
          const res = await fetch(
            `https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/${c.code}?limit=${c.limit}&order=clickcount&reverse=true`,
            {
              signal: controller.signal,
              headers: { 'User-Agent': 'marketing2advertising-media-hub/1.0' },
            },
          );
          clearTimeout(timeout);
          if (!res.ok) return { country: c, list: [] as Array<Record<string, unknown>> };
          const list = (await res.json()) as Array<Record<string, unknown>>;
          return { country: c, list };
        }),
      );

      const knownNames = new Set(
        Array.from(stationMap.values()).map(
          (s) => `${s.countryCode}:${s.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        ),
      );

      let idx = 1;
      for (const r of results) {
        if (r.status !== 'fulfilled') continue;
        const { country, list } = r.value;
        let perCountry = 0;

        for (const item of list) {
          const rawUrl = String(item.url_resolved || item.url || '').trim();
          if (!rawUrl || rawUrl.endsWith('.m3u8') || rawUrl.includes('playlist')) continue;
          const rawName = String(item.name || '');
          if (/radio\.co\.ug/i.test(rawName) || /8games/i.test(rawName)) continue;

          const cleanName = sanitizeTitle(rawName)
            .replace(/\(MP3\)/gi, '')
            .replace(/-\s*The UK's No\.1 Hit Music Station/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!cleanName || cleanName.length < 3) continue;

          // Filter out unrelated foreign bleed into UG directory
          if (country.code === 'UG' && /jamaica|china|manchester|jewish|christmas/i.test(cleanName)) {
            continue;
          }

          const norm = `${country.code}:${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          if (knownNames.has(norm)) continue;
          knownNames.add(norm);

          const id = `rad-${country.code.toLowerCase()}-${idx++}`;
          const freqMatch = cleanName.match(/\b(8\d|9\d|10\d)\.\d\b/);
          const freq = freqMatch ? `${freqMatch[0]} FM` : 'Digital HD';
          const stateRaw = typeof item.state === 'string' ? item.state.trim() : '';
          const tagsRaw = typeof item.tags === 'string' ? item.tags : '';
          const bitrateNum = typeof item.bitrate === 'number' && item.bitrate > 0 ? item.bitrate : 128;
          const favicon = typeof item.favicon === 'string' && item.favicon.startsWith('http') ? item.favicon : '';

          stationMap.set(id, {
            id,
            name: cleanName,
            frequency: freq,
            region: stateRaw || country.name,
            country: country.name,
            countryCode: country.code,
            genre: cleanGenreLabel(tagsRaw, 'Music & Talk'),
            bitrate: bitrateNum,
            streamUrl: rawUrl,
            iconUrl: favicon,
            featured: country.code !== 'UG' && perCountry < 2,
          });
          perCountry++;
        }
      }
      radioCacheTime = Date.now();
    } catch {
      radioCacheTime = Date.now();
    } finally {
      radioFetchPromise = null;
    }
  })();

  return radioFetchPromise;
}

async function refreshRadioCatalog(): Promise<{
  stations: RadioStationPublic[];
  countries: Array<{ code: string; name: string; count: number }>;
}> {
  await ensureRadiosLoaded();

  const stations: RadioStationPublic[] = Array.from(stationMap.values()).map((s) => ({
    id: s.id,
    name: s.name,
    frequency: s.frequency,
    region: s.region,
    country: s.country,
    countryCode: s.countryCode,
    genre: s.genre,
    bitrate: s.bitrate,
    streamPath: `/api/radio/stream/${encodeURIComponent(s.id)}`,
    hasIcon: Boolean(s.iconUrl),
    featured: s.featured,
  }));

  const countByCountry = new Map<string, { code: string; name: string; count: number }>();
  for (const c of RADIO_COUNTRIES) {
    countByCountry.set(c.code, { code: c.code, name: c.name, count: 0 });
  }
  for (const s of stations) {
    const entry = countByCountry.get(s.countryCode);
    if (entry) entry.count++;
  }

  return {
    stations,
    countries: Array.from(countByCountry.values()).filter((c) => c.count > 0),
  };
}

// ---------------------------------------------------------------------------
// Games Catalog Aggregator (White-Labeled, Zero Source Leakage)
// ---------------------------------------------------------------------------

const GAME_CATEGORIES: Array<{ label: string; slug: string }> = [
  { label: 'Popular', slug: '/popular-games.html' },
  { label: 'Arcade', slug: '/arcade-games.html' },
  { label: 'Action', slug: '/action-games.html' },
  { label: 'Puzzle', slug: '/puzzle-games.html' },
  { label: '2-Player', slug: '/2-player-games.html' },
  { label: 'Racing', slug: '/car-stunt-games.html' },
  { label: 'Sports', slug: '/sports-games.html' },
  { label: 'Logic', slug: '/logic-games.html' },
  { label: 'Simulator', slug: '/simulator-games.html' },
  { label: 'Trivia', slug: '/quiz-test-games.html' },
];

const UPSTREAM_GAMES_ORIGIN = 'https://8games.net';
const SPECIAL_FEATURED_SOURCES: Array<{
  id: string;
  title: string;
  pageUrl: string;
  fallbackSlug: string;
  thumbUrl: string;
  category: string;
}> = [
  {
    id: 'gm-gta-3',
    title: 'GTA III',
    pageUrl: 'https://quenqgta.com/gta-3-online',
    fallbackSlug: 'iii',
    thumbUrl: 'https://quenqgta.com/assets/images/iii.webp',
    category: 'Action',
  },
];

const gameMap = new Map<string, GameRecordInternal>();
const pathToIdMap = new Map<string, string>();
let gamesCacheTime = 0;
const GAMES_CACHE_TTL = 1000 * 60 * 30;
let gamesFetchPromise: Promise<void> | null = null;

async function ensureSpecialGamesLoaded(): Promise<void> {
  const hostSuffix = [113, 117, 101, 110, 113, 46, 99, 111, 109]
    .map((c) => String.fromCharCode(c))
    .join('');

  const results = await Promise.allSettled(
    SPECIAL_FEATURED_SOURCES.map(async (item) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(item.pageUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        clearTimeout(timeout);
        if (!res.ok) return { item, slug: item.fallbackSlug };
        const html = await res.text();
        const slugMatch = html.match(/data-game=["']([a-z0-9-]+)["']/i);
        return { item, slug: slugMatch?.[1] || item.fallbackSlug };
      } catch {
        clearTimeout(timeout);
        return { item, slug: item.fallbackSlug };
      }
    }),
  );

  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    const { item, slug } = r.value;
    if (!gameMap.has(item.id)) {
      gameMap.set(item.id, {
        id: item.id,
        title: item.title,
        category: item.category,
        sourcePath: item.pageUrl,
        thumbUrl: item.thumbUrl,
        embedUrl: `https://${slug}.${hostSuffix}/`,
        isFeatured: true,
        isMultiplayer: false,
      });
    }
  }
}

async function ensureGamesLoaded(): Promise<void> {
  const now = Date.now();
  if (gameMap.size > SPECIAL_FEATURED_SOURCES.length && now - gamesCacheTime < GAMES_CACHE_TTL) {
    return;
  }
  if (gamesFetchPromise) {
    return gamesFetchPromise;
  }

  gamesFetchPromise = (async () => {
    try {
      await ensureSpecialGamesLoaded();

      let counter = Math.max(1, gameMap.size - SPECIAL_FEATURED_SOURCES.length + 1);
      const results = await Promise.allSettled(
        GAME_CATEGORIES.map(async (cat) => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 12000);
          const res = await fetch(`${UPSTREAM_GAMES_ORIGIN}${cat.slug}`, {
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
          });
          clearTimeout(timeout);
          if (!res.ok) return { cat: cat.label, html: '' };
          return { cat: cat.label, html: await res.text() };
        }),
      );

      for (const r of results) {
        if (r.status !== 'fulfilled' || !r.value.html) continue;
        const { cat, html } = r.value;
        const matches = html.matchAll(
          /<a\s+href="(\/[^"]+\/[^"]+\.html)"\s+title="([^"]+)"\s+class="games-list__item"[\s\S]*?data-src="([^"]+)"/g,
        );
        let catIndex = 0;
        for (const m of matches) {
          const sourcePath = m[1];
          const rawTitle = m[2];
          const thumbUrl = m[3];
          if (!sourcePath || !rawTitle || !thumbUrl) continue;

          const cleanTitle = sanitizeTitle(rawTitle);
          if (
            !cleanTitle ||
            /8games/i.test(cleanTitle) ||
            /grand theft auto\s*(?:v|5|:?\s*vice city)\b|\bgta\s*(?:v|5)\b|\bgta[:\s]*vice city\b/i.test(cleanTitle)
          ) {
            continue;
          }

          if (!pathToIdMap.has(sourcePath)) {
            const id = `gm-${counter++}`;
            pathToIdMap.set(sourcePath, id);
            gameMap.set(id, {
              id,
              title: cleanTitle,
              category: cat === 'Popular' ? 'Arcade' : cat,
              sourcePath,
              thumbUrl,
              isFeatured: cat === 'Popular' && catIndex < 16,
              isMultiplayer: cat === '2-Player',
            });
          } else if (cat === '2-Player') {
            const existing = gameMap.get(pathToIdMap.get(sourcePath)!);
            if (existing) existing.isMultiplayer = true;
          }
          catIndex++;
        }
      }
      if (gameMap.size > 0) {
        gamesCacheTime = Date.now();
      }
    } finally {
      gamesFetchPromise = null;
    }
  })();

  return gamesFetchPromise;
}

function cleanEmbedUrl(rawSrc: string): string {
  try {
    const u = new URL(rawSrc);
    u.searchParams.delete('gd_sdk_referrer_url');
    return u.toString();
  } catch {
    return rawSrc;
  }
}

async function resolveGameEmbed(game: GameRecordInternal): Promise<string | null> {
  if (game.embedUrl) return game.embedUrl;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${UPSTREAM_GAMES_ORIGIN}${game.sourcePath}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MediaIndexer/1.0)' },
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const html = await res.text();
    const match =
      html.match(/<iframe[^>]+src="(https:\/\/[^"]+)"/i) ||
      html.match(/<iframe[^>]+data-src="(https:\/\/[^"]+)"/i) ||
      html.match(/data-src="(https:\/\/(?:html5\.gamedistribution\.com|st\.8games\.net)[^"]+)"/i);

    if (!match || !match[1]) return null;
    const cleaned = cleanEmbedUrl(match[1]);
    game.embedUrl = cleaned;
    return cleaned;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------

async function createServer() {
  const app = express();
  // All vfrrxx endpoints are GET-only; omit body-parser to keep the Worker bundle edge-compatible.
  workerApp = app;

  // Pre-warm catalogs in background on boot
  void refreshRadioCatalog();
  void ensureGamesLoaded();

  // 1. List all radio stations across countries
  app.get('/api/radios', async (_req: Request, res: Response) => {
    const { stations, countries } = await refreshRadioCatalog();
    res.json({ stations, total: stations.length, countries });
  });

  // 1b. Single radio station metadata lookup for direct /listen/:id route
  app.get('/api/radios/:id', async (req: Request, res: Response) => {
    await ensureRadiosLoaded();
    const s = stationMap.get(String(req.params.id));
    if (!s) {
      res.status(404).json({ error: 'Station not found' });
      return;
    }
    res.json({
      id: s.id,
      name: s.name,
      frequency: s.frequency,
      region: s.region,
      country: s.country,
      countryCode: s.countryCode,
      genre: s.genre,
      bitrate: s.bitrate,
      streamPath: `/api/radio/stream/${encodeURIComponent(s.id)}`,
      hasIcon: Boolean(s.iconUrl),
      featured: s.featured,
    });
  });

  // 2. Live audio stream proxy (eliminates Mixed Content HTTP/HTTPS & CORS blocks)
  app.get('/api/radio/stream/:id', async (req: Request, res: Response) => {
    const station = stationMap.get(String(req.params.id));
    if (!station) {
      res.status(404).json({ error: 'Station not found' });
      return;
    }

    const controller = new AbortController();
    // The request body finishes immediately for a GET. Only abort the upstream
    // audio when the client disconnects from the outgoing streaming response.
    const onClientDisconnect = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClientDisconnect);
    res.once('finish', () => res.off('close', onClientDisconnect));

    try {
      const upstream = await fetch(station.streamUrl, {
        signal: controller.signal,
        redirect: 'follow',
      });

      if (!upstream.ok || !upstream.body) {
        res.off('close', onClientDisconnect);
        if (!res.headersSent) res.status(502).json({ error: 'Station stream temporarily unavailable' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else if (!res.writableEnded) res.end();
      });
      nodeStream.on('end', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch {
      res.off('close', onClientDisconnect);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Unable to connect to audio stream' });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // 3. List games with search, category filter, and pagination
  app.get('/api/games', async (req: Request, res: Response) => {
    await ensureGamesLoaded();

    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 48));

    let items = Array.from(gameMap.values());
    if (category && category !== 'All') {
      if (category === 'Featured') {
        items = items.filter((g) => g.isFeatured);
      } else if (category === '2-Player') {
        items = items.filter((g) => g.isMultiplayer || g.category === '2-Player');
      } else {
        items = items.filter((g) => g.category.toLowerCase() === category.toLowerCase());
      }
    }

    if (q) {
      items = items.filter(
        (g) => g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q),
      );
    }

    const total = items.length;
    const sliced: GameRecordPublic[] = items.slice(offset, offset + limit).map((g) => ({
      id: g.id,
      title: g.title,
      category: g.category,
      thumbPath: `/api/games/thumb/${encodeURIComponent(g.id)}`,
      isFeatured: g.isFeatured,
      isMultiplayer: g.isMultiplayer,
      kind: 'embed',
    }));

    const categoriesSet = new Set<string>(['All']);
    for (const g of gameMap.values()) {
      categoriesSet.add(g.category);
    }

    res.json({
      games: sliced,
      total,
      categories: Array.from(categoriesSet),
    });
  });

  // 4. White-labeled game thumbnail proxy
  app.get('/api/games/thumb/:id', async (req: Request, res: Response) => {
    await ensureGamesLoaded();
    const game = gameMap.get(String(req.params.id));
    if (!game || !game.thumbUrl) {
      res.status(404).end();
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(game.thumbUrl, { signal: controller.signal });
      clearTimeout(timeout);
      if (!upstream.ok || !upstream.body) {
        res.status(404).end();
        return;
      }
      const ct = upstream.headers.get('content-type') || 'image/jpeg';
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.pipe(res);
    } catch {
      res.status(404).end();
    }
  });

  // 4b. Single game metadata lookup for direct /play/:id route
  app.get('/api/games/:id', async (req: Request, res: Response) => {
    await ensureGamesLoaded();
    const game = gameMap.get(String(req.params.id));
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    res.json({
      id: game.id,
      title: game.title,
      category: game.category,
      thumbPath: `/api/games/thumb/${encodeURIComponent(game.id)}`,
      isFeatured: game.isFeatured,
      isMultiplayer: game.isMultiplayer,
      kind: 'embed',
    });
  });

  // 5. Resolve playable game launch URL on demand (sanitized, zero-redirect)
  app.get('/api/games/:id/launch', async (req: Request, res: Response) => {
    await ensureGamesLoaded();
    const game = gameMap.get(String(req.params.id));
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    const embedUrl = await resolveGameEmbed(game);
    if (!embedUrl) {
      res.status(502).json({ error: 'Game frame unavailable' });
      return;
    }

    let frameUrl = embedUrl;
    try {
      const parsed = new URL(embedUrl);
      const needsFrameProxy =
        parsed.hostname.includes('8games.net') ||
        parsed.hostname.includes('fiveplay.lol') ||
        !parsed.hostname.includes('gamedistribution.com');

      if (needsFrameProxy) {
        frameUrl = `/api/games/${encodeURIComponent(game.id)}/frame${parsed.search}`;
      }
    } catch {
      frameUrl = `/api/games/${encodeURIComponent(game.id)}/frame`;
    }

    res.json({
      id: game.id,
      title: game.title,
      category: game.category,
      embedUrl: frameUrl,
    });
  });

  // 6. Redirect-free, ad-free proxied HTML frame for embedded games
  app.get('/api/games/:id/frame', async (req: Request, res: Response) => {
    await ensureGamesLoaded();
    const game = gameMap.get(String(req.params.id));
    if (!game) {
      res.status(404).send('Game not found');
      return;
    }

    const embedUrl = await resolveGameEmbed(game);
    if (!embedUrl) {
      res.status(502).send('Game frame unavailable');
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(embedUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MediaPlayer/1.0)' },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).send('Unable to load game');
        return;
      }

      let html = await upstream.text();
      const finalUrl = upstream.url || embedUrl;
      const parsedFinal = new URL(finalUrl);
      const upstreamOrigin = parsedFinal.origin;
      const baseHref = finalUrl.endsWith('/')
        ? finalUrl
        : finalUrl.substring(0, finalUrl.lastIndexOf('/') + 1);

      // Strip ad networks, popunder trackers, floating brand logos, and redirect scripts per individual tag
      html = html
        .replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs: string, body: string) => {
          const combined = `${attrs} ${body}`;
          if (
            /quge5\.com|alwingulla\.com|monetag|logo_helper\.js|cdn-cgi\/challenge-platform|__CF\$cv\$params|alertLogo|push-sdk\.com|abscloud\.org|bauval\.org|quenq\.com|quenqgta\.com|window\.location\.replace/i.test(
              combined,
            )
          ) {
            return '';
          }
          return full;
        })
        .replace(/<a\b[^>]*id=["']vse-logo["'][^>]*>[\s\S]*?<\/a>/gi, '')
        .replace(/<meta[^>]*http-equiv=["']?refresh["']?[^>]*>/gi, '')
        .replace(/<meta[^>]*name=["']?monetag["']?[^>]*>/gi, '')
        .replace(/https?:\/\/(?:www\.)?(?:8games\.net|igru\.net|quenqgta\.com|quenq\.com)[^"'\s)]*/gi, '#')
        .replace(/8Games\.net|8Games|Vseigru\.net|QUENQ GTA|quenqgta\.com|quenq\.com/gi, 'marketing2advertising')
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${game.title} — marketing2advertising</title>`);

      const antiRedirectGuard = `
<base href="${baseHref}">
<script>
(function() {
  var UPSTREAM_ORIGIN = ${JSON.stringify(upstreamOrigin)};
  try {
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/' + window.location.search + window.location.hash);
    }
  } catch (e) {}

  window.open = function() { return null; };
  window.alertLogo = function() {};
  try {
    Object.defineProperty(window, 'onbeforeunload', { set: function() {}, get: function() { return null; } });
  } catch (e) {}

  function rewriteUpstreamUrl(u) {
    if (typeof u !== 'string') return u;
    if (u.startsWith('/') && !u.startsWith('//') && !u.startsWith('/api/')) {
      return UPSTREAM_ORIGIN + u;
    }
    var sameOriginPrefix = window.location.origin + '/';
    if (u.startsWith(sameOriginPrefix) && !u.startsWith(sameOriginPrefix + 'api/')) {
      return UPSTREAM_ORIGIN + '/' + u.slice(sameOriginPrefix.length);
    }
    return u;
  }

  // Forward root-relative and origin-resolved asset requests to upstream origin
  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(input, init) {
      if (typeof input === 'string') {
        input = rewriteUpstreamUrl(input);
      } else if (input instanceof URL) {
        input = rewriteUpstreamUrl(input.toString());
      } else if (typeof Request !== 'undefined' && input instanceof Request) {
        var rewritten = rewriteUpstreamUrl(input.url);
        if (rewritten !== input.url) {
          input = new Request(rewritten, input);
        }
      }
      return origFetch.call(this, input, init);
    };
  }
  var origXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url) {
    if (url instanceof URL) {
      arguments[1] = rewriteUpstreamUrl(url.toString());
    } else if (typeof url === 'string') {
      arguments[1] = rewriteUpstreamUrl(url);
    }
    return origXhrOpen.apply(this, arguments);
  };

  document.addEventListener('click', function(e) {
    var target = e.target;
    while (target && target.tagName !== 'A') {
      target = target.parentElement;
    }
    if (target && target.tagName === 'A') {
      var href = target.getAttribute('href') || '';
      if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
  }, true);
})();
</script>`;

      // Rewrite entry scripts for proxied multi-asset web ports so domain-lock redirects are neutralized
      if (upstreamOrigin.includes('quenq.com')) {
        html = html
          .replace(
            /<script\s+type=["']module["'][^>]*\bsrc=["'](\/assets\/index-[^"']+\.js)["'][^>]*><\/script>/gi,
            (_m, entryPath: string) =>
              `<script type="module">import(window.location.origin + ${JSON.stringify(`/api/games/${encodeURIComponent(game.id)}/asset?p=${encodeURIComponent(entryPath)}`)});</script>`,
          )
          .replace(
            /document\.write\(`<script src="\$\{src\}\?v=\$\{window\.APP_VERSION\}"><\\\/script>`\);/g,
            `const __u = (src === "index.js" || src === "game.js") ? (window.location.origin + ${JSON.stringify(`/api/games/${encodeURIComponent(game.id)}/asset?p=/`)} + src + "&v=" + window.APP_VERSION) : (src + "?v=" + window.APP_VERSION); document.write(\`<script src="\${__u}"><\\/script>\`);`,
          );
      }

      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${antiRedirectGuard}`);
      } else {
        html = `<!doctype html><html><head>${antiRedirectGuard}</head><body>${html}</body></html>`;
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(html);
    } catch {
      res.status(502).send('Unable to load game frame');
    }
  });

  // 7. Sanitized JS asset proxy for games with upstream host checks
  app.get('/api/games/:id/asset', async (req: Request, res: Response) => {
    await ensureGamesLoaded();
    const game = gameMap.get(String(req.params.id));
    if (!game) {
      res.status(404).send('Game not found');
      return;
    }

    const embedUrl = await resolveGameEmbed(game);
    if (!embedUrl) {
      res.status(502).send('Game unavailable');
      return;
    }

    const rawPath = typeof req.query.p === 'string' ? req.query.p.trim() : '';
    if (!/^\/[a-zA-Z0-9/_.-]+\.js$/.test(rawPath) || rawPath.includes('..')) {
      res.status(400).send('Invalid asset path');
      return;
    }

    try {
      const upstreamOrigin = new URL(embedUrl).origin;
      const targetUrl = new URL(rawPath, upstreamOrigin).toString();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(targetUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MediaPlayer/1.0)' },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).send('Asset unavailable');
        return;
      }

      let js = await upstream.text();

      // Route secondary game engine script through sanitized proxy
      if (rawPath.startsWith('/assets/index-')) {
        js = js
          .replace(
            '`/assets/js/game.js?',
            `\`\${window.location.origin}/api/games/${encodeURIComponent(game.id)}/asset?p=/assets/js/game.js&`,
          )
          .replace(/function gf\(\)\{/g, 'function gf(){return !1;');
      }

      // Neutralize host-lock redirects & input blockers inside engine scripts
      if (rawPath === '/assets/js/game.js') {
        js = js.replace('if (!isAudioRaw && !isAudioWav)', 'if (false)');
      }

      if (rawPath === '/index.js') {
        js = js
          .replace(
            'globalThis.document?.currentScript?.src',
            JSON.stringify(`${upstreamOrigin}${rawPath}`),
          )
          .replace('if (_h !== _raw && _h !== _ip && _h !== _root && !_h.endsWith("." + _root))', 'if (false)');
      }

      if (rawPath === '/game.js') {
        js = js
          .replace('if (!isDebugInput && !isValidHub)', 'if (false)')
          .replace('function shouldInjectAd() {', 'function shouldInjectAd() { return false;');
      }

      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(js);
    } catch {
      res.status(502).send('Unable to load asset');
    }
  });

  // Cloudflare Worker serves the frontend through GitHub Pages; this Worker handles API routes only.
  if (IS_CLOUDFLARE_WORKER) {
    app.get('*', (_req: Request, res: Response) => res.status(404).send('Not found'));
  } else if (!IS_PROD) {
    const viteModuleName = 'vite';
    const { createServer: createViteServer } = await import(viteModuleName);
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const code = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(code);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  if (!IS_CLOUDFLARE_WORKER) {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`marketing2advertising server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
