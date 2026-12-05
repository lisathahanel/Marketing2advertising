import { useEffect, useState } from 'react';
import { Film, Mic2 } from 'lucide-react';

interface PosterImageProps {
  src?: string;
  alt: string;
  kind?: 'movie' | 'series' | 'vj' | 'episode';
  className?: string;
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function PosterImage({
  src,
  alt,
  kind = 'movie',
  className = '',
  fetchPriority = 'auto',
}: PosterImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#161923] via-[#101219] to-[#0A0B0F] p-4 text-center ${className}`}
        aria-label={alt}
      >
        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-amber-400/80">
          {kind === 'vj' ? <Mic2 className="h-5 w-5" /> : <Film className="h-5 w-5" />}
        </div>
        <span className="line-clamp-2 font-display text-xs font-medium tracking-tight text-zinc-300">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={fetchPriority === 'high' ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
