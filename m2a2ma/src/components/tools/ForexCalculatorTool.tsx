import { useMemo, useState } from 'react';
import { calculateForexPosition } from '../../utils/financeMath';

interface PairPreset {
  pair: string;
  pipValuePerStdUsd: number;
  note: string;
}

const PAIR_PRESETS: PairPreset[] = [
  { pair: 'EUR/USD', pipValuePerStdUsd: 10, note: 'Standard $10/pip per 1.00 lot' },
  { pair: 'GBP/USD', pipValuePerStdUsd: 10, note: 'Standard $10/pip per 1.00 lot' },
  { pair: 'AUD/USD', pipValuePerStdUsd: 10, note: 'Standard $10/pip per 1.00 lot' },
  { pair: 'USD/JPY', pipValuePerStdUsd: 6.6, note: 'Approx. $6.60/pip per 1.00 lot at 151.5' },
  { pair: 'GBP/JPY', pipValuePerStdUsd: 6.6, note: 'Approx. $6.60/pip per 1.00 lot' },
  { pair: 'USD/CHF', pipValuePerStdUsd: 11.3, note: 'Approx. $11.30/pip per 1.00 lot' },
  { pair: 'XAU/USD (Gold)', pipValuePerStdUsd: 10, note: '$10/pip (0.10 price move) per 1.00 lot' },
];

export default function ForexCalculatorTool() {
  const [accountBalance, setAccountBalance] = useState(10000);
  const [riskPercent, setRiskPercent] = useState(1);
  const [stopLossPips, setStopLossPips] = useState(25);
  const [takeProfitPips, setTakeProfitPips] = useState(75);
  const [selectedPair, setSelectedPair] = useState('EUR/USD');

  const preset = useMemo(
    () => PAIR_PRESETS.find((p) => p.pair === selectedPair) ?? PAIR_PRESETS[0],
    [selectedPair]
  );

  const result = useMemo(
    () =>
      calculateForexPosition({
        accountBalance,
        riskPercent,
        stopLossPips,
        takeProfitPips,
        pipValuePerStandardLotUsd: preset.pipValuePerStdUsd,
      }),
    [accountBalance, riskPercent, stopLossPips, takeProfitPips, preset]
  );

  const riskBarWidth =
    result.riskAmount + result.potentialProfit > 0
      ? (result.riskAmount / (result.riskAmount + result.potentialProfit)) * 100
      : 50;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      {/* Inputs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <label htmlFor="fx-pair" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Currency Pair / Commodity
          </label>
          <select
            id="fx-pair"
            value={selectedPair}
            onChange={(e) => setSelectedPair(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-medium text-slate-900 dark:text-white"
          >
            {PAIR_PRESETS.map((p) => (
              <option key={p.pair} value={p.pair}>
                {p.pair}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{preset.note}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="fx-balance" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Account Balance (USD)
            </label>
            <input
              id="fx-balance"
              type="number"
              min={0}
              step={100}
              value={accountBalance}
              onChange={(e) => setAccountBalance(Math.max(0, Number(e.target.value)))}
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="fx-risk" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Risk Per Trade (%)
            </label>
            <input
              id="fx-risk"
              type="number"
              min={0.1}
              max={100}
              step={0.25}
              value={riskPercent}
              onChange={(e) => setRiskPercent(Math.max(0, Number(e.target.value)))}
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
            />
            <div className="mt-2 flex gap-1.5">
              {[0.5, 1, 2, 3].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setRiskPercent(pct)}
                  className={`rounded px-2 py-0.5 font-mono text-xs ${
                    riskPercent === pct
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="fx-sl" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Stop Loss (Pips)
            </label>
            <input
              id="fx-sl"
              type="number"
              min={1}
              step={1}
              value={stopLossPips}
              onChange={(e) => setStopLossPips(Math.max(0.1, Number(e.target.value)))}
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="fx-tp" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Take Profit (Pips)
            </label>
            <input
              id="fx-tp"
              type="number"
              min={0}
              step={1}
              value={takeProfitPips}
              onChange={(e) => setTakeProfitPips(Math.max(0, Number(e.target.value)))}
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
            />
            <div className="mt-2 flex gap-1.5">
              {[1, 2, 3, 4].map((rr) => (
                <button
                  key={rr}
                  type="button"
                  onClick={() => setTakeProfitPips(Math.round(stopLossPips * rr))}
                  className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  1:{rr}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between space-y-5">
        <div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Recommended Position Size
          </span>
          <div className="mt-1 flex items-baseline gap-3">
            <span
              data-testid="forex-standard-lots"
              className="font-mono text-4xl font-semibold tabular-nums text-teal-700 dark:text-teal-400"
            >
              {result.standardLots.toFixed(2)}
            </span>
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Standard Lots ({result.units.toLocaleString('en-US')} units)
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Mini Lots (0.10)</span>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                {result.miniLots.toFixed(2)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Micro Lots (0.01)</span>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                {result.microLots.toFixed(1)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Amount at Risk</span>
              <p
                data-testid="forex-risk-amount"
                className="font-mono text-lg font-semibold tabular-nums text-rose-700 dark:text-rose-400"
              >
                ${result.riskAmount.toFixed(2)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Potential Reward</span>
              <p className="font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                ${result.potentialProfit.toFixed(2)}
              </p>
            </div>
          </div>
        </div>

        {/* Risk vs Reward Bar */}
        <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Risk : Reward Ratio
            </span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
              1 : {result.riskRewardRatio.toFixed(2)} (${result.actualPipValue.toFixed(2)} / pip)
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="bg-rose-600 transition-all"
              style={{ width: `${riskBarWidth}%` }}
              title={`Risk: $${result.riskAmount.toFixed(2)}`}
            />
            <div
              className="bg-emerald-600 transition-all"
              style={{ width: `${100 - riskBarWidth}%` }}
              title={`Reward: $${result.potentialProfit.toFixed(2)}`}
            />
          </div>
          <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Stop Loss Risk ({stopLossPips} pips)</span>
            <span>Take Profit Target ({takeProfitPips} pips)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
