export const SITE_NAME = 'FIRIMU';
export const SITE_SHORT_NAME = 'Firimu';
export const BASE_PATH = (import.meta.env.VITE_APP_BASE_PATH || '/firimu/').replace(/\/$/, '');
export const CANONICAL_ORIGIN = 'https://marketing2advertising.com';
export const CANONICAL_BASE_URL = `${CANONICAL_ORIGIN}${BASE_PATH}`;
export const BLOGGER_SOURCE_ORIGIN = 'https://www.marketing2advertising.com';

export const ADSENSE_CLIENT = 'ca-pub-2269884583846743';
export const ADSENSE_SLOT = '2906167922';

export const MOVIE_FEED_LABEL = 'nakamovies';
export const SERIES_FEED_LABEL = 'nakaseries';

export const MOVIE_GENRES = [
  'Action',
  'Adventure',
  'Scifi',
  'Comedy',
  'Crime',
  'Horror',
  'Animation And Fantasy',
] as const;

export const VJ_LIST = [
  'Vj Junior',
  'Vj Emmy',
  'Vj Mark',
  'Vj KeVo',
  'Vj Jingo',
  'Vj Muba',
  'Vj Ulio',
] as const;

export const FOOTER_TAGLINE =
  'Discover movies and series, explore titles by genre and VJ, and find your next watch.';
export const FOOTER_COPYRIGHT =
  '© 2026 FIRIMU. All rights reserved.';
