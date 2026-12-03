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

export type NativeGameId = 'native-snake' | 'native-2048' | 'native-breaker';

export interface GameItem {
  id: string;
  title: string;
  category: string;
  thumbPath: string;
  isFeatured: boolean;
  isMultiplayer: boolean;
  kind: 'embed' | 'native';
  nativeId?: NativeGameId;
}

export type RadioPlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type NavSection = 'discover' | 'radio' | 'arcade' | 'multiplayer' | 'favorites';
