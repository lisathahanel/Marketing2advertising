import { useMemo, useState } from 'react';
import { Copy, Check, Trash2 } from 'lucide-react';
import { analyzeText, CaseTransformMode, transformCase } from '../../utils/textAndCode';

function formatReadingTime(seconds: number): string {
  if (seconds === 0) return '0 sec';
  if (seconds < 60) return `${seconds} sec`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins} min`;
}

export default function WordCounterTool() {
  const [text, setText] = useState(
    'Global financial markets move fast across London and New York trading sessions.\n\nUse this workspace to count words, check reading time, and format headlines cleanly.'
  );
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => analyzeText(text), [text]);

  const applyCase = (mode: CaseTransformMode) => {
    setText((prev) => transformCase(prev, mode));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Words', value: stats.words, testId: 'wc-words' },
          { label: 'Characters', value: stats.charsWithSpaces, testId: 'wc-chars' },
          { label: 'No Spaces', value: stats.charsNoSpaces },
          { label: 'Sentences', value: stats.sentences },
          { label: 'Paragraphs', value: stats.paragraphs },
          { label: 'Reading Time', value: formatReadingTime(stats.readingTimeSec) },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
          >
            <span className="block text-xs text-slate-500 dark:text-slate-400">{item.label}</span>
            <span
              data-testid={item.testId}
              className="mt-1 block font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white"
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* Case Converter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { mode: 'upper' as const, label: 'UPPERCASE' },
            { mode: 'lower' as const, label: 'lowercase' },
            { mode: 'title' as const, label: 'Title Case' },
            { mode: 'sentence' as const, label: 'Sentence case' },
            { mode: 'camel' as const, label: 'camelCase' },
            { mode: 'snake' as const, label: 'snake_case' },
            { mode: 'cleanSpaces' as const, label: 'Trim Spaces' },
          ].map((btn) => (
            <button
              key={btn.mode}
              type="button"
              onClick={() => applyCase(btn.mode)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>
          <button
            type="button"
            onClick={() => setText('')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Textarea */}
      <div>
        <label htmlFor="word-counter-textarea" className="sr-only">
          Text Input for Word Counter and Case Converter
        </label>
        <textarea
          id="word-counter-textarea"
          rows={9}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste or type your essay, article, social caption, or notes here..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
      </div>

      {/* Keyword Density & Speaking Time */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div>
          Speaking time (~130 wpm):{' '}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {formatReadingTime(stats.speakingTimeSec)}
          </span>
        </div>
        {stats.topKeywords.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span>Top words:</span>
            {stats.topKeywords.map((kw, idx) => (
              <span key={kw.word} className="font-mono text-slate-700 dark:text-slate-300">
                {idx > 0 && <span className="mr-2 text-slate-400">·</span>}
                {kw.word} ({kw.count})
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
