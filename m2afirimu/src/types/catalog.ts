export interface VideoSource {
  url: string;
  quality: string;
  size: number;
  type: string;
}

export interface MovieItem {
  slug: string;
  title: string;
  poster: string;
  backdrop?: string;
  vjName: string;
  vjSlug: string;
  year?: string;
  synopsis?: string;
  category?: string;
  section?: string;
  sources?: VideoSource[];
}

export interface VjItem {
  slug: string;
  name: string;
  avatar: string;
  movieCount: number;
  seriesCount: number;
  featuredTitles?: string[];
}

export interface EpisodeItem {
  id: string;
  slug: string;
  title: string;
  seasonNumber: number;
  episodeNumber: number;
  thumbnail: string;
  seriesSlug: string;
  seriesTitle: string;
  vjName: string;
  vjSlug: string;
}

export interface SeasonGroup {
  seasonNumber: number;
  label: string;
  episodes: EpisodeItem[];
}

export interface SeriesItem {
  slug: string;
  title: string;
  poster: string;
  backdrop?: string;
  vjName: string;
  vjSlug: string;
  genre?: string;
  synopsis?: string;
  seasons?: SeasonGroup[];
  firstEpisodeSlug?: string;
}

export interface StreamOption {
  streamId: number;
  quality: string;
  label: string;
  isHd: boolean;
}

export interface HomeCatalogData {
  featured: MovieItem[];
  trendingMovies: MovieItem[];
  latestMovies: MovieItem[];
  featuredSeries: SeriesItem[];
  topVjs: VjItem[];
  requiresAuth?: boolean;
  stats: {
    moviesCount: number;
    seriesCount: number;
    vjsCount: number;
  };
}
