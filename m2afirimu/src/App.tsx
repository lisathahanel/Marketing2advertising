import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { MoviesPage } from './pages/MoviesPage';
import { MovieDetailPage } from './pages/MovieDetailPage';
import { VjsPage } from './pages/VjsPage';
import { VjDetailPage } from './pages/VjDetailPage';
import { SeriesPage } from './pages/SeriesPage';
import { SeriesDetailPage } from './pages/SeriesDetailPage';
import { EpisodeDetailPage } from './pages/EpisodeDetailPage';
import { SearchPage } from './pages/SearchPage';
import { WatchlistPage } from './pages/WatchlistPage';
import { InfoPage } from './pages/InfoPage';

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Layout>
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
      </Layout>
    </BrowserRouter>
  );
}
