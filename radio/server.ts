import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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

const RADIO_COUNTRIES: Array<{
  code: string;
  name: string;
  rbLimit: number;
  orbSlug: string;
  orbPages: number;
}> = [
  { code: 'UG', name: 'Uganda', rbLimit: 180, orbSlug: 'ug', orbPages: 15 },
  { code: 'ZA', name: 'South Africa', rbLimit: 60, orbSlug: 'za', orbPages: 4 },
  { code: 'KE', name: 'Kenya', rbLimit: 60, orbSlug: 'ke', orbPages: 4 },
  { code: 'NG', name: 'Nigeria', rbLimit: 60, orbSlug: 'ng', orbPages: 4 },
  { code: 'GH', name: 'Ghana', rbLimit: 60, orbSlug: 'gh', orbPages: 4 },
  { code: 'TZ', name: 'Tanzania', rbLimit: 45, orbSlug: 'tz', orbPages: 3 },
  { code: 'RW', name: 'Rwanda', rbLimit: 25, orbSlug: 'rw', orbPages: 2 },
  { code: 'ZM', name: 'Zambia', rbLimit: 25, orbSlug: 'zm', orbPages: 2 },
  { code: 'ZW', name: 'Zimbabwe', rbLimit: 20, orbSlug: 'zw', orbPages: 1 },
  { code: 'MW', name: 'Malawi', rbLimit: 25, orbSlug: 'mw', orbPages: 2 },
  { code: 'ET', name: 'Ethiopia', rbLimit: 20, orbSlug: 'et', orbPages: 1 },
  { code: 'GB', name: 'United Kingdom', rbLimit: 35, orbSlug: 'uk', orbPages: 2 },
  { code: 'US', name: 'United States', rbLimit: 35, orbSlug: 'us', orbPages: 2 },
  { code: 'CA', name: 'Canada', rbLimit: 25, orbSlug: 'ca', orbPages: 2 },
  { code: 'AU', name: 'Australia', rbLimit: 25, orbSlug: 'au', orbPages: 1 },
  { code: 'IN', name: 'India', rbLimit: 25, orbSlug: 'in', orbPages: 1 },
  { code: 'DE', name: 'Germany', rbLimit: 25, orbSlug: 'de', orbPages: 1 },
  { code: 'FR', name: 'France', rbLimit: 25, orbSlug: 'fr', orbPages: 1 },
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

function slugifyStationId(countryCode: string, name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const root = `rad-${countryCode.toLowerCase()}-${base || 'station'}`;
  if (!stationMap.has(root)) return root;
  let suffix = 2;
  while (stationMap.has(`${root}-${suffix}`)) suffix++;
  return `${root}-${suffix}`;
}

function inferCityRegion(name: string, fallback: string): string {
  const match = name.match(
    /\b(Kampala|Jinja|Masaka|Mbarara|Gulu|Arua|Mbale|Lira|Fort Portal|Hoima|Kasese|Soroti|Tororo|Entebbe|Kabale|Iganga|Mukono|Wakiso|Bushenyi|Rukungiri|Pakwach|Nebbi|Pallisa|Kiboga|Luwero|Mityana|Mubende|Ntungamo|Sheema|Kapchorwa|Moroto|Kotido|Adjumani|Yumbe|Kitgum|Pader|Dokolo|Apac|Kamuli|Bugiri|Mayuge|Busia|Johannesburg|Cape Town|Durban|Pretoria|Nairobi|Mombasa|Kisumu|Eldoret|Nakuru|Lagos|Abuja|Ibadan|Port Harcourt|Accra|Kumasi|Dar es Salaam|Arusha|Mwanza|Kigali|Lusaka|Harare|Bulawayo|Lilongwe|Blantyre|Addis Ababa|London|Manchester|Birmingham|New York|Los Angeles|Chicago|Toronto|Montreal|Sydney|Melbourne|Mumbai|Delhi|Berlin|Paris)\b/i,
  );
  if (!match) return fallback;
  return match[1].replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function unwrapStreamUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('worldradio.online') && parsed.searchParams.get('q')) {
      const inner = parsed.searchParams.get('q')!.trim();
      if (/^https?:\/\//i.test(inner)) return inner;
    }
  } catch {
    // Ignore malformed URLs
  }
  return trimmed;
}

function isPlayableStreamUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) return false;
  if (/\.(m3u8|pls|m3u|asx)(\?|$)/i.test(lower)) return false;
  if (lower.includes('playlist')) return false;
  return true;
}

