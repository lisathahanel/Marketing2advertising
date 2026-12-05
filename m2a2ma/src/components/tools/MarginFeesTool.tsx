import { useMemo, useState } from 'react';
import { calculateBusinessMargin, calculateTransferFee } from '../../utils/financeMath';

interface ProviderPreset {
  id: string;
  label: string;
  currency: string;
  sendPct: number;
  sendFlat: number;
  withdrawPct: number;
  withdrawFlat: number;
  excisePct: number;
}

const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: 'momo-ug', label: 'MTN MoMo / Airtel Money (Uganda UGX)', currency: 'UGX', sendPct: 0.5, sendFlat: 500, withdrawPct: 1.5, withdrawFlat: 800, excisePct: 0 },
  { id: 'mpesa-ke', label: 'M-Pesa (Kenya KES)', currency: 'KES', sendPct: 0.7, sendFlat: 15, withdrawPct: 1.2, withdrawFlat: 30, excisePct: 15 },
  { id: 'bank-ng', label: 'OPay / Bank Transfer (Nigeria NGN)', currency: 'NGN', sendPct: 0.1, sendFlat: 25, withdrawPct: 0.8, withdrawFlat: 50, excisePct: 7.5 },
  { id: 'custom', label: 'Custom Bank / Card / Wallet Fee', currency: 'USD', sendPct: 2.9, sendFlat: 0.3, withdrawPct: 1.5, withdrawFlat: 1, excisePct: 0 },
];

export default function MarginFeesTool() {
  const [tab, setTab] = useState<'margin' | 'fees'>('margin');

  // Profit Margin state
  const [costPrice, setCostPrice] = useState(60);
  const [sellingPrice, setSellingPrice] = useState(100);
  const [discountPct, setDiscountPct] = useState(0);
  const [vatPct, setVatPct] = useState(18);

  // Mobile Money & Transfer Fee state
  const [providerId, setProviderId] = useState('momo-ug');
  const [txType, setTxType] = useState<'send' | 'withdraw'>('withdraw');
  const [transferAmount, setTransferAmount] = useState(250000);
  const [customPct, setCustomPct] = useState(1.5);
  const [customFlat, setCustomFlat] = useState(500);
  const [senderAbsorbs, setSenderAbsorbs] = useState(true);

  const activeProvider = useMemo(
    () => PROVIDER_PRESETS.find((p) => p.id === providerId) ?? PROVIDER_PRESETS[0],
    [providerId]
  );

  const appliedPct =
    providerId === 'custom'
      ? customPct
      : txType === 'send'
      ? activeProvider.sendPct
      : activeProvider.withdrawPct;

  const appliedFlat =
    providerId === 'custom'
      ? customFlat
      : txType === 'send'
      ? activeProvider.sendFlat
      : activeProvider.withdrawFlat;

  const marginResult = useMemo(
    () => calculateBusinessMargin(costPrice, sellingPrice, discountPct, vatPct),
    [costPrice, sellingPrice, discountPct, vatPct]
  );

  const feeResult = useMemo(
    () =>
      calculateTransferFee(
        transferAmount,
        appliedPct,
        appliedFlat,
        activeProvider.excisePct,
        senderAbsorbs
      ),
    [transferAmount, appliedPct, appliedFlat, activeProvider.excisePct, senderAbsorbs]
  );

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        <button
          type="button"
          onClick={() => setTab('margin')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'margin'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Profit Margin, Discount & VAT
        </button>
        <button
          type="button"
          onClick={() => setTab('fees')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'fees'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Mobile Money & Transfer Fees
        </button>
      </div>

      {tab === 'margin' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="m-cost" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Unit Cost Price
                </label>
                <input
                  id="m-cost"
                  type="number"
                  min={0}
                  step="any"
                  value={costPrice}
                  onChange={(e) => setCostPrice(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="m-sell" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Selling Price (Excl. Tax)
                </label>
                <input
                  id="m-sell"
                  type="number"
                  min={0}
                  step="any"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="m-disc" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Customer Discount (%)
                </label>
                <input
                  id="m-disc"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Math.max(0, Math.min(100, Number(e.target.value))))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="m-vat" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  VAT / Sales Tax (%)
                </label>
                <input
                  id="m-vat"
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={vatPct}
                  onChange={(e) => setVatPct(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Net Gross Profit</span>
                <p
                  className={`mt-1 font-mono text-3xl font-semibold tabular-nums ${
                    marginResult.grossProfit >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {marginResult.grossProfit.toFixed(2)}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Profit Margin / Markup</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {marginResult.marginPercent.toFixed(1)}%{' '}
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                    ({marginResult.markupPercent.toFixed(1)}% markup)
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">After Discount</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {marginResult.discountedPrice.toFixed(2)}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">VAT / Tax</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {marginResult.taxAmount.toFixed(2)}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Invoice Total</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  {marginResult.finalCustomerPrice.toFixed(2)}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <label htmlFor="fee-provider" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Network / Bank Preset
              </label>
              <select
                id="fee-provider"
                value={providerId}
                onChange={(e) => setProviderId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {PROVIDER_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="fee-amt" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Transfer Amount ({activeProvider.currency})
                </label>
                <input
                  id="fee-amt"
                  type="number"
                  min={0}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Transaction Type
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setTxType('send')}
                    className={`rounded py-1.5 text-xs font-medium ${
                      txType === 'send'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Send
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxType('withdraw')}
                    className={`rounded py-1.5 text-xs font-medium ${
                      txType === 'withdraw'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Withdraw
                  </button>
                </div>
              </div>
            </div>

            {providerId === 'custom' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="fee-cpct" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Percentage Fee (%)
                  </label>
                  <input
                    id="fee-cpct"
                    type="number"
                    min={0}
                    step={0.1}
                    value={customPct}
                    onChange={(e) => setCustomPct(Math.max(0, Number(e.target.value)))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="fee-cflat" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Flat Base Fee
                  </label>
                  <input
                    id="fee-cflat"
                    type="number"
                    min={0}
                    step={0.1}
                    value={customFlat}
                    onChange={(e) => setCustomFlat(Math.max(0, Number(e.target.value)))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={senderAbsorbs}
                onChange={(e) => setSenderAbsorbs(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>Sender pays fee on top (recipient receives full amount)</span>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Total Deducted</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {activeProvider.currency}{' '}
                  {feeResult.totalDeducted.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Net Received</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {activeProvider.currency}{' '}
                  {feeResult.netReceived.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Provider Fee</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {feeResult.feeAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Tax / Excise</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {feeResult.taxOnFee.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Effective Cost</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                  {feeResult.effectiveFeePct.toFixed(2)}%
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
