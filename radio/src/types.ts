export interface RadioStation {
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

export type RadioPlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type NavSection = 'discover' | 'radio' | 'favorites';
