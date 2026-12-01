export interface ChannelSummary {
  slug: string;
  name: string;
  glyph: string;
  countryCode: string;
  countryName?: string;
}

export interface ScheduledProgram {
  title: string;
  startsAt: string;
  endsAt?: string;
}

export interface OnNowEntry extends ChannelSummary {
  title: string;
  startsAt: string;
  endsAt: string;
  upcoming?: ScheduledProgram[];
}

export interface ChannelStream {
  id: string;
  url: string;
  streamType: string;
  quality: string | null;
  wallCodec: string | null;
  neverOk?: boolean;
}

export interface ChannelDetail {
  ok: boolean;
  slug: string;
  name: string;
  glyph: string;
  countryCode: string;
  countrySlug: string | null;
  countryName: string | null;
  geoBlocked: boolean;
  viewerCountry: string | null;
  streams: ChannelStream[];
}

export interface CategoryItem {
  slug: string;
  name: string;
  count: number;
}

export interface CountryItem {
  slug: string;
  name: string;
  flag: string;
  count: number;
}

export interface CountryRegion {
  code: string;
  name: string;
  slug: string;
  countries: CountryItem[];
}

export interface LanguageItem {
  slug: string;
  name: string;
  count: number;
}

export interface PopularChannelItem extends ChannelSummary {
  bouquet: 'Sports' | 'Movies' | 'Series' | 'Kids' | 'Music' | 'Documentary' | 'Entertainment';
  tagline: string;
}

export interface BootstrapData {
  totalChannels: number;
  totalCountries: number;
  onNow: OnNowEntry[];
  popularNow: PopularChannelItem[];
  featured: ChannelSummary[];
  trending: ChannelSummary[];
  newChannels: ChannelSummary[];
  categories: CategoryItem[];
  regions: CountryRegion[];
  languages: LanguageItem[];
}

export interface ChannelListResponse {
  channels: ChannelSummary[];
  page: number;
  totalPages: number;
  total: number;
  label: string;
}
