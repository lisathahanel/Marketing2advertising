import { useMemo, useState } from 'react';
import { calculateCompoundInterest, calculateLoan } from '../../utils/financeMath';

export default function LoanCompoundTool() {
  const [mode, setMode] = useState<'loan' | 'compound'>('loan');

  // Loan state
  const [principal, setPrincipal] = useState(150000);
  const [loanRate, setLoanRate] = useState(7.5);
  const [loanYears, setLoanYears] = useState(15);

  // Compound interest state
  const [initialDeposit, setInitialDeposit] = useState(5000);
  const [monthlyContribution, setMonthlyContribution] = useState(300);
  const [annualReturn, setAnnualReturn] = useState(10);
  const [compYears, setCompYears] = useState(15);
  const [compFreq, setCompFreq] = useState(12);

  const loanRes = useMemo(
    () => calculateLoan(principal, loanRate, loanYears * 12),
    [principal, loanRate, loanYears]
  );

  const compRes = useMemo(
    () =>
      calculateCompoundInterest(
        initialDeposit,
        monthlyContribution,
        annualReturn,
        compYears,
        compFreq
      ),
    [initialDeposit, monthlyContribution, annualReturn, compYears, compFreq]
  );

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        <button
          type="button"
          onClick={() => setMode('loan')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            mode === 'loan'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Loan & Mortgage Amortization
        </button>
        <button
          type="button"
          onClick={() => setMode('compound')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            mode === 'compound'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Compound Interest & Savings Growth
        </button>
      </div>

      {mode === 'loan' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <label htmlFor="loan-principal" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Loan Amount ($)
                </label>
                <input
                  id="loan-principal"
                  type="number"
                  min={0}
                  step={1000}
                  value={principal}
                  onChange={(e) => setPrincipal(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="loan-rate" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Annual Interest Rate (%)
                </label>
                <input
                  id="loan-rate"
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={loanRate}
                  onChange={(e) => setLoanRate(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="loan-years" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Loan Term (Years)
                </label>
                <input
                  id="loan-years"
                  type="number"
                  min={1}
                  max={40}
                  value={loanYears}
                  onChange={(e) => setLoanYears(Math.max(1, Math.min(40, Number(e.target.value))))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Monthly Repayment</span>
                  <p
                    data-testid="loan-monthly-payment"
                    className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-400"
                  >
                    ${loanRes.monthlyPayment.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Total Interest Paid</span>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    ${loanRes.totalInterest.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Total Cost of Loan</span>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                    ${loanRes.totalPayment.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              {/* Principal vs Interest Visual Breakdown Bar */}
              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-700 dark:text-slate-300">
                    Principal ({loanRes.principalPercentage.toFixed(1)}%)
                  </span>
                  <span className="text-amber-700 dark:text-amber-400">
                    Total Interest ({loanRes.interestPercentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="bg-teal-700 dark:bg-teal-500"
                    style={{ width: `${loanRes.principalPercentage}%` }}
                  />
                  <div
                    className="bg-amber-500"
                    style={{ width: `${loanRes.interestPercentage}%` }}
                  />
                </div>
              </div>

              {/* Yearly Amortization Table */}
              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2 font-medium">Year</th>
                      <th className="px-3 py-2 font-medium text-right">Principal Paid</th>
                      <th className="px-3 py-2 font-medium text-right">Interest Paid</th>
                      <th className="px-3 py-2 font-medium text-right">Remaining Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {loanRes.yearlySchedule.map((row) => (
                      <tr key={row.year} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">Yr {row.year}</td>
                        <td className="px-3 py-2 text-right text-slate-900 dark:text-white">
                          ${row.principalPaid.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-400">
                          ${row.interestPaid.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-300">
                          ${row.endingBalance.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <label htmlFor="comp-init" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Initial Deposit ($)
              </label>
              <input
                id="comp-init"
                type="number"
                min={0}
                value={initialDeposit}
                onChange={(e) => setInitialDeposit(Math.max(0, Number(e.target.value)))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="comp-monthly" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Monthly Contribution ($)
              </label>
              <input
                id="comp-monthly"
                type="number"
                min={0}
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(Math.max(0, Number(e.target.value)))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="comp-rate" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Annual Return (%)
                </label>
                <input
                  id="comp-rate"
                  type="number"
                  min={0}
                  step={0.5}
                  value={annualReturn}
                  onChange={(e) => setAnnualReturn(Math.max(0, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="comp-years" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Horizon (Years)
                </label>
                <input
                  id="comp-years"
                  type="number"
                  min={1}
                  max={50}
                  value={compYears}
                  onChange={(e) => setCompYears(Math.max(1, Math.min(50, Number(e.target.value))))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label htmlFor="comp-freq" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Compounding Frequency
              </label>
              <select
                id="comp-freq"
                value={compFreq}
                onChange={(e) => setCompFreq(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value={12}>Monthly (12/yr)</option>
                <option value={4}>Quarterly (4/yr)</option>
                <option value={1}>Annually (1/yr)</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Projected Balance</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  ${compRes.finalBalance.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Your Contributions</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  ${compRes.totalContributions.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Compound Interest</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  ${compRes.totalInterest.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </p>
              </div>
            </div>

            {/* Visual Breakdown Bar */}
            <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-slate-700 dark:text-slate-300">
                  Deposits ({compRes.contributionPct.toFixed(1)}%)
                </span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  Growth Earned ({compRes.interestPct.toFixed(1)}%)
                </span>
              </div>
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="bg-slate-700 dark:bg-slate-500"
                  style={{ width: `${compRes.contributionPct}%` }}
                />
                <div
                  className="bg-emerald-600"
                  style={{ width: `${compRes.interestPct}%` }}
                />
              </div>
            </div>

            {/* Yearly Stacked Bar Chart */}
            <div className="pt-2">
              <div className="flex items-end gap-1.5 h-44 border-b border-slate-200 dark:border-slate-800 pb-1">
                {compRes.yearlyPoints.map((pt) => {
                  const maxB = Math.max(1, compRes.finalBalance);
                  const totalH = (pt.balance / maxB) * 100;
                  const contribH = (pt.totalContributions / pt.balance) * 100;
                  return (
                    <div
                      key={pt.year}
                      className="flex-1 flex flex-col justify-end h-full group"
                      title={`Year ${pt.year}: $${pt.balance.toLocaleString('en-US', { maximumFractionDigits: 0 })}`}
                    >
                      <div
                        className="w-full rounded-t-sm overflow-hidden flex flex-col justify-end"
                        style={{ height: `${Math.max(4, totalH)}%` }}
                      >
                        <div
                          className="w-full bg-emerald-600"
                          style={{ height: `${100 - contribH}%` }}
                        />
                        <div
                          className="w-full bg-slate-700 dark:bg-slate-500"
                          style={{ height: `${contribH}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                <span>Year 1</span>
                <span>Year {Math.ceil(compYears / 2)}</span>
                <span>Year {compYears}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
