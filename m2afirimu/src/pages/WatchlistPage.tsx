import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { useWatchlist } from '../hooks/useWatchlist';
import { PosterImage } from '../components/PosterImage';
import { CatalogEmpty } from '../components/CatalogStates';

export function WatchlistPage() {
  const { items, toggleSave } = useWatchlist();

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6] sm:text-4xl">
            Watchlist
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Movies and series you bookmarked to watch next.
          </p>
        </div>
        <p className="font-mono text-xs text-zinc-400 tabular-nums">
          {items.length} saved
        </p>
      </div>

      <div className="mt-8">
        {items.length === 0 ? (
          <CatalogEmpty
            title="Your watchlist is empty"
            description="Open any movie or series and select Save to Watchlist to keep it here."
            action={
              <Link
                to="/movies"
                className="inline-flex h-10 items-center rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] hover:bg-amber-300"
              >
                Browse Movies
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {items.map((item) => {
              const target =
                item.kind === 'movie'
                  ? `/movie/${item.slug}`
                  : `/series/${item.slug}`;
              return (
                <div key={`${item.kind}-${item.slug}`} className="group">
                  <Link
                    to={target}
                    className="block overflow-hidden rounded-xl border border-white/[0.07] bg-[#12151E]"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden">
                      <PosterImage
                        src={item.poster}
                        alt={item.title}
                        kind={item.kind}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                  </Link>
                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <Link to={target} className="min-w-0 flex-1">
                      <h3 className="truncate font-display text-[15px] font-semibold text-[#F4F4F6] group-hover:text-amber-400">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">
                        {item.vjName} · {item.kind === 'movie' ? 'Movie' : 'Series'}
                      </p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleSave(item)}
                      aria-label={`Remove ${item.title} from watchlist`}
                      className="mt-0.5 rounded p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-amber-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
