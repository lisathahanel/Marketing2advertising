import { AlertCircle, Film, KeyRound, RotateCcw } from 'lucide-react';

export function SourceAuthNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-400/25 bg-[#12151E] px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400">
        <KeyRound className="h-5 w-5" />
      </div>
      <h2 className="font-display text-xl font-bold text-[#F4F4F6]">
        Catalog Source Sign-In Required
      </h2>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-300">
        Your connected catalog requires account authentication to load movies, VJs, series,
        and video streams. Add <code className="font-mono text-amber-300">UPSTREAM_EMAIL</code> and{' '}
        <code className="font-mono text-amber-300">UPSTREAM_PASSWORD</code> (or{' '}
        <code className="font-mono text-amber-300">UPSTREAM_COOKIE</code>) in Settings → Secrets,
        then reload.
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] transition-colors hover:bg-amber-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Retry Connection</span>
        </button>
      )}
    </div>
  );
}

export function CatalogGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="animate-pulse">
          <div className="aspect-[2/3] w-full rounded-xl border border-white/[0.06] bg-[#131620]" />
          <div className="mt-2.5 h-4 w-3/4 rounded bg-[#181C28]" />
          <div className="mt-1.5 h-3 w-1/2 rounded bg-[#131620]" />
        </div>
      ))}
    </div>
  );
}

export function CatalogError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#11131A] px-6 py-16 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/10 text-amber-400">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
        Unable to load catalog
      </h2>
      <p className="mt-1.5 max-w-md text-sm text-zinc-400">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] transition-colors hover:bg-amber-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Try Again</span>
        </button>
      )}
    </div>
  );
}

export function CatalogEmpty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#11131A] px-6 py-16 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300">
        <Film className="h-5 w-5" />
      </div>
      <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-zinc-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
