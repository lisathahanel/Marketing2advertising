import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, TrendingUp, TrendingDown } from 'lucide-react';
import {
  fetchLiveRatesSnapshot,
  getInitialRatesSnapshot,
  RatesSnapshot,
} from '../../utils/liveRates';

type AssetId = 'EURUSD' | 'GBPUSD' | 'USDJPY' | 'XAUUSD' | 'SP500' | 'BTCUSD';
type TimeframeId = '1D' | '1W' | '1M' | '3M';

interface MarketInstrument {
  id: AssetId;
  symbol: string;
  name: string;
  price: number;
  decimals: number;
  changePct: number;
  prefix: string;
}

function buildDeterministicSeries(
  currentPrice: number,
  seedOffset: number,
  pointsCount: number,
  volatilityPct: number
): number[] {
  const result: number[] = [];
  let price = currentPrice * (1 - volatilityPct * 0.45);
  for (let i = 0; i < pointsCount - 1; i++) {
    const wave =
      Math.sin((i + seedOffset) * 0.65) * 0.5 +
      Math.cos((i + seedOffset) * 0.28) * 0.35 +
      Math.sin((i + seedOffset) * 1.35) * 0.15;
    price = price * (1 + wave * volatilityPct * 0.08);
    result.push(price);
  }
  result.push(currentPrice);
  return result;
}

