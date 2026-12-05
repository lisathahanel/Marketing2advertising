export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  kind: 'fiat' | 'crypto';
  usdPerUnit: number;
  change24h?: number;
}

export interface RatesSnapshot {
  currencies: CurrencyInfo[];
  goldUsd: number;
  goldChange24h: number;
  sp500: number;
  sp500Change24h: number;
  source: 'live' | 'cached' | 'reference';
  updatedAt: string;
}

const CACHE_KEY = 'meridian_rates_snapshot_v1';
const CACHE_TTL_MS = 10 * 60 * 1000;

export const FALLBACK_CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', kind: 'fiat', usdPerUnit: 1 },
  { code: 'EUR', name: 'Euro', symbol: '€', kind: 'fiat', usdPerUnit: 1.085 },
  { code: 'GBP', name: 'British Pound', symbol: '£', kind: 'fiat', usdPerUnit: 1.272 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', kind: 'fiat', usdPerUnit: 1 / 151.4 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'Fr', kind: 'fiat', usdPerUnit: 1.13 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', kind: 'fiat', usdPerUnit: 1 / 1.39 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', kind: 'fiat', usdPerUnit: 0.652 },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh', kind: 'fiat', usdPerUnit: 1 / 3680 },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', kind: 'fiat', usdPerUnit: 1 / 129.2 },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', kind: 'fiat', usdPerUnit: 1 / 1640 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', kind: 'fiat', usdPerUnit: 1 / 18.05 },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: '₵', kind: 'fiat', usdPerUnit: 1 / 15.8 },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh', kind: 'fiat', usdPerUnit: 1 / 2640 },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'RF', kind: 'fiat', usdPerUnit: 1 / 1375 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', kind: 'fiat', usdPerUnit: 1 / 3.6725 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', kind: 'fiat', usdPerUnit: 1 / 84.5 },
  { code: 'BTC', name: 'Bitcoin', symbol: '₿', kind: 'crypto', usdPerUnit: 96420, change24h: 1.84 },
  { code: 'ETH', name: 'Ethereum', symbol: 'Ξ', kind: 'crypto', usdPerUnit: 3580, change24h: 2.15 },
  { code: 'USDT', name: 'Tether USD', symbol: '₮', kind: 'crypto', usdPerUnit: 1.0, change24h: 0.01 },
  { code: 'TON', name: 'Toncoin', symbol: 'TON', kind: 'crypto', usdPerUnit: 6.45, change24h: 3.12 },
  { code: 'SOL', name: 'Solana', symbol: 'SOL', kind: 'crypto', usdPerUnit: 228.4, change24h: 1.42 },
];

export function getInitialRatesSnapshot(): RatesSnapshot {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { timestamp: number; data: RatesSnapshot };
      if (parsed?.data?.currencies?.length) {
        return { ...parsed.data, source: 'cached' };
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    currencies: FALLBACK_CURRENCIES,
    goldUsd: 2648.5,
    goldChange24h: 0.62,
    sp500: 6042.8,
    sp500Change24h: 0.44,
    source: 'reference',
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchLiveRatesSnapshot(forceRefresh = false): Promise<RatesSnapshot> {
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { timestamp: number; data: RatesSnapshot };
        if (Date.now() - parsed.timestamp < CACHE_TTL_MS && parsed.data?.currencies?.length) {
          return { ...parsed.data, source: 'cached' };
        }
      }
    } catch {
      // ignore
    }
  }

  const nextCurrencies = FALLBACK_CURRENCIES.map((c) => ({ ...c }));
  let goldUsd = 2648.5;
  let goldChange24h = 0.62;
  let liveSuccess = false;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const [fiatRes, cryptoRes] = await Promise.allSettled([
      fetch('https://open.er-api.com/v6/latest/USD', { signal: controller.signal }),
      fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether,the-open-network,solana,pax-gold&vs_currencies=usd&include_24hr_change=true',
        { signal: controller.signal }
      ),
    ]);

    if (fiatRes.status === 'fulfilled' && fiatRes.value.ok) {
      const json = (await fiatRes.value.json()) as { rates?: Record<string, number> };
      if (json.rates) {
        liveSuccess = true;
        for (const item of nextCurrencies) {
          if (item.kind === 'fiat') {
            const unitsPerUsd = json.rates[item.code];
            if (typeof unitsPerUsd === 'number' && unitsPerUsd > 0) {
              item.usdPerUnit = 1 / unitsPerUsd;
            }
          }
        }
      }
    }

    if (cryptoRes.status === 'fulfilled' && cryptoRes.value.ok) {
      const json = (await cryptoRes.value.json()) as Record<
        string,
        { usd?: number; usd_24h_change?: number }
      >;
      liveSuccess = true;
      const mapIds: Record<string, string> = {
        BTC: 'bitcoin',
        ETH: 'ethereum',
        USDT: 'tether',
        TON: 'the-open-network',
        SOL: 'solana',
      };
      for (const item of nextCurrencies) {
        const cgId = mapIds[item.code];
        if (cgId && json[cgId]?.usd) {
          item.usdPerUnit = json[cgId].usd!;
          item.change24h = json[cgId].usd_24h_change ?? item.change24h;
        }
      }
      if (json['pax-gold']?.usd) {
        goldUsd = json['pax-gold'].usd!;
        goldChange24h = json['pax-gold'].usd_24h_change ?? goldChange24h;
      }
    }
  } catch {
    // graceful fallback
  } finally {
    clearTimeout(timeoutId);
  }

  const snapshot: RatesSnapshot = {
    currencies: nextCurrencies,
    goldUsd,
    goldChange24h,
    sp500: 6042.8,
    sp500Change24h: 0.44,
    source: liveSuccess ? 'live' : 'reference',
    updatedAt: new Date().toISOString(),
  };

  if (liveSuccess) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), data: snapshot }));
    } catch {
      // ignore quota errors
    }
  }

  return snapshot;
}
