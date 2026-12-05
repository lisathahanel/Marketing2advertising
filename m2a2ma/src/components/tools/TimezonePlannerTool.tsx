import { useMemo, useState } from 'react';
import { Copy, Check, Plus, Trash2 } from 'lucide-react';

interface CityZone {
  id: string;
  city: string;
  country: string;
  tz: string;
}

const ALL_CITIES: CityZone[] = [
  { id: 'kampala', city: 'Kampala', country: 'Uganda', tz: 'Africa/Kampala' },
  { id: 'dubai', city: 'Dubai', country: 'UAE', tz: 'Asia/Dubai' },
  { id: 'london', city: 'London', country: 'UK', tz: 'Europe/London' },
  { id: 'new-york', city: 'New York', country: 'USA', tz: 'America/New_York' },
  { id: 'tokyo', city: 'Tokyo', country: 'Japan', tz: 'Asia/Tokyo' },
  { id: 'nairobi', city: 'Nairobi', country: 'Kenya', tz: 'Africa/Nairobi' },
  { id: 'lagos', city: 'Lagos', country: 'Nigeria', tz: 'Africa/Lagos' },
  { id: 'johannesburg', city: 'Johannesburg', country: 'South Africa', tz: 'Africa/Johannesburg' },
  { id: 'berlin', city: 'Berlin', country: 'Germany', tz: 'Europe/Berlin' },
  { id: 'singapore', city: 'Singapore', country: 'Singapore', tz: 'Asia/Singapore' },
  { id: 'sydney', city: 'Sydney', country: 'Australia', tz: 'Australia/Sydney' },
  { id: 'san-francisco', city: 'San Francisco', country: 'USA', tz: 'America/Los_Angeles' },
  { id: 'toronto', city: 'Toronto', country: 'Canada', tz: 'America/Toronto' },
  { id: 'mumbai', city: 'Mumbai', country: 'India', tz: 'Asia/Kolkata' },
];

const DEFAULT_CITY_IDS = ['kampala', 'dubai', 'london', 'new-york', 'tokyo'];

function getCityHourMinute(date: Date, tz: string): { hour: number; minute: number; timeStr: string; dayLabel: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';

  return {
    hour,
    minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    dayLabel: `${weekday}, ${month} ${day}`,
  };
}

function getSuitability(hour: number): { label: string; toneClass: string } {
  if (hour >= 9 && hour < 17) {
    return { label: 'Work Hours', toneClass: 'text-emerald-700 dark:text-emerald-400' };
  }
  if ((hour >= 7 && hour < 9) || (hour >= 17 && hour < 21)) {
    return { label: 'Early / Evening', toneClass: 'text-amber-700 dark:text-amber-400' };
  }
  return { label: 'Off Hours', toneClass: 'text-slate-500 dark:text-slate-400' };
}

export default function TimezonePlannerTool() {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [utcMinuteOffset, setUtcMinuteOffset] = useState(12 * 60); // 12:00 UTC default
  const [activeCityIds, setActiveCityIds] = useState<string[]>(DEFAULT_CITY_IDS);
  const [addCityId, setAddCityId] = useState<string>('nairobi');
  const [copied, setCopied] = useState(false);

  const selectedDateTime = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const hours = Math.floor(utcMinuteOffset / 60);
    const mins = utcMinuteOffset % 60;
    return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, hours, mins, 0));
  }, [selectedDate, utcMinuteOffset]);

  const activeCities = useMemo(
    () => activeCityIds.map((id) => ALL_CITIES.find((c) => c.id === id)!).filter(Boolean),
    [activeCityIds]
  );

  const availableToAdd = useMemo(
    () => ALL_CITIES.filter((c) => !activeCityIds.includes(c.id)),
    [activeCityIds]
  );

  const handleAddCity = () => {
    if (addCityId && !activeCityIds.includes(addCityId)) {
      setActiveCityIds((prev) => [...prev, addCityId]);
      const nextRemaining = ALL_CITIES.find((c) => c.id !== addCityId && !activeCityIds.includes(c.id));
      if (nextRemaining) setAddCityId(nextRemaining.id);
    }
  };

  const handleRemoveCity = (id: string) => {
    if (activeCityIds.length <= 2) return;
    setActiveCityIds((prev) => prev.filter((c) => c !== id));
  };

  const handleCopySummary = async () => {
    const lines = activeCities.map((city) => {
      const info = getCityHourMinute(selectedDateTime, city.tz);
      return `${city.city}: ${info.timeStr} (${info.dayLabel})`;
    });
    const text = `Proposed Meeting Time (${selectedDate}):\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const utcDisplay = `${String(Math.floor(utcMinuteOffset / 60)).padStart(2, '0')}:${String(
    utcMinuteOffset % 60
  ).padStart(2, '0')} UTC`;

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 md:grid-cols-[200px_1fr_auto] md:items-end">
        <div>
          <label
            htmlFor="tz-date-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Meeting Date
          </label>
          <input
            id="tz-date-input"
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <label htmlFor="tz-time-slider">Slide Meeting Time Across Global Zones</label>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {utcDisplay}
            </span>
          </div>
          <input
            id="tz-time-slider"
            type="range"
            min={0}
            max={1425}
            step={15}
            value={utcMinuteOffset}
            onChange={(e) => setUtcMinuteOffset(Number(e.target.value))}
            className="mt-2.5 w-full accent-teal-700 dark:accent-teal-500 cursor-pointer"
          />
          <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
            <span>00:00 UTC</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:45</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopySummary}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? 'Copied Summary' : 'Copy Invite Times'}</span>
        </button>
      </div>

      {/* Add City Control */}
      {availableToAdd.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="add-city-select" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Compare another hub:
          </label>
          <select
            id="add-city-select"
            value={addCityId}
            onChange={(e) => setAddCityId(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-100"
          >
            {availableToAdd.map((city) => (
              <option key={city.id} value={city.id}>
                {city.city} ({city.country})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddCity}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            <span>Add City</span>
          </button>
        </div>
      )}

      {/* Side-by-side City Comparison Rows */}
      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {activeCities.map((city) => {
          const info = getCityHourMinute(selectedDateTime, city.tz);
          const suitability = getSuitability(info.hour);
          return (
            <div
              key={city.id}
              className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-[210px_1fr_140px] sm:items-center"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {city.city}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {city.country} · {info.dayLabel}
                  </p>
                </div>
                {activeCities.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCity(city.id)}
                    aria-label={`Remove ${city.city}`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* 24-hour clickable hour strip */}
              <div className="grid grid-cols-24 gap-0.5" role="group" aria-label={`${city.city} 24-hour bar`}>
                {Array.from({ length: 24 }, (_, h) => {
                  const localOffsetHour = (h - info.hour + 24) % 24;
                  const utcTargetHour = (Math.floor(utcMinuteOffset / 60) + localOffsetHour) % 24;
                  const isCurrent = h === info.hour;
                  const isWork = h >= 9 && h < 17;
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setUtcMinuteOffset(utcTargetHour * 60)}
                      title={`${city.city} ${String(h).padStart(2, '0')}:00`}
                      className={`h-8 rounded-sm text-[10px] font-mono tabular-nums transition-colors ${
                        isCurrent
                          ? 'bg-teal-700 text-white font-semibold ring-2 ring-teal-500/40'
                          : isWork
                          ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                      }`}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>

              <div className="flex sm:flex-col sm:items-end justify-between gap-1">
                <span className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {info.timeStr}
                </span>
                <span className={`text-xs font-semibold ${suitability.toneClass}`}>
                  {suitability.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