function normalizeUrlKey(url: string): string {
  return url
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
}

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
      const knownNames = new Set(
        Array.from(stationMap.values()).map(
          (s) => `${s.countryCode}:${s.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        ),
      );
      const knownUrls = new Set(
        Array.from(stationMap.values()).map((s) => normalizeUrlKey(s.streamUrl)),
      );

      // 1. Pull full country directories (including full Uganda radio catalog + 17 countries)
      const orbTasks: Array<{ country: (typeof RADIO_COUNTRIES)[number]; url: string; page: number }> = [];
      for (const c of RADIO_COUNTRIES) {
        for (let p = 0; p < c.orbPages; p++) {
          orbTasks.push({
            country: c,
            page: p,
            url:
              p === 0
                ? `https://onlineradiobox.com/${c.orbSlug}/`
                : `https://onlineradiobox.com/${c.orbSlug}/?p=${p}`,
          });
        }
      }

      const perCountryFeaturedCount = new Map<string, number>();
      const BATCH_SIZE = 14;
      for (let i = 0; i < orbTasks.length; i += BATCH_SIZE) {
        const batch = orbTasks.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
          batch.map(async (task) => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 7000);
            try {
              const res = await fetch(task.url, {
                signal: controller.signal,
                headers: {
                  'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
                },
              });
              if (!res.ok) return;
              const html = await res.text();
              const listStart = html.indexOf('<ul id="stations"');
              if (listStart === -1) return;
              let listEnd = html.indexOf('<dl class="pagination"', listStart);
              if (listEnd === -1) listEnd = html.indexOf('<!--/page__column-left-->', listStart);
              if (listEnd === -1) listEnd = html.length;
              const section = html.slice(listStart, listEnd);

              const items = section.split('<li class="stations__station"').slice(1);
              for (const block of items) {
                const btnMatch = block.match(/<button\b([^>]*\bstream="([^"]+)"[^>]*)>/i);
                if (!btnMatch) continue;
                const attrs = btnMatch[1];
                const rawStream = unwrapStreamUrl(decodeHtml(btnMatch[2]));
                if (!isPlayableStreamUrl(rawStream)) continue;

                const nameMatch = attrs.match(/\bradioName="([^"]+)"/i);
                const rawName = nameMatch ? nameMatch[1] : '';
                if (!rawName || /radio\.co\.ug/i.test(rawName) || /8games/i.test(rawName)) continue;

                const cleanName = sanitizeTitle(rawName)
                  .replace(/\(MP3\)/gi, '')
                  .replace(/\s+/g, ' ')
                  .trim();
                if (!cleanName || cleanName.length < 2) continue;

                const normName = `${task.country.code}:${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
                const normUrl = normalizeUrlKey(rawStream);
                if (knownNames.has(normName) || knownUrls.has(normUrl)) continue;
                knownNames.add(normName);
                knownUrls.add(normUrl);

                const imgMatch = attrs.match(/\bradioImg="([^"]+)"/i);
                let iconUrl = imgMatch ? decodeHtml(imgMatch[1]).trim() : '';
                if (iconUrl.startsWith('//')) iconUrl = `https:${iconUrl}`;
                if (!iconUrl.startsWith('http://') && !iconUrl.startsWith('https://')) {
                  iconUrl = '';
                }

                const tagMatches = [...block.matchAll(/\/genre\/[^/]+\/"[^>]*>([^<]+)<\/a>/gi)].map(
                  (m) => decodeHtml(m[1]),
                );
                const genre = cleanGenreLabel(tagMatches.join(','), 'Music & Talk');
                const freqMatch = cleanName.match(/\b(8\d|9\d|10\d)\.\d\b/);
                const freq = freqMatch ? `${freqMatch[0]} FM` : 'Digital HD';
                const id = slugifyStationId(task.country.code, cleanName);

                const featCount = perCountryFeaturedCount.get(task.country.code) || 0;
                const isFeat = task.country.code !== 'UG' && task.page === 0 && featCount < 2;
                if (isFeat) perCountryFeaturedCount.set(task.country.code, featCount + 1);

                stationMap.set(id, {
                  id,
                  name: cleanName,
                  frequency: freq,
                  region: inferCityRegion(cleanName, task.country.name),
                  country: task.country.name,
                  countryCode: task.country.code,
                  genre,
                  bitrate: 128,
                  streamUrl: rawStream,
                  iconUrl,
                  featured: isFeat,
                });
              }
            } finally {
              clearTimeout(timeout);
            }
          }),
        );
      }

      // 2. Supplement with Radio-Browser API per country (deduplicated)
      const rbResults = await Promise.allSettled(
        RADIO_COUNTRIES.map(async (c) => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(
              `https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/${c.code}?limit=${c.rbLimit}&order=clickcount&reverse=true`,
              {
                signal: controller.signal,
                headers: { 'User-Agent': 'marketing2advertising-media-hub/1.0' },
              },
            );
            if (!res.ok) return { country: c, list: [] as Array<Record<string, unknown>> };
            const list = (await res.json()) as Array<Record<string, unknown>>;
            return { country: c, list };
          } finally {
            clearTimeout(timeout);
          }
        }),
      );

      for (const r of rbResults) {
        if (r.status !== 'fulfilled') continue;
        const { country, list } = r.value;

        for (const item of list) {
          if (item.lastcheckok === 0) continue;
          const rawUrl = unwrapStreamUrl(String(item.url_resolved || item.url || ''));
          if (!isPlayableStreamUrl(rawUrl)) continue;
          const rawName = String(item.name || '');
          if (/radio\.co\.ug/i.test(rawName) || /8games/i.test(rawName)) continue;

          const cleanName = sanitizeTitle(rawName)
            .replace(/\(MP3\)/gi, '')
            .replace(/-\s*The UK's No\.1 Hit Music Station/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!cleanName || cleanName.length < 3) continue;

          // Filter out unrelated foreign bleed into UG directory
          if (
            country.code === 'UG' &&
            /jamaica|china|manchester|jewish|christmas|xmas|jakarta|dominican|bahamas|talksport|cbn|canstream|lift worship|scripture for america|sonlife/i.test(
              `${cleanName} ${rawUrl}`,
            )
          ) {
            continue;
          }

          const normName = `${country.code}:${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          const normUrl = normalizeUrlKey(rawUrl);
          if (knownNames.has(normName) || knownUrls.has(normUrl)) continue;
          knownNames.add(normName);
          knownUrls.add(normUrl);

          const id = slugifyStationId(country.code, cleanName);
          const freqMatch = cleanName.match(/\b(8\d|9\d|10\d)\.\d\b/);
          const freq = freqMatch ? `${freqMatch[0]} FM` : 'Digital HD';
          const stateRaw = typeof item.state === 'string' ? item.state.trim() : '';
          const tagsRaw = typeof item.tags === 'string' ? item.tags : '';
          const bitrateNum = typeof item.bitrate === 'number' && item.bitrate > 0 ? item.bitrate : 128;
          const favicon = typeof item.favicon === 'string' && item.favicon.startsWith('http') ? item.favicon : '';

          const featCount = perCountryFeaturedCount.get(country.code) || 0;
          const isFeat = country.code !== 'UG' && featCount < 2;
          if (isFeat) perCountryFeaturedCount.set(country.code, featCount + 1);

          stationMap.set(id, {
            id,
            name: cleanName,
            frequency: freq,
            region: stateRaw || inferCityRegion(cleanName, country.name),
            country: country.name,
            countryCode: country.code,
            genre: cleanGenreLabel(tagsRaw, 'Music & Talk'),
            bitrate: bitrateNum,
            streamUrl: rawUrl,
            iconUrl: favicon,
            featured: isFeat,
          });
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
// SEO & Sitemap Helpers
// ---------------------------------------------------------------------------

const PUBLIC_SITE_ORIGIN = (process.env.PUBLIC_SITE_URL || 'https://marketing2advertising.com').replace(/\/+$/, '');

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface PageSeoData {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: string;
  jsonLd: Record<string, unknown>;
}

async function resolvePageSeo(reqPath: string, origin: string): Promise<PageSeoData> {
  const clean = reqPath.replace(/\/+$/, '') || '/';

  const listenMatch = clean.match(/^\/(?:radio\/)?listen\/([^/]+)$/);
  if (listenMatch) {
    await ensureRadiosLoaded();
    let stationId = listenMatch[1];
    try {
      stationId = decodeURIComponent(stationId);
    } catch {
      // Keep raw segment if malformed encoding
    }
    const st = stationMap.get(stationId);
    const canonicalUrl = `${origin}/radio/listen/${encodeURIComponent(stationId)}`;

    if (st) {
      return {
        title: `${st.name} (${st.frequency}) — Live ${st.country} Radio | marketing2advertising`,
        description: `Listen live to ${st.name} (${st.frequency}) from ${st.region}, ${st.country}. Stream ${st.genre} online free at ${st.bitrate} kbps on marketing2advertising.`,
        canonicalUrl,
        ogType: 'music.radio_station',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'RadioStation',
          name: st.name,
          broadcastFrequency: st.frequency,
          genre: st.genre,
          areaServed: {
            '@type': 'Country',
            name: st.country,
          },
          address: {
            '@type': 'PostalAddress',
            addressLocality: st.region,
            addressCountry: st.countryCode,
          },
          url: canonicalUrl,
          potentialAction: {
            '@type': 'ListenAction',
            target: canonicalUrl,
          },
        },
      };
    }

    const readableName = stationId
      .replace(/^rad-(?:[a-z]{2}-)?/i, '')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

    return {
      title: `${readableName} — Live Radio Stream | marketing2advertising`,
      description: `Stream ${readableName} live online on marketing2advertising.`,
      canonicalUrl,
      ogType: 'music.radio_station',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'RadioStation',
        name: readableName,
        url: canonicalUrl,
      },
    };
  }

  if (clean === '/radio') {
    return {
      title: 'Live International FM Radio Stations | marketing2advertising',
      description:
        'Browse and listen to over 1,600 live FM and digital radio stations across 18 countries with dedicated station pages.',
      canonicalUrl: `${origin}/radio`,
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Live International FM Radio Stations',
        url: `${origin}/radio`,
      },
    };
  }

  if (clean === '/favorites') {
    return {
      title: 'Saved Radio Stations | marketing2advertising',
      description: 'Quick access to your bookmarked FM and digital radio stations on marketing2advertising.',
      canonicalUrl: `${origin}/favorites`,
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Saved Radio Stations',
        url: `${origin}/favorites`,
      },
    };
  }

  if (clean === '/install') {
    return {
      title: 'Install M2A Radio App | marketing2advertising',
      description: 'Install marketing2advertising on your phone or desktop for instant one-tap live FM radio streaming.',
      canonicalUrl: `${origin}/install`,
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Install marketing2advertising App',
        url: `${origin}/install`,
      },
    };
  }

  if (clean === '/privacy-policy' || clean === '/terms-and-conditions' || clean === '/affiliate-disclosure') {
    const policyName =
      clean === '/privacy-policy'
        ? 'Privacy Policy'
        : clean === '/terms-and-conditions'
          ? 'Terms & Conditions'
          : 'Affiliate Disclosure';
    return {
      title: `${policyName} | marketing2advertising`,
      description: `${policyName} for marketing2advertising live international FM radio streaming platform.`,
      canonicalUrl: `${origin}${clean}`,
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: policyName,
        url: `${origin}${clean}`,
      },
    };
  }

  return {
    title: 'marketing2advertising — Live International FM Radio Stations',
    description:
      'Listen to live FM and digital radio stations from Uganda and across the globe. Stream local broadcasts free on dedicated station pages.',
    canonicalUrl: `${origin}/`,
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'marketing2advertising',
      url: `${origin}/`,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'All',
      description: 'Stream live FM and digital radio stations from Uganda and around the world.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
  };
}

