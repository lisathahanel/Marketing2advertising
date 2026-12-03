import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  Loader2,
  Pause,
  Play,
  Radio,
  Share2,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RadioPlaybackStatus, RadioStation } from '../types.ts';
import { AdSenseUnit } from './AdSenseUnit.tsx';
import { StationLogo } from './StationLogo.tsx';

interface RadioStationPageProps {
  stationId: string;
  allStations: RadioStation[];
  activeStation: RadioStation | null;
  radioStatus: RadioPlaybackStatus;
  volume: number;
  muted: boolean;
  favStations: string[];
  onNavigateHome: () => void;
  onNavigateRadio: (countryCode?: string) => void;
  onOpenStation: (station: RadioStation) => void;
  onToggleStationPlay: (station: RadioStation) => void;
  onStepStation: (delta: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleFavorite: (id: string) => void;
  onStationResolved?: (station: RadioStation) => void;
}

export function RadioStationPage({
  stationId,
  allStations,
  activeStation,
  radioStatus,
  volume,
  muted,
  favStations,
  onNavigateHome,
  onNavigateRadio,
  onOpenStation,
  onToggleStationPlay,
  onStepStation,
  onVolumeChange,
  onToggleMute,
  onToggleFavorite,
  onStationResolved,
}: RadioStationPageProps) {
  const [station, setStation] = useState<RadioStation | null>(() => {
    return allStations.find((s) => s.id === stationId) || null;
  });
  const [loading, setLoading] = useState(!station);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [stationId]);

