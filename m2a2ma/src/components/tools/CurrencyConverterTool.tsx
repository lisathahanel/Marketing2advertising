import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, RefreshCw } from 'lucide-react';
import { convertCurrencyValue } from '../../utils/financeMath';
import {
  fetchLiveRatesSnapshot,
  getInitialRatesSnapshot,
  RatesSnapshot,
} from '../../utils/liveRates';

const QUICK_COMPARE_CODES = ['USD', 'EUR', 'GBP', 'UGX', 'KES', 'NGN', 'ZAR', 'BTC', 'ETH', 'USDT', 'TON'];

function formatConverted(val: number, kind: 'fiat' | 'crypto'): string {
  if (!Number.isFinite(val)) return '0';
  if (kind === 'crypto') {
    if (val >= 100) return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (val >= 1) return val.toLocaleString('en-US', { maximumFractionDigits: 4 });
    return val.toFixed(6);
  }
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toFixed(2);
  return val.toFixed(4);
}

export default function CurrencyConverterTool() {
  const [snapshot, setSnapshot] = useState<RatesSnapshot>(() => getInitialRatesSnapshot());
  const [refreshing, setRefreshing] = useState(false);

  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('UGX');
  const [fromInput, setFromInput] = useState('100');

  const refresh = async (force = false) => {
    setRefreshing(true);
    const data = await fetchLiveRatesSnapshot(force);
    setSnapshot(data);
    setRefreshing(false);
  };

  useEffect(() => {
    refresh(false);
  }, []);

  const fromCurrency = useMemo(
    () => snapshot.currencies.find((c) => c.code === fromCode) ?? snapshot.currencies[0],
    [snapshot, fromCode]
  );
  const toCurrency = useMemo(
    () => snapshot.currencies.find((c) => c.code === toCode) ?? snapshot.currencies[7],
    [snapshot, toCode]
  );

  const numericFrom = Math.max(0, parseFloat(fromInput) || 0);
  const convertedValue = convertCurrencyValue(
    numericFrom,
    fromCurrency.usdPerUnit,
    toCurrency.usdPerUnit
  );

  const [lastEdited, setLastEdited] = useState<'from' | 'to'>('from');
  const [toManualInput, setToManualInput] = useState('');

  const displayedFrom =
    lastEdited === 'from'
      ? fromInput
      : String(
          Number(
            convertCurrencyValue(
              Math.max(0, parseFloat(toManualInput) || 0),
              toCurrency.usdPerUnit,
              fromCurrency.usdPerUnit
            ).toFixed(fromCurrency.kind === 'crypto' ? 6 : 2)
          )
        );

  const displayedTo =
    lastEdited === 'to'
      ? toManualInput
      : String(
          Number(
            convertedValue.toFixed(toCurrency.kind === 'crypto' ? 6 : 2)
          )
        );

  const effectiveBaseAmount = Math.max(0, parseFloat(displayedFrom) || 0);

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
    setLastEdited('from');
    setFromInput(displayedTo || '1');
  };

  const unitRate = convertCurrencyValue(1, fromCurrency.usdPerUnit, toCurrency.usdPerUnit);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Rates:{' '}
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {snapshot.source === 'live'
              ? 'Live Fiat & Crypto Feed'
              : snapshot.source === 'cached'
              ? 'Cached Feed'
              : 'Reference Rates'}
          </span>
          <span className="mx-1.5">·</span>
          <span className="font-mono tabular-nums">
            1 {fromCurrency.code} = {formatConverted(unitRate, toCurrency.kind)} {toCurrency.code}
          </span>
        </p>

        <button
          type="button"
          onClick={() => refresh(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Rates'}</span>
        </button>
      </div>

      {/* Two-way Conversion Panel */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:grid-cols-[1fr_auto_1fr] md:items-end">
        <div className="space-y-2">
          <label htmlFor="conv-from-amt" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            From Amount
          </label>
          <div className="flex gap-2">
            <input
              id="conv-from-amt"
              type="number"
              min="0"
              step="any"
              value={displayedFrom}
              onChange={(e) => {
                setLastEdited('from');
                setFromInput(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <select
              aria-label="From Currency"
              value={fromCode}
              onChange={(e) => setFromCode(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
            >
              <optgroup label="Major Fiat">
                {snapshot.currencies
                  .filter((c) => c.kind === 'fiat' && ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD'].includes(c.code))
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Regional Currencies">
                {snapshot.currencies
                  .filter((c) => c.kind === 'fiat' && !['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD'].includes(c.code))
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Cryptocurrencies">
                {snapshot.currencies
                  .filter((c) => c.kind === 'crypto')
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSwap}
          aria-label="Swap currencies"
          className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        <div className="space-y-2">
          <label htmlFor="conv-to-amt" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Converted To (Two-Way Editable)
          </label>
          <div className="flex gap-2">
            <input
              id="conv-to-amt"
              type="number"
              min="0"
              step="any"
              value={displayedTo}
              onChange={(e) => {
                setLastEdited('to');
                setToManualInput(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-lg font-semibold tabular-nums text-teal-800 dark:text-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <select
              aria-label="To Currency"
              value={toCode}
              onChange={(e) => setToCode(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
            >
              <optgroup label="Regional Currencies">
                {snapshot.currencies
                  .filter((c) => c.kind === 'fiat' && !['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD'].includes(c.code))
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Major Fiat">
                {snapshot.currencies
                  .filter((c) => c.kind === 'fiat' && ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD'].includes(c.code))
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Cryptocurrencies">
                {snapshot.currencies
                  .filter((c) => c.kind === 'crypto')
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">Popular pairs:</span>
        {[
          ['USD', 'UGX'],
          ['USD', 'KES'],
          ['USD', 'NGN'],
          ['EUR', 'USD'],
          ['BTC', 'USD'],
          ['TON', 'USDT'],
        ].map(([a, b]) => (
          <button
            key={`${a}-${b}`}
            type="button"
            onClick={() => {
              setFromCode(a);
              setToCode(b);
              setLastEdited('from');
            }}
            className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {a} → {b}
          </button>
        ))}
      </div>

      {/* Multi-Currency Reference Grid */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Multi-Currency Reference for {effectiveBaseAmount.toLocaleString('en-US')} {fromCurrency.code}
          </h4>
        </div>
        <div className="grid grid-cols-2 divide-y divide-x divide-slate-100 dark:divide-slate-800 sm:grid-cols-3 lg:grid-cols-4">
          {QUICK_COMPARE_CODES.filter((c) => c !== fromCurrency.code).map((code) => {
            const target = snapshot.currencies.find((c) => c.code === code);
            if (!target) return null;
            const val = convertCurrencyValue(
              effectiveBaseAmount,
              fromCurrency.usdPerUnit,
              target.usdPerUnit
            );
            return (
              <div key={code} className="p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {target.code}
                  </span>
                  <span>{target.kind === 'crypto' ? 'Crypto' : 'Fiat'}</span>
                </div>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {target.symbol} {formatConverted(val, target.kind)}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
