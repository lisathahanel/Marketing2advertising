import { useMemo, useState } from 'react';
import { calculateDateDuration, calculateExactAge } from '../../utils/textAndCode';

export default function DateCalculatorTool() {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const nextMonthIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  }, []);

  const [tab, setTab] = useState<'duration' | 'age'>('duration');

  // Duration & Working Days
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(nextMonthIso);
  const [holidays, setHolidays] = useState(0);

  // Exact Age
  const [birthDate, setBirthDate] = useState('1998-06-15');

  const durationResult = useMemo(
    () => calculateDateDuration(startDate, endDate, holidays),
    [startDate, endDate, holidays]
  );

  const ageResult = useMemo(() => calculateExactAge(birthDate), [birthDate]);

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        <button
          type="button"
          onClick={() => setTab('duration')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'duration'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Date Duration & Working Days
        </button>
        <button
          type="button"
          onClick={() => setTab('age')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === 'age'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Exact Age Calculator
        </button>
      </div>

      {tab === 'duration' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <label htmlFor="dc-start" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Start Date
              </label>
              <input
                id="dc-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="dc-end" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                End / Deadline Date
              </label>
              <input
                id="dc-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="dc-holidays" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Exclude Public Holidays (Count)
              </label>
              <input
                id="dc-holidays"
                type="number"
                min={0}
                max={60}
                value={holidays}
                onChange={(e) => setHolidays(Math.max(0, Number(e.target.value)))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            {durationResult ? (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Working Days (Mon–Fri)</span>
                    <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                      {durationResult.workingDays}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Total Calendar Days</span>
                    <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {durationResult.calendarDays}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Weekend Days</span>
                    <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      {durationResult.weekendDays}
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-4 text-sm text-slate-600 dark:text-slate-300">
                  Span equals{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {durationResult.weeks} weeks and {durationResult.remainingDays} days
                  </span>
                  {holidays > 0 && ` (minus ${holidays} holiday${holidays > 1 ? 's' : ''})`}.
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Select valid start and end dates.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <label htmlFor="age-birth" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Date of Birth
              </label>
              <input
                id="age-birth"
                type="date"
                max={todayIso}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            {ageResult ? (
              <div className="space-y-5">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Exact Age Today</span>
                  <p className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
                    <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">{ageResult.years}</span> Years,{' '}
                    <span className="font-mono tabular-nums">{ageResult.months}</span> Months,{' '}
                    <span className="font-mono tabular-nums">{ageResult.days}</span> Days
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4 sm:grid-cols-3 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Total Days Lived</span>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                      {ageResult.totalDays.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Born On</span>
                    <p className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-white">
                      {ageResult.birthDayOfWeek}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Next Birthday In</span>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {ageResult.daysUntilNextBirthday} days
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-rose-600">Please enter a birth date in the past.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