  useEffect(() => {
    const found = allStations.find((s) => s.id === stationId);
    if (found) {
      setStation(found);
      onStationResolved?.(found);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/radios/${encodeURIComponent(stationId)}`)
      .then((res) => (res.ok ? (res.json() as Promise<RadioStation>) : null))
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setStation(data);
          onStationResolved?.(data);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [stationId, allStations, onStationResolved]);

  const relatedStations = useMemo(() => {
    if (!station) return allStations.slice(0, 8);
    const sameCountry = allStations.filter(
      (s) => s.id !== station.id && s.countryCode === station.countryCode,
    );
    const others = allStations.filter(
      (s) => s.id !== station.id && s.countryCode !== station.countryCode,
    );
    return [...sameCountry, ...others].slice(0, 8);
  }, [allStations, station]);

  const isCurrent = station ? activeStation?.id === station.id : false;
  const isPlaying = isCurrent && radioStatus === 'playing';
  const isTuning = isCurrent && radioStatus === 'loading';
  const isError = isCurrent && radioStatus === 'error';
  const isFavorite = favStations.includes(stationId);

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  if (loading && !station) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-7 h-7 animate-spin text-orange-400" />
        <p className="text-sm">Tuning station studio...</p>
      </div>
    );
  }

  if (!station) {
    return (
      <div className="py-16 max-w-xl mx-auto text-center space-y-4">
        <Radio className="w-9 h-9 text-zinc-500 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-zinc-100">Station Not Found</h1>
        <p className="text-sm text-zinc-400">
          This broadcast channel is unavailable or moved. Pick another live station from the dial.
        </p>
        <button
          onClick={() => onNavigateRadio()}
          className="px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer"
        >
          Browse Live Radio
        </button>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-8 space-y-8">
      {/* Top Breadcrumb & Controls Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <button onClick={onNavigateHome} className="hover:text-zinc-100 transition-colors cursor-pointer">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button
              onClick={() => onNavigateRadio()}
              className="inline-flex items-center gap-1 hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Live Radio
            </button>
            <span aria-hidden="true">/</span>
            <button
              onClick={() => onNavigateRadio(station.countryCode)}
              className="hover:text-orange-400 transition-colors cursor-pointer"
            >
              {station.country}
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-zinc-300 truncate">{station.name}</span>
          </div>

          <div className="flex items-center gap-3.5 min-w-0">
            <StationLogo
              stationId={station.id}
              name={station.name}
              hasIcon={station.hasIcon}
              isPlaying={isPlaying}
              sizeClass="w-14 h-14 rounded-2xl"
              iconClass="w-6 h-6"
            />
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50 truncate">
                {station.name}
              </h1>
              <p className="text-xs text-zinc-400 font-mono-tabular mt-0.5 truncate">
                {station.frequency} <span aria-hidden="true">·</span> {station.region}, {station.country}{' '}
                <span aria-hidden="true">·</span> {station.genre} <span aria-hidden="true">·</span>{' '}
                {station.bitrate} kbps
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onToggleFavorite(station.id)}
            aria-label={isFavorite ? 'Remove station from favorites' : 'Save station'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              isFavorite
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-400'
                : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-zinc-100'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            {isFavorite ? 'Saved' : 'Save'}
          </button>

          <button
            onClick={() => void handleCopyShare()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-300 hover:text-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            {copied ? 'Link Copied' : 'Share'}
          </button>

          <button
            onClick={() => onNavigateRadio(station.countryCode)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            More {station.country} Stations
          </button>
        </div>
      </div>

      {/* High-Visibility Ad Placement Directly Above Playing Radio Console */}
      <AdSenseUnit key={`listen-ad-${stationId}`} variant="banner" />

      {/* Dedicated Broadcast Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
        <div className="lg:col-span-5 relative aspect-[4/3] lg:aspect-auto min-h-[240px] bg-zinc-950">
          <img
            src={
              isPlaying
                ? '/radio/src/assets/images/vinyl_turntable_mix_1796278989091.jpg'
                : '/radio/src/assets/images/radio_studio_deck_1796278989035.jpg'
            }
            alt={`${station.name} studio deck`}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
            <span className="font-mono-tabular text-xs font-semibold text-orange-400">
              {station.frequency}
            </span>
            {isPlaying ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-zinc-100">
                <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                  <span className="w-0.5 h-full bg-orange-400 animate-eq-1" />
                  <span className="w-0.5 h-full bg-orange-400 animate-eq-2" />
                  <span className="w-0.5 h-full bg-orange-400 animate-eq-3" />
                  <span className="w-0.5 h-full bg-orange-400 animate-eq-4" />
                </span>
                ON AIR
              </span>
            ) : isTuning ? (
              <span className="text-xs font-mono-tabular text-zinc-300">TUNING STREAM...</span>
            ) : isError ? (
              <span className="text-xs font-mono-tabular text-red-400">STREAM UNAVAILABLE</span>
            ) : (
              <span className="text-xs font-mono-tabular text-zinc-300">READY TO STREAM</span>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => onToggleStationPlay(station)}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {isTuning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Tuning...
                  </>
                ) : isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    Pause Broadcast
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                    Listen Live
                  </>
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onStepStation(-1)}
                  aria-label="Previous station"
                  className="p-3 rounded-xl border border-zinc-800 bg-zinc-900 hover:border-zinc-700 text-zinc-200 transition-colors cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onStepStation(1)}
                  aria-label="Next station"
                  className="p-3 rounded-xl border border-zinc-800 bg-zinc-900 hover:border-zinc-700 text-zinc-200 transition-colors cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>
            </div>

            {isError && (
              <p className="text-xs text-red-400">
                This station stream temporarily timed out or is offline. Click Listen Live to retry or switch to another station below.
              </p>
            )}

            <div className="flex items-center gap-3 max-w-xs pt-1">
              <button
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Station volume"
                className="w-full accent-orange-500 cursor-pointer h-1.5 bg-zinc-800 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-zinc-800/80">
            <div>
              <p className="text-xs text-zinc-500">Country</p>
              <p className="text-sm font-semibold text-zinc-100 mt-0.5 truncate">{station.country}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Region</p>
              <p className="text-sm font-semibold text-zinc-100 mt-0.5 truncate">{station.region}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Genre</p>
              <p className="text-sm font-semibold text-zinc-100 mt-0.5 truncate">{station.genre}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Stream Bitrate</p>
              <p className="text-sm font-semibold font-mono-tabular text-zinc-100 mt-0.5">
                {station.bitrate} kbps
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Related Stations */}
      {relatedStations.length > 0 && (
        <section className="pt-4 border-t border-zinc-800/80">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-xl font-bold text-zinc-100">
              More Stations in {station.country} & Beyond
            </h2>
            <button
              onClick={() => onNavigateRadio()}
              className="text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors cursor-pointer"
            >
              View All Stations
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {relatedStations.map((rel) => {
              const relActive = activeStation?.id === rel.id;
              const relPlaying = relActive && radioStatus === 'playing';
              return (
                <button
                  key={rel.id}
                  onClick={() => onOpenStation(rel)}
                  className={`group rounded-xl border p-4 text-left transition-colors flex items-center gap-3 cursor-pointer ${
                    relActive
                      ? 'border-orange-500/60 bg-zinc-900/90'
                      : 'border-zinc-800/90 bg-zinc-900/40 hover:border-zinc-700'
                  }`}
                >
                  <StationLogo
                    stationId={rel.id}
                    name={rel.name}
                    hasIcon={rel.hasIcon}
                    isPlaying={relPlaying}
                    sizeClass="w-11 h-11 rounded-xl"
                    iconClass="w-4 h-4"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-mono-tabular text-orange-400 truncate">
                      {rel.frequency} {relPlaying ? '· ON AIR' : ''}
                    </p>
                    <p className="text-sm font-semibold text-zinc-100 truncate group-hover:text-orange-400 transition-colors">
                      {rel.name}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">
                      {rel.country} · {rel.genre}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
