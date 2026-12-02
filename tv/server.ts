import express from 'express';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import type {
  BootstrapData,
  CategoryItem,
  ChannelDetail,
  ChannelListResponse,
  ChannelStream,
  ChannelSummary,
  CountryRegion,
  LanguageItem,
  OnNowEntry,
  PopularChannelItem,
  ScheduledProgram,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPSTREAM_HOST = ['t', 'v', 'i', 'v', 'u', '.', 'c', 'o', 'm'].join('');
const UPSTREAM_ORIGIN = `https://${UPSTREAM_HOST}`;
const BRAND_NAME = 'm2a';

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: `${UPSTREAM_ORIGIN}/live-tv`,
  Origin: UPSTREAM_ORIGIN,
};

function sanitizeBrandText(text: string): string {
  if (!text) return '';
  return text.replace(new RegExp(UPSTREAM_HOST.replace('.', '\\.'), 'gi'), BRAND_NAME).replace(/tvivu/gi, BRAND_NAME);
}

function decodeStreamUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  let decoded = raw;
  if (raw.startsWith('~')) {
    try {
      const b64 = raw.slice(1).replace(/-/g, '+').replace(/_/g, '/');
      decoded = Buffer.from(b64, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  try {
    const parsed = new URL(decoded);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeRscChunks(html: string): string {
  const pushes = [...html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)].map((m) => m[1]);
  return pushes
    .join('')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function extractChannelsFromRsc(rsc: string): ChannelSummary[] {
  const results: ChannelSummary[] = [];
  const seen = new Set<string>();
  const re = /"slug":"([a-z0-9-]+)","name":"((?:[^"\\]|\\.)*)","glyph":"([a-z0-9-]+)","countryCode":"([A-Z0-9]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(rsc)) !== null) {
    const slug = match[1];
    if (seen.has(slug)) continue;
    seen.add(slug);
    const name = sanitizeBrandText(match[2].replace(/\\u0026/g, '&').trim());
    results.push({
      slug,
      name: name || prettifySlug(slug),
      glyph: match[3] || 'tv',
      countryCode: match[4] || '',
    });
  }
  return results;
}

function extractOnNowFromRsc(rsc: string): OnNowEntry[] {
  const entries: OnNowEntry[] = [];
  const seen = new Set<string>();
  const re =
    /"slug":"([a-z0-9-]+)","name":"((?:[^"\\]|\\.)*)","glyph":"([a-z0-9-]+)","countryCode":"([A-Z0-9]*)","title":"((?:[^"\\]|\\.)*)"(?:,"startsAt":"([^"]+)")?,"endsAt":"([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(rsc)) !== null) {
    const slug = match[1];
    if (seen.has(slug)) continue;
    seen.add(slug);
    const endsAt = match[7];
    const endMs = new Date(endsAt).getTime();
    const startsAt =
      match[6] ||
      (Number.isFinite(endMs)
        ? new Date(endMs - 90 * 60 * 1000).toISOString()
        : new Date(Date.now() - 45 * 60 * 1000).toISOString());
    entries.push({
      slug,
      name: sanitizeBrandText(match[2].replace(/\\u0026/g, '&').trim()),
      glyph: match[3] || 'film',
      countryCode: match[4] || '',
      title: sanitizeBrandText(match[5].replace(/\\u0026/g, '&').trim()),
      startsAt,
      endsAt,
    });
  }
  return entries;
}

interface ParsedChannelGuide {
  title: string;
  startsAt: string;
  endsAt: string;
  upcoming: ScheduledProgram[];
}

function cleanRscString(raw: string): string {
  return sanitizeBrandText(
    raw
      .replace(/\\u0026/g, '&')
      .replace(/\\u003c/g, '<')
      .replace(/\\u003e/g, '>')
      .replace(/\\'/g, "'")
      .trim()
  );
}

function parseChannelGuideFromRsc(rsc: string): ParsedChannelGuide | null {
  const idx = rsc.indexOf('"guide":[');
  if (idx === -1) return null;
  const chunk = rsc.slice(idx, idx + 12000);
  const nowIdx = chunk.indexOf('"Now"');
  if (nowIdx === -1) return null;

  const upNextIdx = chunk.indexOf('"Up next"', nowIdx);
  const nowSlice = chunk.slice(nowIdx, upNextIdx !== -1 ? upNextIdx : nowIdx + 1400);
  const titleMatch = nowSlice.match(/"data-notranslate":true,"children":"((?:[^"\\]|\\.)*)"/);
  const isos = [...nowSlice.matchAll(/"iso":"([^"]+)"/g)].map((m) => m[1]);
  if (!titleMatch || isos.length < 2) return null;

  const title = cleanRscString(titleMatch[1]);
  if (!title) return null;

  const upcoming: ScheduledProgram[] = [];
  if (upNextIdx !== -1) {
    const upSlice = chunk.slice(upNextIdx, upNextIdx + 5000);
    const itemRe =
      /"iso":"([^"]+)"[\s\S]{0,450}?"data-notranslate":true,"children":"((?:[^"\\]|\\.)*)"/g;
    let m: RegExpExecArray | null;
    while ((m = itemRe.exec(upSlice)) !== null) {
      const upTitle = cleanRscString(m[2]);
      if (!upTitle) continue;
      upcoming.push({ startsAt: m[1], title: upTitle });
      if (upcoming.length >= 5) break;
    }
    for (let i = 0; i < upcoming.length - 1; i++) {
      upcoming[i].endsAt = upcoming[i + 1].startsAt;
    }
  }

  return {
    title,
    startsAt: isos[0],
    endsAt: isos[1],
    upcoming,
  };
}

async function enrichOnNowSchedules(
  baseOnNow: OnNowEntry[],
  candidateChannels: ChannelSummary[]
): Promise<OnNowEntry[]> {
  const map = new Map<string, OnNowEntry>(baseOnNow.map((entry) => [entry.slug, { ...entry }]));
  const orderedCandidates: ChannelSummary[] = [...baseOnNow];
  const seen = new Set(baseOnNow.map((e) => e.slug));

  for (const ch of candidateChannels) {
    if (seen.has(ch.slug) || ch.slug.startsWith('ug-')) continue;
    seen.add(ch.slug);
    orderedCandidates.push(ch);
  }

  const batchSize = 20;
  for (let i = 0; i < orderedCandidates.length; i += batchSize) {
    const batch = orderedCandidates.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (ch) => {
        try {
          const html = await fetchUpstreamText(`/watch/${encodeURIComponent(ch.slug)}`, 4500);
          const rsc = decodeRscChunks(html);
          const parsed = parseChannelGuideFromRsc(rsc);
          return parsed ? { ch, parsed } : null;
        } catch {
          return null;
        }
      })
    );

    for (const item of results) {
      if (!item) continue;
      const { ch, parsed } = item;
      const existing = map.get(ch.slug);
      map.set(ch.slug, {
        slug: ch.slug,
        name: existing?.name || ch.name,
        glyph: existing?.glyph || ch.glyph,
        countryCode: existing?.countryCode || ch.countryCode,
        countryName: existing?.countryName || ch.countryName,
        title: parsed.title,
        startsAt: parsed.startsAt,
        endsAt: parsed.endsAt,
        upcoming: parsed.upcoming,
      });
    }
  }

  return Array.from(map.values());
}

