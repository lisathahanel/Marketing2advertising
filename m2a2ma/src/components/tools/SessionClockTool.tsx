import { useEffect, useMemo, useState } from 'react';
import { Clock, Globe, AlertCircle } from 'lucide-react';
import { getMarketSessionsState } from '../../utils/marketSessions';

const COMMON_TIMEZONES = [
  { label: 'Local Browser Time', value: 'LOCAL' },
  { label: 'UTC (Coordinated Universal)', value: 'UTC' },
  { label: 'London (GMT/BST)', value: 'Europe/London' },
  { label: 'New York (EST/EDT)', value: 'America/New_York' },
  { label: 'Kampala / Nairobi (EAT)', value: 'Africa/Kampala' },
  { label: 'Lagos / West Africa (WAT)', value: 'Africa/Lagos' },
  { label: 'Dubai (GST)', value: 'Asia/Dubai' },
  { label: 'Johannesburg (SAST)', value: 'Africa/Johannesburg' },
  { label: 'Tokyo (JST)', value: 'Asia/Tokyo' },
  { label: 'Sydney (AEDT/AEST)', value: 'Australia/Sydney' },
];

const STOCK_EXCHANGES = [
  { code: 'ASX', name: 'Australian Securities Exchange', tz: 'Australia/Sydney', open: '10:00', close: '16:00', openMin: 600, closeMin: 960 },
  { code: 'TSE', name: 'Tokyo Stock Exchange', tz: 'Asia/Tokyo', open: '09:00', close: '15:00', openMin: 540, closeMin: 900 },
  { code: 'LSE', name: 'London Stock Exchange', tz: 'Europe/London', open: '08:00', close: '16:30', openMin: 480, closeMin: 990 },
  { code: 'NYSE', name: 'New York Stock Exchange', tz: 'America/New_York', open: '09:30', close: '16:00', openMin: 570, closeMin: 960 },
];

