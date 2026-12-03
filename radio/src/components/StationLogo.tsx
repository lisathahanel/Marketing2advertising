import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';

interface StationLogoProps {
  stationId: string;
  name: string;
  hasIcon: boolean;
  isPlaying?: boolean;
  sizeClass?: string;
  iconClass?: string;
}

export function StationLogo({
  stationId,
  name,
  hasIcon,
  isPlaying = false,
  sizeClass = 'w-11 h-11 rounded-xl',
  iconClass = 'w-5 h-5',
}: StationLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [stationId]);

  if (hasIcon && !failed) {
    return (
      <div
        className={`${sizeClass} border border-zinc-800 bg-zinc-900 overflow-hidden shrink-0 relative flex items-center justify-center`}
      >
        <img
          src={`/api/radio/icon/${encodeURIComponent(stationId)}`}
          alt={`${name} emblem`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} border ${
        isPlaying
          ? 'border-orange-500/50 bg-orange-500/15 text-orange-400'
          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
      } flex items-center justify-center shrink-0`}
    >
      <Radio className={iconClass} />
    </div>
  );
}
