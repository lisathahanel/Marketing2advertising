import { useCallback, useMemo, useState } from 'react';
import { Copy, Check, RefreshCw } from 'lucide-react';
import { evaluatePasswordStrength } from '../../utils/textAndCode';

const WORDS_LIST = [
  'amber', 'anchor', 'atlas', 'beacon', 'breeze', 'cedar', 'cinder', 'cobalt',
  'comet', 'copper', 'coral', 'crest', 'delta', 'drift', 'ember', 'falcon',
  'flint', 'forest', 'glacier', 'granite', 'harbor', 'horizon', 'ivory', 'jasper',
  'kestrel', 'lantern', 'linen', 'maple', 'marble', 'meadow', 'meridian', 'nectar',
  'noble', 'obsidian', 'olive', 'orbit', 'pebble', 'phoenix', 'pine', 'plume',
  'prism', 'quartz', 'raven', 'ridge', 'ripple', 'river', 'saffron', 'silver',
  'solstice', 'spruce', 'summit', 'timber', 'topaz', 'valley', 'velvet', 'zenith',
];

function secureRandomIndex(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

export default function PasswordGeneratorTool() {
  const [mode, setMode] = useState<'password' | 'pin' | 'passphrase'>('password');
  const [length, setLength] = useState(16);
  const [pinDigits, setPinDigits] = useState(6);
  const [wordCount, setWordCount] = useState(4);
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useSymbols, setUseSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(true);
  const [copiedMain, setCopiedMain] = useState(false);

  const buildOne = useCallback((): string => {
    if (mode === 'pin') {
      let out = '';
      for (let i = 0; i < pinDigits; i++) {
        out += String(secureRandomIndex(10));
      }
      return out;
    }

    if (mode === 'passphrase') {
      const words: string[] = [];
      for (let i = 0; i < wordCount; i++) {
        const w = WORDS_LIST[secureRandomIndex(WORDS_LIST.length)];
        words.push(w.charAt(0).toUpperCase() + w.slice(1));
      }
      return `${words.join('-')}-${secureRandomIndex(90) + 10}`;
    }

    let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let lower = 'abcdefghijklmnopqrstuvwxyz';
    let nums = '0123456789';
    const syms = '!@#$%^&*()-_=+[]{}';

    if (excludeAmbiguous) {
      upper = upper.replace(/[IO]/g, '');
      lower = lower.replace(/[lo]/g, '');
      nums = nums.replace(/[01]/g, '');
    }

    let charset = '';
    if (useUpper) charset += upper;
    if (useLower) charset += lower;
    if (useNumbers) charset += nums;
    if (useSymbols) charset += syms;
    if (!charset) charset = lower + nums;

    let result = '';
    for (let i = 0; i < length; i++) {
      result += charset[secureRandomIndex(charset.length)];
    }
    return result;
  }, [mode, length, pinDigits, wordCount, useUpper, useLower, useNumbers, useSymbols, excludeAmbiguous]);

  const [generated, setGenerated] = useState<string>(() => buildOne());
  const [batch, setBatch] = useState<string[]>([]);

  const regenerate = () => {
    setGenerated(buildOne());
    setCopiedMain(false);
  };

  const generateBatch = () => {
    const list: string[] = [];
    for (let i = 0; i < 4; i++) list.push(buildOne());
    setBatch(list);
  };

  const strength = useMemo(() => evaluatePasswordStrength(generated), [generated]);

  const copyValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedMain(true);
      setTimeout(() => setCopiedMain(false), 1600);
    } catch {
      // ignore
    }
  };

  const strengthBarPct = Math.min(100, Math.round((strength.entropyBits / 110) * 100));
  const strengthColorClass =
    strength.label === 'Very Strong'
      ? 'bg-emerald-600'
      : strength.label === 'Strong'
      ? 'bg-teal-600'
      : strength.label === 'Fair'
      ? 'bg-amber-500'
      : 'bg-rose-600';

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        {[
          { id: 'password' as const, label: 'Strong Password' },
          { id: 'pin' as const, label: 'Numeric PIN' },
          { id: 'passphrase' as const, label: 'Readable Passphrase' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setMode(item.id);
              setTimeout(() => setGenerated(buildOne()), 0);
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === item.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Output Box */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3.5">
          <span
            data-testid="generated-password"
            className="break-all font-mono text-xl font-semibold tracking-wide text-slate-900 dark:text-white"
          >
            {generated}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={regenerate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Generate</span>
            </button>
            <button
              type="button"
              onClick={() => copyValue(generated)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              {copiedMain ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedMain ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Strength & Entropy */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Strength: {strength.label}
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {strength.entropyBits} bits entropy · Est. crack time: {strength.crackTimeLabel}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full transition-all ${strengthColorClass}`}
              style={{ width: `${strengthBarPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        {mode === 'password' && (
          <>
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                <label htmlFor="pw-len">Password Length</label>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{length} chars</span>
              </div>
              <input
                id="pw-len"
                type="range"
                min={8}
                max={64}
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-sm">
              {[
                { label: 'Uppercase (A-Z)', checked: useUpper, set: setUseUpper },
                { label: 'Lowercase (a-z)', checked: useLower, set: setUseLower },
                { label: 'Numbers (0-9)', checked: useNumbers, set: setUseNumbers },
                { label: 'Symbols (!@#$)', checked: useSymbols, set: setUseSymbols },
                { label: 'No Ambiguous (0O1lI)', checked: excludeAmbiguous, set: setExcludeAmbiguous },
              ].map((opt) => (
                <label key={opt.label} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opt.checked}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </>
        )}

        {mode === 'pin' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">PIN Digits:</span>
            {[4, 6, 8, 12].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPinDigits(d)}
                className={`rounded-md px-3 py-1.5 font-mono text-xs font-semibold ${
                  pinDigits === d
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {d} Digits
              </button>
            ))}
          </div>
        )}

        {mode === 'passphrase' && (
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <label htmlFor="pw-words">Words Count</label>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">{wordCount} words</span>
            </div>
            <input
              id="pw-words"
              type="range"
              min={3}
              max={8}
              value={wordCount}
              onChange={(e) => setWordCount(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700"
            />
          </div>
        )}

        <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
          <button
            type="button"
            onClick={generateBatch}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Generate 4 Alternatives
          </button>

          {batch.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {batch.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                >
                  <span className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                    {item}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(item)}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline shrink-0"
                  >
                    Copy
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