function isExchangeOpenNow(now: Date, tz: string, openMin: number, closeMin: number): { isOpen: boolean; localStr: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const totalMin = (hour === 24 ? 0 : hour) * 60 + minute;
  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const isOpen = !isWeekend && totalMin >= openMin && totalMin < closeMin;
  const localStr = `${String(hour === 24 ? 0 : hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { isOpen, localStr };
}

export default function SessionClockTool() {
  const detectedTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    []
  );
  const [selectedTz, setSelectedTz] = useState<string>('LOCAL');
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const activeTz = selectedTz === 'LOCAL' ? detectedTz : selectedTz;

  const { sessions, overlap, isWeekendClosed } = useMemo(
    () => getMarketSessionsState(now, activeTz),
    [now, activeTz]
  );

  const viewerTimeFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: activeTz,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(now),
    [now, activeTz]
  );

  // Position of current UTC hour on a 24h timeline
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const utcMarkerPct = (utcMinutes / 1440) * 100;

  return (
    <div className="space-y-6">
      {/* Top Controls & Current Time */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Your Selected Time Zone ({activeTz})
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {viewerTimeFormatted}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-slate-400 shrink-0" />
          <label htmlFor="session-tz-select" className="sr-only">
            Display Timezone
          </label>
          <select
            id="session-tz-select"
            value={selectedTz}
            onChange={(e) => setSelectedTz(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.value === 'LOCAL' ? `Local (${detectedTz})` : tz.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* London - New York Overlap Banner */}
      <div
        data-testid="overlap-banner"
        className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border p-4 transition-colors ${
          overlap.isActive
            ? 'border-amber-400/70 bg-amber-50/90 dark:border-amber-500/40 dark:bg-amber-950/30 shadow-sm'
            : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60'
        }`}
      >
        <div className="flex items-start gap-3">
          <Clock
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              overlap.isActive ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {overlap.statusLabel}
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Peak Liquidity Window ({overlap.localWindowLabel} in your timezone)
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {overlap.isActive
                ? 'Highest daily Forex & Gold trading volume is active right now while London and New York desks overlap.'
                : isWeekendClosed
                ? 'Global Forex trading pauses Friday 22:00 UTC through Sunday 22:00 UTC.'
                : 'London and New York overlap daily from 13:00 to 17:00 UTC with the tightest spreads.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 text-left sm:text-right">
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
            {overlap.isActive ? 'Overlap Closes In' : 'Overlap Starts In'}
          </span>
          <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {overlap.countdownFormatted}
          </span>
        </div>
      </div>

      {isWeekendClosed && (
        <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300">
          <AlertCircle className="h-4 w-4 text-slate-500 shrink-0" />
          <span>
            Weekend Market Notice: Spot Forex desks are closed until Sunday 22:00 UTC. Countdowns show exact time to market open.
          </span>
        </div>
      )}

      {/* 4 Major Forex Sessions Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sessions.map((session) => (
          <div
            key={session.id}
            data-testid={`session-card-${session.id}`}
            className={`rounded-xl border p-4 transition-colors ${
              session.isOpen
                ? 'border-emerald-300 bg-white dark:border-emerald-700/60 dark:bg-slate-900'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {session.city}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">{session.exchange}</p>
              </div>
              <span
                className={`text-xs font-semibold tracking-wide ${
                  session.isOpen
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {session.isOpen ? 'OPEN' : 'CLOSED'}
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {session.nextEventLabel}
                </span>
                <span className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                  {session.countdownFormatted}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Local hours</span>
                <span className="font-mono tabular-nums">
                  {session.localOpenLabel} – {session.localCloseLabel}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>City clock</span>
                <span className="font-mono tabular-nums">{session.cityCurrentTime}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 24-Hour UTC Session Map */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            24-Hour Global Session Timeline (UTC Reference)
          </h4>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Current UTC: {String(now.getUTCHours()).padStart(2, '0')}:
            {String(now.getUTCMinutes()).padStart(2, '0')}
          </span>
        </div>

        <div className="relative space-y-2.5 pt-2">
          {/* Vertical current time needle */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-rose-600 dark:bg-rose-400"
            style={{ left: `${utcMarkerPct}%` }}
            aria-hidden="true"
          />

          {[
            { name: 'Sydney', segments: [{ start: 22, end: 24 }, { start: 0, end: 7 }], barClass: 'bg-sky-600/85' },
            { name: 'Tokyo', segments: [{ start: 0, end: 9 }], barClass: 'bg-indigo-600/85' },
            { name: 'London', segments: [{ start: 8, end: 17 }], barClass: 'bg-emerald-600/85' },
            { name: 'New York', segments: [{ start: 13, end: 22 }], barClass: 'bg-amber-600/85' },
          ].map((row) => (
            <div key={row.name} className="grid grid-cols-[88px_1fr] items-center gap-3">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {row.name}
              </span>
              <div className="relative h-5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                {/* Highlight 13-17 UTC overlap zone */}
                <div
                  className="absolute top-0 bottom-0 bg-amber-200/40 dark:bg-amber-500/15"
                  style={{ left: `${(13 / 24) * 100}%`, width: `${(4 / 24) * 100}%` }}
                />
                {row.segments.map((seg, i) => (
                  <div
                    key={i}
                    className={`absolute top-1 bottom-1 rounded-sm ${row.barClass}`}
                    style={{
                      left: `${(seg.start / 24) * 100}%`,
                      width: `${((seg.end - seg.start) / 24) * 100}%`,
                    }}
                  />
                ))}
              </div>
            </div>
          ))}

          <div className="grid grid-cols-[88px_1fr] gap-3 pt-1">
            <span />
            <div className="flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>24:00</span>
            </div>
          </div>
        </div>
      </div>

      {/* Major Stock Exchanges Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Major Equity Exchanges (Regular Trading Hours)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Exchange</th>
                <th className="px-4 py-2.5 font-medium">Local Time</th>
                <th className="px-4 py-2.5 font-medium">Session Hours</th>
                <th className="px-4 py-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {STOCK_EXCHANGES.map((ex) => {
                const st = isExchangeOpenNow(now, ex.tz, ex.openMin, ex.closeMin);
                return (
                  <tr key={ex.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                      {ex.code}{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        · {ex.name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {st.localStr}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {ex.open} – {ex.close}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right text-xs font-semibold ${
                        st.isOpen
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {st.isOpen ? 'OPEN' : 'CLOSED'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
