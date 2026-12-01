import { Clock, Play, Tv } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ChannelSummary, OnNowEntry, PopularChannelItem } from '../types';
import { ChannelGlyph, formatGlyphLabel } from './ChannelGlyph';

interface TvGuideViewProps {
  onNow: OnNowEntry[];
  popularNow?: PopularChannelItem[];
  channels: ChannelSummary[];
  activeSlug: string | null;
  nowMs?: number;
  onTune: (channel: ChannelSummary) => void;
  onCloseGuide: () => void;
}

function formatClock(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatSlotTime(offsetMinutes: number, nowMs: number): string {
  const now = new Date(nowMs);
  const rounded = new Date(now);
  const mins = now.getMinutes();
  rounded.setMinutes(mins < 30 ? 0 : 30, 0, 0);
  const slot = new Date(rounded.getTime() + offsetMinutes * 60000);
  return slot.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function calcProgress(endsAt?: string, startsAt?: string, nowMs = Date.now()): number {
  if (!endsAt) return 45;
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(endMs)) return 45;
  const startMs = startsAt ? new Date(startsAt).getTime() : endMs - 90 * 60000;
  if (!Number.isFinite(startMs) || endMs <= startMs) return 85;
  const pct = ((nowMs - startMs) / (endMs - startMs)) * 100;
  return Math.max(4, Math.min(100, Math.round(pct)));
}

function formatRemaining(endsAt?: string, nowMs = Date.now()): string {
  if (!endsAt) return 'Live';
  const diffMs = new Date(endsAt).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Ending soon';
  const mins = Math.round(diffMs / 60000);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m left`;
  }
  return `${mins}m left`;
}

export function TvGuideView({
  onNow,
  popularNow = [],
  channels,
  activeSlug,
  nowMs = Date.now(),
  onTune,
  onCloseGuide,
}: TvGuideViewProps) {
  const [scope, setScope] = useState<'scheduled' | 'all'>('scheduled');

  const popularMap = useMemo(
    () => new Map(popularNow.map((item) => [item.slug, item])),
    [popularNow]
  );

  const { scheduledRows, allRows } = useMemo(() => {
    const onNowMap = new Map(onNow.map((entry) => [entry.slug, entry]));
    const rows: Array<{
      channel: ChannelSummary;
      entry?: OnNowEntry;
      tagline?: string;
      number: number;
    }> = [];
    const seen = new Set<string>();

    for (const entry of onNow) {
      if (seen.has(entry.slug)) continue;
      seen.add(entry.slug);
      rows.push({
        channel: entry,
        entry,
        tagline: popularMap.get(entry.slug)?.tagline,
        number: 101 + rows.length,
      });
    }

    for (const pop of popularNow) {
      if (seen.has(pop.slug)) continue;
      seen.add(pop.slug);
      rows.push({
        channel: pop,
        entry: onNowMap.get(pop.slug),
        tagline: pop.tagline,
        number: 101 + rows.length,
      });
    }

    for (const ch of channels) {
      if (seen.has(ch.slug)) continue;
      seen.add(ch.slug);
      rows.push({
        channel: ch,
        entry: onNowMap.get(ch.slug),
        tagline: popularMap.get(ch.slug)?.tagline,
        number: 101 + rows.length,
      });
      if (rows.length >= 65) break;
    }

    const scheduled = rows.filter((r) => Boolean(r.entry?.title));
    return { scheduledRows: scheduled, allRows: rows };
  }, [onNow, popularNow, channels, popularMap]);

  const displayedRows =
    scope === 'scheduled' && scheduledRows.length > 0 ? scheduledRows : allRows;

  return (
    <section
      aria-label="Live TV Program Guide"
      className="rounded-xl border border-[#1A2F50] bg-[#081222] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#162844] bg-[#0A1629] px-4 py-3.5">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Live TV Guide</h2>
          <p className="text-xs text-[#8AA5C8]">
            See what&apos;s playing right now and upcoming programs across live channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {scheduledRows.length > 0 && (
            <div
              role="tablist"
              aria-label="Guide filter"
              className="flex items-center rounded-lg border border-[#1C3254] bg-[#07101E] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'scheduled'}
                onClick={() => setScope('scheduled')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === 'scheduled'
                    ? 'bg-[#0099FF] text-white'
                    : 'text-[#8AA5C8] hover:text-white'
                }`}
              >
                Program Schedule ({scheduledRows.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'all'}
                onClick={() => setScope('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === 'all'
                    ? 'bg-[#0099FF] text-white'
                    : 'text-[#8AA5C8] hover:text-white'
                }`}
              >
                All Channels ({allRows.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onCloseGuide}
            className="rounded-lg border border-[#233D66] bg-[#0E1B33] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142544] transition-colors whitespace-nowrap shrink-0"
          >
            Back to Live Stage
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[820px]">
          {/* Time Header Bar */}
          <div className="grid grid-cols-[230px_1.35fr_1fr_1fr] border-b border-[#162844] bg-[#07101E] text-xs font-mono tabular-nums text-[#7C98BD]">
            <div className="px-4 py-2.5 border-r border-[#162844]">Channel</div>
            <div className="px-3.5 py-2.5 border-r border-[#162844] text-[#38BDF8] font-medium">
              Playing Now · {formatSlotTime(0, nowMs)}
            </div>
            <div className="px-3.5 py-2.5 border-r border-[#162844]">
              Up Next · {formatSlotTime(30, nowMs)}
            </div>
            <div className="px-3.5 py-2.5">
              Following · {formatSlotTime(60, nowMs)}
            </div>
          </div>

          {/* Guide Rows */}
          <div className="divide-y divide-[#13243E] max-h-[600px] overflow-y-auto">
            {displayedRows.map(({ channel, entry, tagline, number }) => {
              const isActive = activeSlug === channel.slug;
              const progress = entry
                ? calcProgress(entry.endsAt, entry.startsAt, nowMs)
                : null;
              const upcoming = entry?.upcoming ?? [];
              const nextShow = upcoming[0];
              const laterShows = upcoming.slice(1, 3);
              const startClock = formatClock(entry?.startsAt);
              const endClock = formatClock(entry?.endsAt);
              const genreLabel = formatGlyphLabel(channel.glyph);

              return (
                <button
                  key={channel.slug}
                  type="button"
                  onClick={() => onTune(channel)}
                  className={`group grid w-full grid-cols-[230px_1.35fr_1fr_1fr] text-left transition-colors ${
                    isActive ? 'bg-[#0E203C]' : 'hover:bg-[#0B182E]'
                  }`}
                >
                  {/* Channel Column */}
                  <div className="flex items-center gap-2.5 px-4 py-3.5 border-r border-[#162844] min-w-0">
                    <span className="font-mono text-xs tabular-nums text-[#7C98BD] w-10 shrink-0">
                      {number}
                    </span>
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${
                        isActive
                          ? 'border-[#0099FF]/50 bg-[#0099FF]/20 text-[#38BDF8]'
                          : 'border-[#1C3357] bg-[#060D1A] text-[#9BB2D1]'
                      }`}
                    >
                      <ChannelGlyph glyph={channel.glyph} className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white group-hover:text-[#38BDF8] transition-colors">
                        {channel.name}
                      </p>
                      <p className="truncate text-[11px] text-[#7C98BD]">
                        {genreLabel}
                        {channel.countryCode ? ` · ${channel.countryCode}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Playing Now Column */}
                  <div className="px-3.5 py-3.5 border-r border-[#162844] flex flex-col justify-center min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          {entry?.title || tagline || `24/7 ${genreLabel} Programming`}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#8AA5C8]">
                          {entry && startClock && endClock ? (
                            <>
                              <span>
                                {startClock} – {endClock}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#38BDF8]">
                                {formatRemaining(entry.endsAt, nowMs)}
                              </span>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#7C98BD]">
                              <Tv className="w-3 h-3" />
                              <span>Continuous Live Stream</span>
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[#38BDF8] shrink-0 mt-0.5">
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </span>
                    </div>

                    {progress !== null && (
                      <div className="mt-2 h-1 w-full rounded-full bg-[#142544] overflow-hidden">
                        <div
                          className="h-full bg-[#0099FF]"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Up Next Column */}
                  <div className="px-3.5 py-3.5 border-r border-[#162844] flex flex-col justify-center min-w-0">
                    {nextShow ? (
                      <>
                        <p className="truncate text-xs font-medium text-[#DCE9F8]">
                          {nextShow.title}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[#7C98BD]">
                          <Clock className="w-3 h-3 text-[#38BDF8] shrink-0" />
                          <span>
                            {formatClock(nextShow.startsAt)}
                            {nextShow.endsAt ? ` – ${formatClock(nextShow.endsAt)}` : ''}
                          </span>
                        </p>
                      </>
                    ) : entry ? (
                      <p className="truncate text-xs text-[#6682A8]">
                        Next slot starts at {endClock || formatSlotTime(30, nowMs)}
                      </p>
                    ) : (
                      <p className="truncate text-xs text-[#6682A8]">
                        {genreLabel} coverage continues
                      </p>
                    )}
                  </div>

                  {/* Following / Later Column */}
                  <div className="px-3.5 py-3.5 flex flex-col justify-center gap-1 min-w-0">
                    {laterShows.length > 0 ? (
                      laterShows.map((prog, idx) => (
                        <div key={`${prog.startsAt}-${idx}`} className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] tabular-nums text-[#7C98BD] shrink-0">
                            {formatClock(prog.startsAt)}
                          </span>
                          <span className="truncate text-xs text-[#9BB2D1]">{prog.title}</span>
                        </div>
                      ))
                    ) : (
                      <p className="truncate text-xs text-[#6682A8]">
                        {entry
                          ? `${genreLabel} schedule continues`
                          : `Live ${genreLabel.toLowerCase()} feed`}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
