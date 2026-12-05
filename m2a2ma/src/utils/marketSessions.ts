export interface MarketSessionSpec {
  id: 'sydney' | 'tokyo' | 'london' | 'new-york';
  city: string;
  exchange: string;
  openUtcHour: number;
  closeUtcHour: number;
  ianaZone: string;
}

export interface MarketSessionState extends MarketSessionSpec {
  isOpen: boolean;
  isWeekendClosed: boolean;
  countdownSeconds: number;
  countdownFormatted: string;
  nextEventLabel: string;
  localOpenLabel: string;
  localCloseLabel: string;
  cityCurrentTime: string;
}

export interface OverlapState {
  isActive: boolean;
  isWeekendClosed: boolean;
  countdownSeconds: number;
  countdownFormatted: string;
  statusLabel: string;
  localWindowLabel: string;
}

export const FOREX_SESSIONS: MarketSessionSpec[] = [
  {
    id: 'sydney',
    city: 'Sydney',
    exchange: 'ASX / Pacific',
    openUtcHour: 22,
    closeUtcHour: 7,
    ianaZone: 'Australia/Sydney',
  },
  {
    id: 'tokyo',
    city: 'Tokyo',
    exchange: 'TSE / Asian',
    openUtcHour: 0,
    closeUtcHour: 9,
    ianaZone: 'Asia/Tokyo',
  },
  {
    id: 'london',
    city: 'London',
    exchange: 'LSE / European',
    openUtcHour: 8,
    closeUtcHour: 17,
    ianaZone: 'Europe/London',
  },
  {
    id: 'new-york',
    city: 'New York',
    exchange: 'NYSE / North America',
    openUtcHour: 13,
    closeUtcHour: 22,
    ianaZone: 'America/New_York',
  },
];

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function isUtcHourInWindow(utcHourFloat: number, openHour: number, closeHour: number): boolean {
  if (openHour < closeHour) {
    return utcHourFloat >= openHour && utcHourFloat < closeHour;
  }
  return utcHourFloat >= openHour || utcHourFloat < closeHour;
}

/**
 * Global Forex week runs from Sunday 22:00 UTC to Friday 22:00 UTC.
 */
export function isForexMarketWeekend(now: Date): boolean {
  const day = now.getUTCDay(); // 0 = Sun, 5 = Fri, 6 = Sat
  const hour = now.getUTCHours();
  if (day === 6) return true;
  if (day === 5 && hour >= 22) return true;
  if (day === 0 && hour < 22) return true;
  return false;
}

function secondsUntilNextUtcHour(now: Date, targetHour: number): number {
  const secOfDay =
    now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
  const targetSec = targetHour * 3600;
  if (targetSec > secOfDay) {
    return targetSec - secOfDay;
  }
  return 86400 - secOfDay + targetSec;
}

function secondsUntilSunday22Utc(now: Date): number {
  const day = now.getUTCDay();
  const secOfDay =
    now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
  let daysToSunday = (7 - day) % 7;
  if (day === 0 && secOfDay >= 22 * 3600) {
    daysToSunday = 7;
  }
  return daysToSunday * 86400 + (22 * 3600 - secOfDay);
}

function formatUtcHourInZone(utcHour: number, timeZone: string): string {
  const ref = new Date(Date.UTC(2026, 0, 5, utcHour, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ref);
}

function formatCurrentTimeInZone(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);
}

export function getMarketSessionsState(
  now: Date,
  viewerTimeZone: string,
  ignoreWeekend = false
): { sessions: MarketSessionState[]; overlap: OverlapState; isWeekendClosed: boolean } {
  const weekendClosed = ignoreWeekend ? false : isForexMarketWeekend(now);
  const utcHourFloat =
    now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;

  const sessions: MarketSessionState[] = FOREX_SESSIONS.map((spec) => {
    const inWindow = isUtcHourInWindow(utcHourFloat, spec.openUtcHour, spec.closeUtcHour);
    const isOpen = !weekendClosed && inWindow;

    let countdownSeconds: number;
    let nextEventLabel: string;

    if (weekendClosed) {
      // Next open is either Sunday 22:00 UTC + offset to this session's open
      const toSun22 = secondsUntilSunday22Utc(now);
      const offsetFromSun22 =
        spec.openUtcHour >= 22
          ? (spec.openUtcHour - 22) * 3600
          : (spec.openUtcHour + 2) * 3600;
      countdownSeconds = toSun22 + offsetFromSun22;
      nextEventLabel = 'Opens (Week Open)';
    } else if (isOpen) {
      countdownSeconds = secondsUntilNextUtcHour(now, spec.closeUtcHour);
      nextEventLabel = 'Closes in';
    } else {
      countdownSeconds = secondsUntilNextUtcHour(now, spec.openUtcHour);
      nextEventLabel = 'Opens in';
    }

    return {
      ...spec,
      isOpen,
      isWeekendClosed: weekendClosed,
      countdownSeconds,
      countdownFormatted: formatDurationHms(countdownSeconds),
      nextEventLabel,
      localOpenLabel: formatUtcHourInZone(spec.openUtcHour, viewerTimeZone),
      localCloseLabel: formatUtcHourInZone(spec.closeUtcHour, viewerTimeZone),
      cityCurrentTime: formatCurrentTimeInZone(now, spec.ianaZone),
    };
  });

  // London-New York overlap: 13:00 - 17:00 UTC
  const overlapActive = !weekendClosed && isUtcHourInWindow(utcHourFloat, 13, 17);
  let overlapCountdown: number;
  let statusLabel: string;

  if (weekendClosed) {
    overlapCountdown = secondsUntilSunday22Utc(now) + 15 * 3600; // Monday 13:00 UTC
    statusLabel = 'Weekend Pause — Next Overlap';
  } else if (overlapActive) {
    overlapCountdown = secondsUntilNextUtcHour(now, 17);
    statusLabel = 'London–New York Overlap LIVE';
  } else {
    // Check if next 13:00 UTC falls on weekend (Friday after 17:00 UTC)
    const day = now.getUTCDay();
    const hour = now.getUTCHours();
    if (day === 5 && hour >= 17) {
      overlapCountdown = secondsUntilSunday22Utc(now) + 15 * 3600;
    } else {
      overlapCountdown = secondsUntilNextUtcHour(now, 13);
    }
    statusLabel = 'Next London–New York Overlap';
  }

  return {
    sessions,
    isWeekendClosed: weekendClosed,
    overlap: {
      isActive: overlapActive,
      isWeekendClosed: weekendClosed,
      countdownSeconds: overlapCountdown,
      countdownFormatted: formatDurationHms(overlapCountdown),
      statusLabel,
      localWindowLabel: `${formatUtcHourInZone(13, viewerTimeZone)} – ${formatUtcHourInZone(17, viewerTimeZone)}`,
    },
  };
}