function extractMaxPage(htmlOrRsc: string): number {
  let maxPage = 1;
  const re = /\?page=(\d+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(htmlOrRsc)) !== null) {
    const p = Number.parseInt(match[1], 10);
    if (Number.isFinite(p) && p > maxPage && p < 10000) {
      maxPage = p;
    }
  }
  return maxPage;
}

function prettifySlug(slug: string): string {
  const ACRONYMS = new Set(['tv', 'hd', 'sd', 'uhd', '4k', 'bbc', 'cnn', 'nbc', 'cbs', 'abc', 'fox', 'espn', 'nhk', 'dw', 'rt', 'tr', 'uk', 'us', 'usa', 'it', 'de', 'fr', 'es', 'gr', 'br', 'au', 'ca', 'jp', 'kr', 'in', 'ru', 'ua', 'pl', 'nl', 'se', 'no', 'dk', 'fi', 'pt', 'mx', 'ar', 'co', 'cl', 'pe', 'za', 'ae', 'sa', 'eg', 'tr', 'id', 'my', 'th', 'vn', 'ph', 'pk', 'bd', 'lk', 'np', 'mtv', 'hbo', 'tnt', 'tbs', 'amc', 'fx', 'cbc', 'ctv', 'rai', 'zdf', 'ard', 'orf', 'srf', 'rtve', 'tf1', 'm6', 'nrk', 'svt', 'dr', 'yle', 'tvp', 'ert', 'iptv', 'live']);
  const parts = slug.split('-').filter(Boolean);
  return parts
    .map((part, idx) => {
      const lower = part.toLowerCase();
      if (idx === parts.length - 1 && (lower === 'live' || /^[a-z]{2}$/.test(lower)) && parts.length > 1) {
        if (lower === 'live') return '';
        return `(${lower.toUpperCase()})`;
      }
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .filter(Boolean)
    .join(' ');
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const pageCache = new Map<string, CacheEntry<unknown>>();
const streamCache = new Map<string, CacheEntry<ChannelDetail>>();

function getCached<T>(key: string): T | null {
  const entry = pageCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    pageCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  pageCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// Custom Uganda lineup additions (deduplicated against existing upstream Uganda channels)
interface CustomChannelDef {
  slug: string;
  name: string;
  url: string;
  glyph: string;
  categorySlug: string;
  countryCode: string;
  countryName: string;
}

const UGANDA_CUSTOM_CHANNELS: CustomChannelDef[] = [
  {
    slug: 'ug-citizentv',
    name: 'Citizen TV',
    url: 'https://live-onesignal.royalmedia.co.ke/live/jgB35emfPsiW5aFjKJjbjg.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-salttv',
    name: 'Salt TV',
    url: 'https://live.salttelevision.com/hls/3/stream.m3u8',
    glyph: 'series',
    categorySlug: 'entertainment',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'spark-tv',
    name: 'Spark TV',
    url: 'https://ams-2629.antmedia.cloud/LiveApp/streams/spark2026.m3u8',
    glyph: 'series',
    categorySlug: 'entertainment',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-bukedde1',
    name: 'Bukedde 1 TV',
    url: 'https://stream.hydeinnovations.com/bukedde1flussonic/tracks-v1a1/index.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-ntv',
    name: 'NTV Uganda',
    url: 'https://ams-2629.antmedia.cloud/LiveApp/streams/abul2026.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-galaxytv',
    name: 'Galaxy TV',
    url: 'https://livestream.galaxytv.ug/jikonkone/playlist.m3u8',
    glyph: 'series',
    categorySlug: 'entertainment',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-bukedde2',
    name: 'Bukedde 2 TV',
    url: 'https://stream.hydeinnovations.com/bukedde2flussonic/tracks-v1a1/mono.m3u8',
    glyph: 'series',
    categorySlug: 'entertainment',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-sabcnews',
    name: 'SABC News',
    url: 'https://sabconetanw.cdn.mangomolo.com/news/smil:news.stream.smil/master.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-capetowntv',
    name: 'Cape Town TV',
    url: 'https://cdn.freevisiontv.co.za/sttv/smil:ctv.stream.smil/playlist.m3u8',
    glyph: 'tv',
    categorySlug: 'public',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-tshwanetv',
    name: 'Tshwane TV',
    url: 'https://cdn.freevisiontv.co.za/sttv/smil:tshwane.stream.smil/playlist.m3u8',
    glyph: 'tv',
    categorySlug: 'public',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-sowetotv',
    name: 'Soweto TV',
    url: 'https://cdn.freevisiontv.co.za/sttv/smil:soweto.stream.smil/playlist.m3u8',
    glyph: 'tv',
    categorySlug: 'public',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-nrgradio',
    name: 'NRG Radio UG',
    url: 'https://live2.tensila.com/nrg-radio-v-1.nrgug/hls/live/mystream.m3u8',
    glyph: 'music',
    categorySlug: 'entertainment',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-babatv',
    name: 'Baba TV',
    url: 'https://babatv.co.ug/live/ch04/index.m3u8',
    glyph: 'series',
    categorySlug: 'entertainment',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-sudantv',
    name: 'Sudan TV',
    url: 'https://cdn-globecast.akamaized.net/live/eds/sudan_tv/hls_roku/index.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-france24',
    name: 'France 24',
    url: 'https://a-cdn.klowdtv.com/live2/france24_720p/playlist.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-fifaplus',
    name: 'FIFA+',
    url: 'https://a62dad94.wurl.com/master/f36d25e7e52f1ba8d7e56eb859c636563214f541/UmFrdXRlblRWLWV1X0ZJRkFQbHVzRW5nbGlzaF9ITFM/playlist.m3u8',
    glyph: 'sports',
    categorySlug: 'sports',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-dw',
    name: 'DW',
    url: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/stream04/streamPlaylist.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-ewtn',
    name: 'EWTN',
    url: 'https://cdn3.wowza.com/1/YW5wSWZiRGd2eFlU/bGV0aVBq/hls/live/playlist.m3u8',
    glyph: 'faith',
    categorySlug: 'religious',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
  {
    slug: 'ug-ebstv',
    name: 'EBS TV Ethiopia',
    url: 'https://rpn.bozztv.com/ebstv/ebstv/index.m3u8',
    glyph: 'news',
    categorySlug: 'news',
    countryCode: 'UG',
    countryName: 'Uganda',
  },
];

const CUSTOM_CHANNEL_MAP = new Map(UGANDA_CUSTOM_CHANNELS.map((c) => [c.slug, c]));

const POPULAR_NOW_LINEUP: PopularChannelItem[] = [
  // Sports (10)
  { slug: 'premier-sports', name: 'Premier Sports', glyph: 'sports', countryCode: 'GB', bouquet: 'Sports', tagline: 'Live English Premier League & top UK football' },
  { slug: 'eurosport-1-uk', name: 'Eurosport 1', glyph: 'sports', countryCode: 'GB', bouquet: 'Sports', tagline: 'Major European leagues, cups & international sport' },
  { slug: 'eurosport-2-uk', name: 'Eurosport 2', glyph: 'sports', countryCode: 'GB', bouquet: 'Sports', tagline: 'European football clashes & multi-sport coverage' },
  { slug: 'ug-fifaplus', name: 'FIFA+', glyph: 'sports', countryCode: 'UG', bouquet: 'Sports', tagline: 'World football matches, qualifiers & tournament classics' },
  { slug: 'gfn-football-gb', name: 'GFN Football', glyph: 'sports', countryCode: 'GB', bouquet: 'Sports', tagline: '24/7 football news, match analysis & club highlights' },
  { slug: 'eurosport-1-france', name: 'Eurosport Grandstand', glyph: 'sports', countryCode: 'FR', bouquet: 'Sports', tagline: 'Flagship channel airing major live global events' },
  { slug: 'fox-sports-news', name: 'Fox Sports News', glyph: 'sports', countryCode: 'AU', bouquet: 'Sports', tagline: '24-hour sports news, highlights & breaking updates' },
  { slug: 'ufc-us-live', name: 'UFC Action', glyph: 'sports', countryCode: 'US', bouquet: 'Sports', tagline: 'MMA, combat sports, boxing & high-octane fight nights' },
  { slug: 'nba-fast-channel', name: 'NBA FAST', glyph: 'sports', countryCode: 'US', bouquet: 'Sports', tagline: 'Pro basketball highlights, classic games & studio coverage' },
  { slug: 'wwe-superstar-central-us', name: 'WWE Channel', glyph: 'sports', countryCode: 'US', bouquet: 'Sports', tagline: '24/7 pro wrestling, Raw, SmackDown & live events' },

  // Movies (5)
  { slug: 'moviesphere-live', name: 'MovieSphere', glyph: 'movies', countryCode: 'US', bouquet: 'Movies', tagline: 'Blockbuster Hollywood premieres & cinema releases' },
  { slug: 'action-movies-rakuten-tv-gb', name: 'Action Movies', glyph: 'movies', countryCode: 'GB', bouquet: 'Movies', tagline: 'Star-studded hits, action & drama favorites' },
  { slug: '4ever-cinema', name: '4ever Cinema', glyph: 'movies', countryCode: 'US', bouquet: 'Movies', tagline: 'Classic films, timeless franchises & family movies' },
  { slug: 'action-hollywood-movies', name: 'Action Hollywood', glyph: 'movies', countryCode: 'AU', bouquet: 'Movies', tagline: 'Hollywood blockbusters & high-octane cinema' },
  { slug: 'wedo-movies-gb', name: 'Wedo Movies', glyph: 'movies', countryCode: 'GB', bouquet: 'Movies', tagline: 'Non-stop action, thriller & drama feature films' },

  // Series (5)
  { slug: 'bbc-drama', name: 'BBC Drama', glyph: 'series', countryCode: 'GB', bouquet: 'Series', tagline: 'Flagship British dramas & prestige TV series' },
  { slug: 'bet-x-tyler-perry-drama-us', name: 'BET Drama', glyph: 'series', countryCode: 'US', bouquet: 'Series', tagline: 'Hit prime-time dramas & acclaimed episodic series' },
  { slug: 'afroland-drama', name: 'AfroLand Drama', glyph: 'series', countryCode: 'NG', bouquet: 'Series', tagline: 'Top African & international drama series' },
  { slug: 'bbc-comedy-us', name: 'BBC Comedy', glyph: 'series', countryCode: 'GB', bouquet: 'Series', tagline: 'British comedy classics, panel shows & sitcoms' },
  { slug: 'afroland-comedy', name: 'AfroLand Comedy', glyph: 'series', countryCode: 'NG', bouquet: 'Series', tagline: 'Sitcoms, stand-up comedy & laugh-out-loud series' },

  // Kids (5)
  { slug: 'cartoon-network-east', name: 'Cartoon Network', glyph: 'kids', countryCode: 'US', bouquet: 'Kids', tagline: 'Animated comedies & adventure shows for kids' },
  { slug: 'nickelodeon-10', name: 'Nickelodeon', glyph: 'kids', countryCode: 'FR', bouquet: 'Kids', tagline: 'Live-action teen sitcoms & hit animated series' },
  { slug: 'akili-kids', name: 'Akili Kids!', glyph: 'kids', countryCode: 'KE', bouquet: 'Kids', tagline: 'African kids learning, cartoons & family adventures' },
  { slug: 'afroland-afrokiddos', name: 'AfroKiddos', glyph: 'kids', countryCode: 'NG', bouquet: 'Kids', tagline: 'Interactive animated stories & kids programming' },
  { slug: 'cbeebies-5', name: 'CBeebies', glyph: 'kids', countryCode: 'GB', bouquet: 'Kids', tagline: 'BBC early-learning & toddler programming' },

  // Music (10)
  { slug: 'afrobeat-tv-entertainment', name: 'Afrobeat TV', glyph: 'music', countryCode: 'GB', bouquet: 'Music', tagline: 'Top Afrobeats, Nigerian & West African hits' },
  { slug: 'trace-brazuca', name: 'TRACE Brazuca', glyph: 'music', countryCode: 'FR', bouquet: 'Music', tagline: 'Global afro-latin rhythms, urban pop & hits' },
  { slug: 'trace-urban', name: 'TRACE Urban', glyph: 'music', countryCode: 'US', bouquet: 'Music', tagline: 'International hip-hop, R&B & global chart-toppers' },
  { slug: 'gospel-truth-tv', name: 'Gospel Truth TV', glyph: 'music', countryCode: 'US', bouquet: 'Music', tagline: 'Local & international gospel music 24/7' },
  { slug: 'california-music-channel', name: 'California Music', glyph: 'music', countryCode: 'US', bouquet: 'Music', tagline: 'Non-stop music videos, countdowns & pop culture' },
  { slug: 'clubbing-tv', name: 'Clubbing TV', glyph: 'music', countryCode: 'FR', bouquet: 'Music', tagline: 'Electronic dance music, DJ sets & festival stages' },
  { slug: 'hip-hop-tv-it', name: 'Hip Hop TV', glyph: 'music', countryCode: 'IT', bouquet: 'Music', tagline: 'Hip-hop music videos & artist showcases' },
  { slug: 'iheart-hip-hop-beats', name: 'iHeart Hip Hop', glyph: 'music', countryCode: 'US', bouquet: 'Music', tagline: 'Urban hip-hop beats & contemporary chart hits' },
  { slug: '30a-music', name: '30A Music', glyph: 'music', countryCode: 'US', bouquet: 'Music', tagline: 'Indie, acoustic & contemporary music sessions' },
  { slug: 'cbn-gospel', name: 'CBN Gospel', glyph: 'music', countryCode: 'US', bouquet: 'Music', tagline: '24/7 contemporary & traditional Christian music' },

  // Documentary (5)
  { slug: 'alone-by-history-us', name: 'Alone by History', glyph: 'documentary', countryCode: 'US', bouquet: 'Documentary', tagline: 'Survival, adventure & human endurance documentaries' },
  { slug: 'adventure-earth', name: 'Adventure Earth', glyph: 'documentary', countryCode: 'DE', bouquet: 'Documentary', tagline: 'Wildlife, nature & animal kingdom documentaries' },
  { slug: 'autentic-history', name: 'Autentic History', glyph: 'documentary', countryCode: 'DE', bouquet: 'Documentary', tagline: 'World history, civilizations & heritage stories' },
  { slug: 'afroland-documentary', name: 'AfroLand Docs', glyph: 'documentary', countryCode: 'NG', bouquet: 'Documentary', tagline: 'African culture, history & investigative features' },
  { slug: 'american-crime-channel', name: 'American Crime', glyph: 'documentary', countryCode: 'US', bouquet: 'Documentary', tagline: 'True crime, mystery & forensic investigations' },

  // Entertainment (10)
  { slug: 'spark-tv', name: 'Spark TV Uganda', glyph: 'entertainment', countryCode: 'UG', bouquet: 'Entertainment', tagline: 'Ugandan dramas, lifestyle & entertainment' },
  { slug: 'ug-sabcnews', name: 'SABC Live', glyph: 'entertainment', countryCode: 'ZA', bouquet: 'Entertainment', tagline: 'South African current affairs, culture & talk' },
  { slug: 'ug-bukedde1', name: 'Bukedde 1 TV', glyph: 'entertainment', countryCode: 'UG', bouquet: 'Entertainment', tagline: 'Ugandan news, local dramas & live entertainment' },
  { slug: 'afroland-nollywood', name: 'AfroLand Nollywood', glyph: 'entertainment', countryCode: 'NG', bouquet: 'Entertainment', tagline: 'Nollywood movies & Nigerian series' },
  { slug: 'afroland-african', name: 'AfroLand African', glyph: 'entertainment', countryCode: 'NG', bouquet: 'Entertainment', tagline: 'Traditional, cultural & historical African dramas' },
  { slug: 'ug-citizentv', name: 'Citizen TV', glyph: 'entertainment', countryCode: 'KE', bouquet: 'Entertainment', tagline: 'Kenyan & East African dramas, shows & comedy' },
  { slug: 'ug-galaxytv', name: 'Galaxy TV', glyph: 'entertainment', countryCode: 'UG', bouquet: 'Entertainment', tagline: 'East African entertainment, music & reality TV' },
  { slug: 'ug-ntv', name: 'NTV Uganda', glyph: 'entertainment', countryCode: 'UG', bouquet: 'Entertainment', tagline: 'Ugandan prime-time entertainment, shows & live news' },
  { slug: 'afroland-black-experience-2', name: 'AfroLand Black Exp.', glyph: 'entertainment', countryCode: 'US', bouquet: 'Entertainment', tagline: 'Black cinema, culture, talk & lifestyle shows' },
  { slug: 'failarmy-us', name: 'FailArmy', glyph: 'entertainment', countryCode: 'US', bouquet: 'Entertainment', tagline: 'Viral comedy clips & non-stop entertainment' },
];

// Known enriched channel metadata map built from crawled feeds
const knownChannels = new Map<string, ChannelSummary>();
for (const c of UGANDA_CUSTOM_CHANNELS) {
  knownChannels.set(c.slug, {
    slug: c.slug,
    name: c.name,
    glyph: c.glyph,
    countryCode: c.countryCode,
    countryName: c.countryName,
  });
}
for (const p of POPULAR_NOW_LINEUP) {
  if (!knownChannels.has(p.slug)) {
    knownChannels.set(p.slug, {
      slug: p.slug,
      name: p.name,
      glyph: p.glyph,
      countryCode: p.countryCode,
    });
  }
}
let fullSlugCatalog: string[] = [];
let catalogLoadedAt = 0;
let catalogPromise: Promise<string[]> | null = null;

function rememberChannels(list: ChannelSummary[]): void {
  for (const ch of list) {
    const existing = knownChannels.get(ch.slug);
    if (!existing || (!existing.countryCode && ch.countryCode) || (existing.glyph === 'tv' && ch.glyph !== 'tv')) {
      knownChannels.set(ch.slug, ch);
    }
  }
}

async function fetchUpstreamText(pathname: string, timeoutMs = 12000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${UPSTREAM_ORIGIN}${pathname}`, {
      headers: BROWSER_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function ensureFullCatalog(): Promise<string[]> {
  if (fullSlugCatalog.length > 0 && Date.now() - catalogLoadedAt < 60 * 60 * 1000) {
    return fullSlugCatalog;
  }
  if (catalogPromise) return catalogPromise;

  catalogPromise = (async () => {
    try {
      const xml = await fetchUpstreamText('/sitemap/channels/0.xml', 20000);
      const slugs: string[] = [];
      const re = /<loc>https:\/\/[^/]+\/watch\/([^<]+)<\/loc>/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(xml)) !== null) {
        slugs.push(match[1]);
      }
      if (slugs.length > 0) {
        fullSlugCatalog = slugs;
        catalogLoadedAt = Date.now();
      }
    } catch (err) {
      console.error('Catalog refresh notice:', err instanceof Error ? err.message : 'failed');
    } finally {
      catalogPromise = null;
    }
    return fullSlugCatalog;
  })();

  return catalogPromise;
}

async function parseCategories(): Promise<CategoryItem[]> {
  const cached = getCached<CategoryItem[]>('categories');
  if (cached) return cached;

  const html = await fetchUpstreamText('/tv-by-category');
  const rsc = decodeRscChunks(html);
  const items: CategoryItem[] = [];
  const seen = new Set<string>();
  const re =
    /"href":"\/tv-by-category\/([a-z0-9-]+)"[\s\S]{0,1600}?"children":"([^"]+)"[\s\S]{0,160}?"children":"(\d[\d,]*)\s+channels"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(rsc)) !== null) {
    const slug = match[1];
    if (seen.has(slug)) continue;
    seen.add(slug);
    items.push({
      slug,
      name: match[2],
      count: Number.parseInt(match[3].replace(/,/g, ''), 10) || 0,
    });
  }
  if (items.length > 0) {
    setCached('categories', items, 60 * 60 * 1000);
  }
  return items;
}

async function parseRegions(): Promise<CountryRegion[]> {
  const cached = getCached<CountryRegion[]>('regions');
  if (cached) return cached;

  const html = await fetchUpstreamText('/tv-by-country');
  const rsc = decodeRscChunks(html);
  let idx = rsc.indexOf('"continents":[');
  let prefixLen = '"continents":'.length;
  if (idx === -1) {
    idx = rsc.indexOf('"regions":[');
    prefixLen = '"regions":'.length;
  }
  let regions: CountryRegion[] = [];
  if (idx !== -1) {
    const arrayStart = idx + prefixLen;
    let depth = 0;
    let end = -1;
    let inString = false;
    let escaped = false;
    for (let i = arrayStart; i < rsc.length; i++) {
      const ch = rsc[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === '[') depth++;
      if (ch === ']') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end !== -1) {
      try {
        regions = JSON.parse(rsc.slice(arrayStart, end)) as CountryRegion[];
        const addedCount = UGANDA_CUSTOM_CHANNELS.filter((c) => c.slug !== 'spark-tv').length;
        for (const region of regions) {
          for (const cnt of region.countries) {
            if (cnt.slug === 'uganda') {
              cnt.count += addedCount;
            }
          }
        }
      } catch {
        regions = [];
      }
    }
  }
  if (regions.length > 0) {
    setCached('regions', regions, 60 * 60 * 1000);
  }
  return regions;
}

async function parseLanguages(): Promise<LanguageItem[]> {
  const cached = getCached<LanguageItem[]>('languages');
  if (cached) return cached;

  const html = await fetchUpstreamText('/tv-by-language');
  const items: LanguageItem[] = [];
  const seen = new Set<string>();
  const re =
    /href="\/tv-by-language\/([a-z0-9-]+)"[^>]*><span[^>]*>([^<]+)<\/span><span[^>]*>([\d,]+)<\/span><\/a>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const slug = match[1];
    if (seen.has(slug)) continue;
    seen.add(slug);
    items.push({
      slug,
      name: match[2].trim(),
      count: Number.parseInt(match[3].replace(/,/g, ''), 10) || 0,
    });
  }
  if (items.length > 0) {
    setCached('languages', items, 60 * 60 * 1000);
  }
  return items;
}

async function fetchBootstrapData(): Promise<BootstrapData> {
  const cached = getCached<BootstrapData>('bootstrap');
  if (cached) return cached;

  const [liveHtml, trendingHtml, newHtml, categories, regions, languages, catalog] = await Promise.all([
    fetchUpstreamText('/live-tv'),
    fetchUpstreamText('/trending-tv').catch(() => ''),
    fetchUpstreamText('/new-channels').catch(() => ''),
    parseCategories().catch(() => []),
    parseRegions().catch(() => []),
    parseLanguages().catch(() => []),
    ensureFullCatalog().catch(() => []),
  ]);

  const liveRsc = decodeRscChunks(liveHtml);
  const rawOnNow = extractOnNowFromRsc(liveRsc);
  const featured = extractChannelsFromRsc(liveRsc);
  const trending = trendingHtml ? extractChannelsFromRsc(decodeRscChunks(trendingHtml)) : [];
  const newChannels = newHtml ? extractChannelsFromRsc(decodeRscChunks(newHtml)) : [];

  const onNow = await enrichOnNowSchedules(rawOnNow, [
    ...POPULAR_NOW_LINEUP,
    ...featured,
    ...trending.slice(0, 20),
  ]).catch(() => rawOnNow);

  rememberChannels(onNow);
  rememberChannels(featured);
  rememberChannels(trending);
  rememberChannels(newChannels);

  const totalMatch = liveRsc.match(/"totalChannels":(\d+),"totalCountries":(\d+)/);
  const totalChannels = Math.max(
    totalMatch ? Number.parseInt(totalMatch[1], 10) : 0,
    catalog.length
  );
  const totalCountries = totalMatch
    ? Number.parseInt(totalMatch[2], 10)
    : regions.reduce((acc, r) => acc + r.countries.length, 0);

  const data: BootstrapData = {
    totalChannels,
    totalCountries,
    onNow,
    popularNow: POPULAR_NOW_LINEUP,
    featured,
    trending,
    newChannels,
    categories,
    regions,
    languages,
  };

  setCached('bootstrap', data, 15 * 60 * 1000);
  return data;
}

async function fetchChannelStreams(slug: string): Promise<ChannelDetail> {
  const cached = streamCache.get(slug);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const customDef = CUSTOM_CHANNEL_MAP.get(slug);
  // Standalone custom Uganda channels (slug starts with ug-) return directly
  if (customDef && slug.startsWith('ug-')) {
    const detail: ChannelDetail = {
      ok: true,
      slug: customDef.slug,
      name: customDef.name,
      glyph: customDef.glyph,
      countryCode: customDef.countryCode,
      countrySlug: 'uganda',
      countryName: customDef.countryName,
      geoBlocked: false,
      viewerCountry: null,
      streams: [
        {
          id: `${customDef.slug}-1`,
          url: customDef.url,
          streamType: 'hls',
          quality: 'HD',
          wallCodec: null,
          neverOk: false,
        },
      ],
    };
    streamCache.set(slug, { data: detail, expiresAt: Date.now() + 5 * 60 * 1000 });
    return detail;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${UPSTREAM_ORIGIN}/api/channels/${encodeURIComponent(slug)}/streams`, {
      headers: {
        ...BROWSER_HEADERS,
        Accept: 'application/json, text/plain, */*',
        Referer: `${UPSTREAM_ORIGIN}/watch/${encodeURIComponent(slug)}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Channel lookup failed (${res.status})`);
    }
    const raw = (await res.json()) as {
      ok?: boolean;
      slug?: string;
      name?: string;
      glyph?: string;
      countryCode?: string;
      countrySlug?: string | null;
      countryName?: string | null;
      geoBlocked?: boolean;
      viewerCountry?: string | null;
      streams?: Array<{
        id?: string;
        url?: string;
        streamType?: string;
        quality?: string | null;
        wallCodec?: string | null;
        neverOk?: boolean;
      }>;
    };

    const streams: ChannelStream[] = [];
    const seenUrls = new Set<string>();
    if (customDef) {
      seenUrls.add(customDef.url);
      streams.push({
        id: `${customDef.slug}-custom-1`,
        url: customDef.url,
        streamType: 'hls',
        quality: 'HD',
        wallCodec: null,
        neverOk: false,
      });
    }
    for (const s of raw.streams || []) {
      const decodedUrl = decodeStreamUrl(s.url);
      if (!decodedUrl || seenUrls.has(decodedUrl)) continue;
      seenUrls.add(decodedUrl);
      streams.push({
        id: `${s.id || 'feed'}-${streams.length + 1}`,
        url: decodedUrl,
        streamType: s.streamType || 'hls',
        quality: s.quality ?? null,
        wallCodec: s.wallCodec ?? null,
        neverOk: Boolean(s.neverOk),
      });
    }

    // Prefer usable direct HLS streams (non-pxfy.dev) without neverOk or wallCodec flags first
    streams.sort((a, b) => {
      const score = (x: ChannelStream) =>
        (x.neverOk ? 10 : 0) +
        (x.streamType === 'hls' ? 0 : 5) +
        (x.url.includes('pxfy.dev') ? 3 : 0) +
        (x.wallCodec ? 2 : 0);
      return score(a) - score(b);
    });

    const detail: ChannelDetail = {
      ok: Boolean(raw.ok),
      slug: raw.slug || slug,
      name: sanitizeBrandText(raw.name || prettifySlug(slug)),
      glyph: raw.glyph || 'tv',
      countryCode: raw.countryCode || '',
      countrySlug: raw.countrySlug ?? null,
      countryName: raw.countryName ?? null,
      geoBlocked: Boolean(raw.geoBlocked),
      viewerCountry: raw.viewerCountry ?? null,
      streams,
    };

    rememberChannels([
      {
        slug: detail.slug,
        name: detail.name,
        glyph: detail.glyph,
        countryCode: detail.countryCode,
        countryName: detail.countryName ?? undefined,
      },
    ]);

    streamCache.set(slug, { data: detail, expiresAt: Date.now() + 5 * 60 * 1000 });
    return detail;
  } finally {
    clearTimeout(timer);
  }
}

// SSRF protection helpers for /api/m2a/stream
function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80') || lower.startsWith('::ffff:')) {
      const mapped = lower.replace('::ffff:', '');
      if (net.isIPv4(mapped)) return isPrivateIp(mapped);
      return true;
    }
    return false;
  }
  return true;
}

async function validateExternalStreamUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Invalid protocol');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Restricted host');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('Private IP blocked');
    return parsed;
  }
  const lookup = await dns.lookup(hostname, { all: true });
  if (!lookup.length || lookup.some((entry) => isPrivateIp(entry.address))) {
    throw new Error('Resolved private IP blocked');
  }
  return parsed;
}

