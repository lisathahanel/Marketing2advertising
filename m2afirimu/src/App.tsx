import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';

const MoviesPage = lazy(() =>
  import('./pages/MoviesPage').then((m) => ({ default: m.MoviesPage }))
);
const MovieDetailPage = lazy(() =>
  import('./pages/MovieDetailPage').then((m) => ({ default: m.MovieDetailPage }))
);
const VjsPage = lazy(() =>
  import('./pages/VjsPage').then((m) => ({ default: m.VjsPage }))
);
const VjDetailPage = lazy(() =>
  import('./pages/VjDetailPage').then((m) => ({ default: m.VjDetailPage }))
);
const SeriesPage = lazy(() =>
  import('./pages/SeriesPage').then((m) => ({ default: m.SeriesPage }))
);
const SeriesDetailPage = lazy(() =>
  import('./pages/SeriesDetailPage').then((m) => ({ default: m.SeriesDetailPage }))
);
const EpisodeDetailPage = lazy(() =>
  import('./pages/EpisodeDetailPage').then((m) => ({ default: m.EpisodeDetailPage }))
);
const SearchPage = lazy(() =>
  import('./pages/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const WatchlistPage = lazy(() =>
  import('./pages/WatchlistPage').then((m) => ({ default: m.WatchlistPage }))
);
const InfoPage = lazy(() =>
  import('./pages/InfoPage').then((m) => ({ default: m.InfoPage }))
);

function RouteSkeleton() {
  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-8 w-52 animate-pulse rounded bg-[#141722]" />
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="aspect-[2/3] animate-pulse rounded-xl bg-[#11131A]" />
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Layout>
        <Suspense fallback={<RouteSkeleton />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/movies" element={<MoviesPage />} />
            <Route path="/movie/:slug" element={<MovieDetailPage />} />
            <Route path="/vjs" element={<VjsPage />} />
            <Route path="/vj/:slug" element={<VjDetailPage />} />
            <Route path="/series" element={<SeriesPage />} />
            <Route path="/series/:slug" element={<SeriesDetailPage />} />
            <Route path="/episode/:slug" element={<EpisodeDetailPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/watchlist" element={<WatchlistPage />} />
            <Route path="/about" element={<InfoPage section="about" />} />
            <Route path="/contact" element={<InfoPage section="contact" />} />
            <Route path="/privacy" element={<InfoPage section="privacy" />} />
            <Route path="/terms" element={<InfoPage section="terms" />} />
            <Route path="/affiliate-disclosure" element={<InfoPage section="affiliate" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
    </BrowserRouter>
  );
}