async function injectPageSeo(html: string, reqPath: string): Promise<string> {
  const seo = await resolvePageSeo(reqPath, PUBLIC_SITE_ORIGIN);
  const safeTitle = escapeHtml(seo.title);
  const safeDesc = escapeHtml(seo.description);
  const safeCanonical = escapeHtml(seo.canonicalUrl);
  const safeOgType = escapeHtml(seo.ogType);
  const safeJsonLd = JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c');

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\b[^>]*name=["']description["'][^>]*>/i,
      `<meta name="description" content="${safeDesc}" />`,
    )
    .replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${safeCanonical}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:title["'][^>]*>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:description["'][^>]*>/i,
      `<meta property="og:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:type["'][^>]*>/i,
      `<meta property="og:type" content="${safeOgType}" />`,
    )
    .replace(
      /<meta\b[^>]*property=["']og:url["'][^>]*>/i,
      `<meta property="og:url" content="${safeCanonical}" />`,
    )
    .replace(
      /<meta\b[^>]*name=["']twitter:title["'][^>]*>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\b[^>]*name=["']twitter:description["'][^>]*>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`,
    )
    .replace(
      /<script\b[^>]*id=["']m2a-jsonld["'][^>]*>[\s\S]*?<\/script>/i,
      `<script id="m2a-jsonld" type="application/ld+json">${safeJsonLd}</script>`,
    );
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------

async function createServer() {
  const app = express();
  app.use(express.json());

  // Pre-warm radio catalog in background on boot
  void refreshRadioCatalog();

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

  // 1c. Radio station icon proxy (white-labeled, fallback-safe)
  app.get('/api/radio/icon/:id', async (req: Request, res: Response) => {
    await ensureRadiosLoaded();
    const station = stationMap.get(String(req.params.id));
    if (!station || !station.iconUrl || !/^https?:\/\//i.test(station.iconUrl)) {
      res.status(404).end();
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(station.iconUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
        },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(404).end();
        return;
      }
      const ct = upstream.headers.get('content-type') || 'image/png';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      clearTimeout(timeout);
      res.status(404).end();
    }
  });

  function openUpstreamStream(
    targetUrl: string,
    signal: AbortSignal,
    redirectsLeft = 5,
  ): Promise<{ upstreamRes: http.IncomingMessage; cleanup: () => void }> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new Error('Aborted'));
        return;
      }

      let parsed: URL;
      try {
        parsed = new URL(targetUrl);
      } catch (err) {
        reject(err);
        return;
      }

      const client = parsed.protocol === 'https:' ? https : http;
      let settled = false;

      const upstreamReq = client.request(
        parsed,
        {
          method: 'GET',
          insecureHTTPParser: true,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
            Accept: 'audio/*,*/*;q=0.8',
            'Icy-MetaData': '0',
            Connection: 'keep-alive',
          },
        },
        (upstreamRes) => {
          const status = upstreamRes.statusCode || 0;
          const location = upstreamRes.headers.location;

          if (status >= 300 && status < 400 && location && redirectsLeft > 0) {
            upstreamRes.resume();
            settled = true;
            signal.removeEventListener('abort', onAbort);
            const nextUrl = new URL(location, parsed).toString();
            openUpstreamStream(nextUrl, signal, redirectsLeft - 1).then(resolve, reject);
            return;
          }

          if (status < 200 || status >= 300) {
            upstreamRes.resume();
            settled = true;
            signal.removeEventListener('abort', onAbort);
            reject(new Error(`Upstream HTTP ${status}`));
            return;
          }

          const ct = String(upstreamRes.headers['content-type'] || '').toLowerCase();
          if (
            (ct.includes('mpegurl') || ct.includes('scpls') || ct.includes('text/html') || ct.includes('text/plain')) &&
            redirectsLeft > 0
          ) {
            let preview = '';
            let bytes = 0;
            const onData = (chunk: Buffer) => {
              bytes += chunk.length;
              preview += chunk.toString('utf8');
              if (bytes >= 8192) {
                upstreamRes.destroy();
              }
            };
            const finishPlaylist = () => {
              settled = true;
              signal.removeEventListener('abort', onAbort);
              const match = preview.match(/https?:\/\/[^\s"'<>]+/i);
              if (match && isPlayableStreamUrl(match[0])) {
                openUpstreamStream(match[0], signal, redirectsLeft - 1).then(resolve, reject);
              } else {
                reject(new Error(`Unsupported stream content-type: ${ct}`));
              }
            };
            upstreamRes.on('data', onData);
            upstreamRes.once('end', finishPlaylist);
            upstreamRes.once('error', () => {
              settled = true;
              signal.removeEventListener('abort', onAbort);
              reject(new Error('Playlist read error'));
            });
            return;
          }

          // Clear connect timeout once stream headers arrive; allow long-lived live streaming
          upstreamReq.setTimeout(0);
          // Abort if an active stream goes completely silent for 35 seconds so client can reconnect cleanly
          upstreamRes.setTimeout(35000, () => {
            upstreamRes.destroy(new Error('Upstream audio stall timeout'));
          });

          settled = true;
          const cleanup = () => {
            signal.removeEventListener('abort', onAbort);
            if (!upstreamRes.destroyed) upstreamRes.destroy();
            if (!upstreamReq.destroyed) upstreamReq.destroy();
          };
          resolve({ upstreamRes, cleanup });
        },
      );

      const onAbort = () => {
        if (!upstreamReq.destroyed) upstreamReq.destroy();
        if (!settled) {
          settled = true;
          reject(new Error('Aborted'));
        }
      };
      signal.addEventListener('abort', onAbort, { once: true });

      // 10s initial connect/headers timeout
      upstreamReq.setTimeout(10000, () => {
        upstreamReq.destroy(new Error('Upstream connect timeout'));
      });

      upstreamReq.on('error', (err) => {
        signal.removeEventListener('abort', onAbort);
        if (!settled) {
          settled = true;
          reject(err);
        }
      });

      upstreamReq.end();
    });
  }

  // 2. Live audio stream proxy (eliminates Mixed Content HTTP/HTTPS, ICY headers & CORS blocks)
  app.get('/api/radio/stream/:id', async (req: Request, res: Response) => {
    req.setTimeout(0);
    res.setTimeout(0);

    await ensureRadiosLoaded();
    const station = stationMap.get(String(req.params.id));
    if (!station) {
      res.status(404).json({ error: 'Station not found' });
      return;
    }

    const controller = new AbortController();
    let cleanupUpstream: (() => void) | null = null;
    res.on('close', () => {
      controller.abort();
      cleanupUpstream?.();
    });

    try {
      const { upstreamRes, cleanup } = await openUpstreamStream(station.streamUrl, controller.signal);
      cleanupUpstream = cleanup;

      if (controller.signal.aborted || res.writableEnded) {
        cleanup();
        return;
      }

      const rawCt = String(upstreamRes.headers['content-type'] || '').trim();
      const contentType = rawCt && !rawCt.toLowerCase().includes('octet-stream') ? rawCt : 'audio/mpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Accel-Buffering', 'no');

      upstreamRes.on('error', () => {
        cleanup();
        if (!res.headersSent) res.status(502).end();
        else if (!res.writableEnded) res.end();
      });

      upstreamRes.pipe(res);
    } catch {
      cleanupUpstream?.();
      if (!res.headersSent) {
        res.status(502).json({ error: 'Unable to connect to audio stream' });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // 3. XML Sitemap listing all core pages and every individual radio station page
  app.get(['/radio/sitemap.xml', '/sitemap.xml'], async (_req: Request, res: Response) => {
    await ensureRadiosLoaded();
    const lastmod = new Date().toISOString().split('T')[0];

    const staticEntries: Array<{ loc: string; changefreq: string; priority: string }> = [
      { loc: `${PUBLIC_SITE_ORIGIN}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${PUBLIC_SITE_ORIGIN}/radio`, changefreq: 'daily', priority: '0.9' },
      { loc: `${PUBLIC_SITE_ORIGIN}/favorites`, changefreq: 'weekly', priority: '0.6' },
      { loc: `${PUBLIC_SITE_ORIGIN}/install`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${PUBLIC_SITE_ORIGIN}/privacy-policy`, changefreq: 'yearly', priority: '0.3' },
      { loc: `${PUBLIC_SITE_ORIGIN}/terms-and-conditions`, changefreq: 'yearly', priority: '0.3' },
      { loc: `${PUBLIC_SITE_ORIGIN}/affiliate-disclosure`, changefreq: 'yearly', priority: '0.3' },
    ];

    const stationEntries = Array.from(stationMap.values()).map((s) => ({
      loc: `${PUBLIC_SITE_ORIGIN}/radio/listen/${encodeURIComponent(s.id)}`,
      changefreq: 'daily',
      priority: s.featured ? '0.85' : '0.75',
    }));

    const urls = [...staticEntries, ...stationEntries]
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  });

  // 4. Robots.txt pointing to XML sitemap
  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(`User-agent: *\nAllow: /\nSitemap: ${PUBLIC_SITE_ORIGIN}/radio/sitemap.xml\n`);
  });

  // Vite dev middleware or production static files (with per-station SEO <head> injection)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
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
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return void 0;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(code);
      } catch {
        next();
      }
    });
    app.get(
      [
        '/',
        '/radio',
        '/radio/listen/:id',
        '/listen/:id',
        '/favorites',
        '/install',
        '/privacy-policy',
        '/terms-and-conditions',
        '/affiliate-disclosure',
      ],
      async (req: Request, res: Response, next) => {
        try {
          const templatePath = path.resolve(__dirname, 'index.html');
          const rawHtml = fs.readFileSync(templatePath, 'utf-8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
          const seoHtml = await injectPageSeo(transformed, req.path);
          res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(seoHtml);
        } catch (err) {
          next(err);
        }
      },
    );
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', async (req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        const rawHtml = fs.readFileSync(indexFile, 'utf-8');
        const seoHtml = await injectPageSeo(rawHtml, req.path);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(seoHtml);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`marketing2advertising server listening on http://0.0.0.0:${PORT}`);
  });
  // Disable Node's default 5-minute requestTimeout so live radio streams stay connected indefinitely
  server.requestTimeout = 0;
  server.timeout = 0;
  server.keepAliveTimeout = 65000;
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