async function fetchSafeWithRedirects(startUrl: URL, maxRedirects = 4): Promise<{ response: Response; finalUrl: URL }> {
  let currentUrl = startUrl;
  for (let i = 0; i <= maxRedirects; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        headers: {
          'User-Agent': BROWSER_HEADERS['User-Agent'],
          Accept: '*/*',
        },
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) throw new Error('Empty redirect');
      const nextUrl = new URL(loc, currentUrl);
      currentUrl = await validateExternalStreamUrl(nextUrl.toString());
      continue;
    }

    return { response, finalUrl: currentUrl };
  }
  throw new Error('Too many redirects');
}

function rewriteM3u8Manifest(manifestText: string, baseUrl: URL): string {
  const proxyFor = (target: string) => {
    try {
      const resolved = new URL(target.trim(), baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return target;
      return `/api/m2a/stream?url=${encodeURIComponent(resolved.toString())}`;
    } catch {
      return target;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_m, uri: string) => `URI="${proxyFor(uri)}"`);
      }
      return proxyFor(trimmed);
    })
    .join('\n');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  // Warm up catalog asynchronously on boot
  void fetchBootstrapData().catch(() => {});

  app.get('/api/m2a/bootstrap', async (_req, res) => {
    try {
      const data = await fetchBootstrapData();
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: 'Unable to load channel guide right now.',
        detail: err instanceof Error ? err.message : 'Upstream error',
      });
    }
  });

  app.get('/api/m2a/channels', async (req, res) => {
    try {
      const collection = typeof req.query.collection === 'string' ? req.query.collection.trim() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const country = typeof req.query.country === 'string' ? req.query.country.trim() : '';
      const language = typeof req.query.language === 'string' ? req.query.language.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      const pageRaw = typeof req.query.page === 'string' ? Number.parseInt(req.query.page, 10) : 1;
      const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.min(pageRaw, 500) : 1;

      const slugSafe = /^[a-z0-9-]+$/;

      // Search mode (combines fast upstream suggest + full 13,700+ catalog index)
      if (q.length >= 2) {
        const lowerQ = q.toLowerCase();
        const terms = lowerQ.split(/\s+/).filter(Boolean);

        let remoteHits: ChannelSummary[] = [];
        try {
          const suggestRes = await fetch(
            `${UPSTREAM_ORIGIN}/api/search/suggest?q=${encodeURIComponent(q)}`,
            { headers: { ...BROWSER_HEADERS, Accept: 'application/json' } }
          );
          if (suggestRes.ok) {
            const json = (await suggestRes.json()) as { channels?: Array<Record<string, string>> };
            remoteHits = (json.channels || []).map((c) => ({
              slug: c.slug,
              name: sanitizeBrandText(c.name || prettifySlug(c.slug)),
              glyph: c.glyph || 'tv',
              countryCode: c.countryCode || '',
            }));
            rememberChannels(remoteHits);
          }
        } catch {
          // Fallback silently to local catalog search
        }

        const catalog = await ensureFullCatalog();
        const seen = new Set(remoteHits.map((c) => c.slug));
        const localHits: ChannelSummary[] = [];

        // Check enriched known channels first
        for (const ch of knownChannels.values()) {
          if (seen.has(ch.slug)) continue;
          const haystack = `${ch.name} ${ch.slug} ${ch.countryCode}`.toLowerCase();
          if (terms.every((t) => haystack.includes(t))) {
            seen.add(ch.slug);
            localHits.push(ch);
            if (localHits.length >= 120) break;
          }
        }

        // Scan full 13k+ slug catalog
        if (localHits.length < 120) {
          for (const slug of catalog) {
            if (seen.has(slug)) continue;
            const normalized = slug.replace(/-/g, ' ');
            if (terms.every((t) => normalized.includes(t))) {
              seen.add(slug);
              localHits.push(
                knownChannels.get(slug) || {
                  slug,
                  name: prettifySlug(slug),
                  glyph: 'tv',
                  countryCode: '',
                }
              );
              if (localHits.length >= 120) break;
            }
          }
        }

        const combined = [...remoteHits, ...localHits];
        const pageSize = 60;
        const totalPages = Math.max(1, Math.ceil(combined.length / pageSize));
        const safePage = Math.min(page, totalPages);
        const sliced = combined.slice((safePage - 1) * pageSize, safePage * pageSize);

        const payload: ChannelListResponse = {
          channels: sliced,
          page: safePage,
          totalPages,
          total: combined.length,
          label: `Search: "${q}"`,
        };
        return res.json(payload);
      }

      // Taxonomy feeds (category, country, language)
      if (category && slugSafe.test(category)) {
        const cacheKey = `cat:${category}:${page}`;
        const cached = getCached<ChannelListResponse>(cacheKey);
        if (cached) return res.json(cached);

        const html = await fetchUpstreamText(`/tv-by-category/${category}${page > 1 ? `?page=${page}` : ''}`);
        const rsc = decodeRscChunks(html);
        const channels = extractChannelsFromRsc(rsc);
        if (!rsc || (!channels.length && page === 1)) throw new Error(`Category page returned no parsable channel entries for ${category}`);
        rememberChannels(channels);
        const totalPages = extractMaxPage(rsc);
        const cats = await parseCategories().catch(() => []);
        const catObj = cats.find((c) => c.slug === category);
        const payload: ChannelListResponse = {
          channels,
          page,
          totalPages: Math.max(totalPages, page),
          total: catObj?.count ?? channels.length,
          label: catObj ? `${catObj.name} Channels` : prettifySlug(category),
        };
        setCached(cacheKey, payload, 15 * 60 * 1000);
        return res.json(payload);
      }

      if (country && slugSafe.test(country)) {
        const cacheKey = `cnt:${country}:${page}`;
        const cached = getCached<ChannelListResponse>(cacheKey);
        if (cached) return res.json(cached);

        const html = await fetchUpstreamText(`/tv-by-country/${country}${page > 1 ? `?page=${page}` : ''}`);
        const rsc = decodeRscChunks(html);
        const channels = extractChannelsFromRsc(rsc);
        if (!rsc || (!channels.length && page === 1)) throw new Error(`Country page returned no parsable channel entries for ${country}`);
        if (country === 'uganda' && page === 1) {
          const existingNames = new Set(channels.map((c) => c.name.trim().toLowerCase()));
          const existingSlugs = new Set(channels.map((c) => c.slug));
          const extras: ChannelSummary[] = [];
          for (const custom of UGANDA_CUSTOM_CHANNELS) {
            if (existingSlugs.has(custom.slug) || existingNames.has(custom.name.trim().toLowerCase())) {
              continue;
            }
            extras.push({
              slug: custom.slug,
              name: custom.name,
              glyph: custom.glyph,
              countryCode: custom.countryCode,
              countryName: custom.countryName,
            });
          }
          channels.unshift(...extras);
        }
        rememberChannels(channels);
        const totalPages = extractMaxPage(rsc);
        const regions = await parseRegions().catch(() => []);
        const countryObj = regions.flatMap((r) => r.countries).find((c) => c.slug === country);
        const payload: ChannelListResponse = {
          channels,
          page,
          totalPages: Math.max(totalPages, page),
          total: country === 'uganda' ? Math.max(countryObj?.count ?? 0, channels.length) : (countryObj?.count ?? channels.length),
          label: countryObj ? `${countryObj.flag} ${countryObj.name}` : prettifySlug(country),
        };
        setCached(cacheKey, payload, 15 * 60 * 1000);
        return res.json(payload);
      }

      if (language && slugSafe.test(language)) {
        const cacheKey = `lang:${language}:${page}`;
        const cached = getCached<ChannelListResponse>(cacheKey);
        if (cached) return res.json(cached);

        const html = await fetchUpstreamText(`/tv-by-language/${language}${page > 1 ? `?page=${page}` : ''}`);
        const rsc = decodeRscChunks(html);
        const channels = extractChannelsFromRsc(rsc);
        if (!rsc || (!channels.length && page === 1)) throw new Error(`Language page returned no parsable channel entries for ${language}`);
        rememberChannels(channels);
        const totalPages = extractMaxPage(rsc);
        const langs = await parseLanguages().catch(() => []);
        const langObj = langs.find((l) => l.slug === language);
        const payload: ChannelListResponse = {
          channels,
          page,
          totalPages: Math.max(totalPages, page),
          total: langObj?.count ?? channels.length,
          label: langObj ? `${langObj.name} Channels` : prettifySlug(language),
        };
        setCached(cacheKey, payload, 15 * 60 * 1000);
        return res.json(payload);
      }

      // Named collections
      const bootstrap = await fetchBootstrapData();

      if (collection === 'trending') {
        return res.json({
          channels: bootstrap.trending,
          page: 1,
          totalPages: 1,
          total: bootstrap.trending.length,
          label: 'Trending Live TV',
        } satisfies ChannelListResponse);
      }

      if (collection === 'new') {
        return res.json({
          channels: bootstrap.newChannels,
          page: 1,
          totalPages: 1,
          total: bootstrap.newChannels.length,
          label: 'New Channels',
        } satisfies ChannelListResponse);
      }

      if (collection === 'all') {
        const catalog = await ensureFullCatalog();
        const pageSize = 60;
        const totalPages = Math.max(1, Math.ceil(catalog.length / pageSize));
        const safePage = Math.min(page, totalPages);
        const slice = catalog.slice((safePage - 1) * pageSize, safePage * pageSize);
        const channels: ChannelSummary[] = slice.map(
          (slug) =>
            knownChannels.get(slug) || {
              slug,
              name: prettifySlug(slug),
              glyph: 'tv',
              countryCode: '',
            }
        );
        return res.json({
          channels,
          page: safePage,
          totalPages,
          total: catalog.length,
          label: 'Complete Channel Index',
        } satisfies ChannelListResponse);
      }

      // Default: featured live directory
      return res.json({
        channels: bootstrap.featured,
        page: 1,
        totalPages: 1,
        total: bootstrap.featured.length,
        label: 'Featured Live Broadcasts',
      } satisfies ChannelListResponse);
    } catch (err) {
      res.status(502).json({
        error: 'Unable to load channels.',
        detail: err instanceof Error ? err.message : 'Upstream error',
      });
    }
  });

  app.get('/api/m2a/catalog-slugs', async (_req, res) => {
    try {
      const catalog = await ensureFullCatalog();
      const merged = Array.from(
        new Set([
          ...POPULAR_NOW_LINEUP.map((c) => c.slug),
          ...UGANDA_CUSTOM_CHANNELS.map((c) => c.slug),
          ...catalog,
        ])
      );
      res.json({ slugs: merged, total: merged.length });
    } catch (err) {
      res.status(502).json({
        error: 'Unable to load channel catalog slugs.',
        detail: err instanceof Error ? err.message : 'Catalog error',
      });
    }
  });

  app.get(['/sitemap.xml', '/tv/sitemap.xml'], (_req, res, next) => {
    const candidates = [
      path.resolve(__dirname, 'public', 'sitemap.xml'),
      path.resolve(__dirname, 'dist', 'sitemap.xml'),
    ];
    const filePath = candidates.find((p) => fs.existsSync(p));
    if (!filePath) return next();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.sendFile(filePath);
  });

  app.get('/api/m2a/channels/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (!/^[a-z0-9-]+$/.test(slug)) {
      return res.status(400).json({ error: 'Invalid channel identifier.' });
    }
    try {
      const detail = await fetchChannelStreams(slug);
      res.json(detail);
    } catch (err) {
      res.status(502).json({
        error: 'Channel stream temporarily unavailable.',
        detail: err instanceof Error ? err.message : 'Lookup failed',
      });
    }
  });

  app.get('/api/m2a/random', async (_req, res) => {
    try {
      const bootstrap = await fetchBootstrapData();
      const pool = [...bootstrap.featured, ...bootstrap.trending, ...bootstrap.newChannels];
      const unique = Array.from(new Map(pool.map((c) => [c.slug, c])).values());
      if (unique.length === 0) {
        return res.status(404).json({ error: 'No channels available.' });
      }
      // Try up to 4 random picks to guarantee a channel with active streams
      for (let i = 0; i < 4; i++) {
        const pick = unique[Math.floor(Math.random() * unique.length)];
        try {
          const detail = await fetchChannelStreams(pick.slug);
          if (detail.streams.length > 0) {
            return res.json(detail);
          }
        } catch {
          // continue trying
        }
      }
      const fallback = unique[0];
      const detail = await fetchChannelStreams(fallback.slug);
      res.json(detail);
    } catch (err) {
      res.status(502).json({
        error: 'Could not select a live channel.',
        detail: err instanceof Error ? err.message : 'Error',
      });
    }
  });

  app.get('/api/m2a/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || rawUrl.length > 2048) {
      return res.status(400).json({ error: 'Missing or invalid stream URL.' });
    }

    try {
      const validated = await validateExternalStreamUrl(rawUrl);
      const { response, finalUrl } = await fetchSafeWithRedirects(validated);

      if (!response.ok) {
        return res.status(response.status).json({ error: `Stream returned status ${response.status}` });
      }

      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const isPlaylist =
        contentType.includes('mpegurl') ||
        contentType.includes('m3u8') ||
        finalUrl.pathname.toLowerCase().endsWith('.m3u8');

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store');

      if (isPlaylist) {
        const text = await response.text();
        if (text.length > 5 * 1024 * 1024) {
          return res.status(413).json({ error: 'Playlist exceeds size limit.' });
        }
        if (text.includes('#EXTM3U')) {
          const rewritten = rewriteM3u8Manifest(text, finalUrl);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          return res.send(rewritten);
        }
        res.setHeader('Content-Type', contentType);
        return res.send(text);
      }

      res.setHeader('Content-Type', contentType);
      if (response.body) {
        const nodeStream = Readable.fromWeb(response.body as unknown as import('stream/web').ReadableStream);
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        return nodeStream.pipe(res);
      }
      const buf = Buffer.from(await response.arrayBuffer());
      return res.send(buf);
    } catch (err) {
      return res.status(502).json({
        error: 'Stream proxy error.',
        detail: err instanceof Error ? err.message : 'Unable to relay stream',
      });
    }
  });

  // Mount Vite in dev, or serve static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const port = Number.parseInt(process.env.PORT || '3000', 10);
  app.listen(port, '0.0.0.0', () => {
    console.log(`m2a broadcast server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start m2a server:', err);
  process.exit(1);
});
