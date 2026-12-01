import { LayoutGrid, Play, Star } from 'lucide-react';
import type { ChannelSummary } from '../types';
import { ChannelGlyph, formatGlyphLabel } from './ChannelGlyph';

interface ChannelRowProps {
  channel: ChannelSummary;
  channelNumber: number;
  isActive: boolean;
  isFavorite: boolean;
  onSelect: (channel: ChannelSummary) => void;
  onToggleFavorite: (channel: ChannelSummary) => void;
  onAddToWall?: (channel: ChannelSummary) => void;
}

export function ChannelRow({
  channel,
  channelNumber,
  isActive,
  isFavorite,
  onSelect,
  onToggleFavorite,
  onAddToWall,
}: ChannelRowProps) {
  return (
    <div
      className={`group flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#162844] transition-colors ${
        isActive ? 'bg-[#0E203C]' : 'hover:bg-[#0D1A2F]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(channel)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0099FF] rounded"
      >
        <span className="w-14 shrink-0 font-mono text-xs tabular-nums text-[#7C98BD]">
          CH {channelNumber}
        </span>

        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
            isActive
              ? 'border-[#0099FF]/50 bg-[#0099FF]/20 text-[#38BDF8]'
              : 'border-[#1C3357] bg-[#060D1A] text-[#9BB2D1]'
          }`}
        >
          <ChannelGlyph glyph={channel.glyph} className="w-3.5 h-3.5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`truncate text-sm font-medium ${isActive ? 'text-white' : 'text-slate-100'}`}>
              {channel.name}
            </span>
            {isActive && (
              <span className="font-mono text-[11px] font-semibold text-[#38BDF8] shrink-0">
                ON AIR
              </span>
            )}
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-[#8AA5C8] shrink-0">
          <span>{formatGlyphLabel(channel.glyph)}</span>
          {channel.countryCode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums w-6 text-right">{channel.countryCode}</span>
            </>
          )}
        </div>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onSelect(channel)}
          aria-label={`Watch ${channel.name}`}
          className="p-2 rounded-md text-[#8AA5C8] hover:text-[#38BDF8] hover:bg-white/[0.06] transition-colors"
          title="Watch channel"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
        </button>
        {onAddToWall && (
          <button
            type="button"
            onClick={() => onAddToWall(channel)}
            aria-label={`Add ${channel.name} to multiview`}
            className="p-2 rounded-md text-[#8AA5C8] hover:text-[#38BDF8] hover:bg-white/[0.06] transition-colors"
            title="Add to Multiview"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onToggleFavorite(channel)}
          aria-label={isFavorite ? 'Remove from My List' : 'Add to My List'}
          className={`p-2 rounded-md hover:bg-white/[0.06] transition-colors ${
            isFavorite ? 'text-amber-400' : 'text-[#8AA5C8] hover:text-white'
          }`}
          title={isFavorite ? 'In My List' : 'Save to My List'}
        >
          <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
        </button>
      </div>
    </div>
  );
}