export default function MarketTickerTool() {
  const [snapshot, setSnapshot] = useState<RatesSnapshot>(() => getInitialRatesSnapshot());
  const [loading, setLoading] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<AssetId>('EURUSD');
  const [timeframe, setTimeframe] = useState<TimeframeId>('1D');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const refreshQuotes = async (force = false) => {
    setLoading(true);
    const data = await fetchLiveRatesSnapshot(force);
    setSnapshot(data);
    setLoading(false);
  };

  useEffect(() => {
    refreshQuotes(false);
  }, []);

  const instruments: MarketInstrument[] = useMemo(() => {
    const findRate = (code: string) =>
      snapshot.currencies.find((c) => c.code === code)?.usdPerUnit ?? 1;

    const eurUsd = findRate('EUR');
    const gbpUsd = findRate('GBP');
    const usdJpy = 1 / findRate('JPY');
    const btc = snapshot.currencies.find((c) => c.code === 'BTC');

    return [
      { id: 'EURUSD', symbol: 'EUR/USD', name: 'Euro / US Dollar', price: eurUsd, decimals: 4, changePct: 0.24, prefix: '' },
      { id: 'GBPUSD', symbol: 'GBP/USD', name: 'British Pound / USD', price: gbpUsd, decimals: 4, changePct: 0.18, prefix: '' },
      { id: 'USDJPY', symbol: 'USD/JPY', name: 'US Dollar / Yen', price: usdJpy, decimals: 2, changePct: -0.31, prefix: '' },
      { id: 'XAUUSD', symbol: 'XAU/USD', name: 'Gold Spot (oz)', price: snapshot.goldUsd, decimals: 2, changePct: snapshot.goldChange24h, prefix: '$' },
      { id: 'SP500', symbol: 'S&P 500', name: 'US 500 Index', price: snapshot.sp500, decimals: 2, changePct: snapshot.sp500Change24h, prefix: '' },
      { id: 'BTCUSD', symbol: 'BTC/USD', name: 'Bitcoin', price: btc?.usdPerUnit ?? 96420, decimals: 0, changePct: btc?.change24h ?? 1.84, prefix: '$' },
    ];
  }, [snapshot]);

  const activeInstrument =
    instruments.find((i) => i.id === selectedAsset) ?? instruments[0];

  const series = useMemo(() => {
    const volMap: Record<TimeframeId, number> = {
      '1D': 0.008,
      '1W': 0.018,
      '1M': 0.035,
      '3M': 0.065,
    };
    const countMap: Record<TimeframeId, number> = {
      '1D': 24,
      '1W': 28,
      '1M': 30,
      '3M': 36,
    };
    const seed = activeInstrument.id.charCodeAt(0) + timeframe.charCodeAt(0);
    return buildDeterministicSeries(
      activeInstrument.price,
      seed,
      countMap[timeframe],
      volMap[timeframe]
    );
  }, [activeInstrument, timeframe]);

  const minVal = Math.min(...series);
  const maxVal = Math.max(...series);
  const range = Math.max(maxVal - minVal, activeInstrument.price * 0.0005);

  const svgWidth = 760;
  const svgHeight = 240;
  const padX = 12;
  const padY = 18;

  const coords = series.map((val, idx) => {
    const x = padX + (idx / Math.max(1, series.length - 1)) * (svgWidth - padX * 2);
    const y = padY + (1 - (val - minVal) / range) * (svgHeight - padY * 2);
    return { x, y, val };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${svgHeight} L ${coords[0].x.toFixed(1)} ${svgHeight} Z`;

  const displayPoint =
    hoverIdx !== null && coords[hoverIdx]
      ? coords[hoverIdx]
      : coords[coords.length - 1];

  const isPositive = activeInstrument.changePct >= 0;

  return (
    <div className="space-y-5">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Feed: <span className="font-medium text-slate-700 dark:text-slate-200">{snapshot.source === 'live' ? 'Live Public APIs' : snapshot.source === 'cached' ? 'Cached Market Quotes' : 'Reference Market Quotes'}</span>
          <span className="mx-1.5">·</span>
          <span>Click any asset card to inspect chart</span>
        </p>

        <button
          type="button"
          onClick={() => refreshQuotes(true)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Updating...' : 'Refresh Quotes'}</span>
        </button>
      </div>

      {/* 6-Asset Price Ticker Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {instruments.map((item) => {
          const active = item.id === selectedAsset;
          const up = item.changePct >= 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedAsset(item.id);
                setHoverIdx(null);
              }}
              className={`rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-teal-700 bg-teal-50/60 dark:border-teal-500 dark:bg-teal-950/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                  {item.symbol}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-medium tabular-nums ${
                    up ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {up ? '+' : ''}
                  {item.changePct.toFixed(2)}%
                </span>
              </div>
              <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                {item.prefix}
                {item.price.toLocaleString('en-US', {
                  minimumFractionDigits: item.decimals,
                  maximumFractionDigits: item.decimals,
                })}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                {item.name}
              </p>
            </button>
          );
        })}
      </div>

      {/* Interactive Chart Surface */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {activeInstrument.symbol}
              </h3>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {activeInstrument.name}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {activeInstrument.prefix}
                {displayPoint.val.toLocaleString('en-US', {
                  minimumFractionDigits: activeInstrument.decimals,
                  maximumFractionDigits: activeInstrument.decimals,
                })}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                  isPositive
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {isPositive ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                {isPositive ? '+' : ''}
                {activeInstrument.changePct.toFixed(2)}% (24h)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 self-start">
            {(['1D', '1W', '1M', '3M'] as TimeframeId[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  timeframe === tf
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="h-56 w-full overflow-visible select-none"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / rect.width;
              const idx = Math.min(
                coords.length - 1,
                Math.max(0, Math.round(relX * (coords.length - 1)))
              );
              setHoverIdx(idx);
            }}
            role="img"
            aria-label={`${activeInstrument.symbol} ${timeframe} price chart`}
          >
            <defs>
              <linearGradient id="tickerFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isPositive ? '#0f766e' : '#be123c'}
                  stopOpacity="0.22"
                />
                <stop
                  offset="100%"
                  stopColor={isPositive ? '#0f766e' : '#be123c'}
                  stopOpacity="0.0"
                />
              </linearGradient>
            </defs>

            <path d={areaPath} fill="url(#tickerFill)" />
            <path
              d={linePath}
              fill="none"
              stroke={isPositive ? '#0f766e' : '#be123c'}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {hoverIdx !== null && coords[hoverIdx] && (
              <>
                <line
                  x1={coords[hoverIdx].x}
                  y1={0}
                  x2={coords[hoverIdx].x}
                  y2={svgHeight}
                  stroke="#94a3b8"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={coords[hoverIdx].x}
                  cy={coords[hoverIdx].y}
                  r="5"
                  fill={isPositive ? '#0f766e' : '#be123c'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              </>
            )}
          </svg>

          <div className="mt-3 grid grid-cols-3 gap-4 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Period High</span>
              <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {activeInstrument.prefix}
                {maxVal.toFixed(activeInstrument.decimals)}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Period Low</span>
              <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {activeInstrument.prefix}
                {minVal.toFixed(activeInstrument.decimals)}
              </p>
            </div>
            <div className="text-right">
              <span className="text-slate-500 dark:text-slate-400">Timeframe</span>
              <p className="font-mono font-semibold text-slate-900 dark:text-white">
                {timeframe} View
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
