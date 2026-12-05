export interface TextAnalysisResult {
  words: number;
  charsWithSpaces: number;
  charsNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingTimeSec: number;
  speakingTimeSec: number;
  topKeywords: Array<{ word: string; count: number }>;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'are', 'from', 'have',
  'was', 'were', 'been', 'will', 'your', 'not', 'but', 'can', 'all', 'into',
  'about', 'more', 'when', 'they', 'their', 'what', 'there', 'which', 'has',
]);

export function analyzeText(text: string): TextAnalysisResult {
  const trimmed = text.trim();
  const wordsArr = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const words = wordsArr.length;
  const charsWithSpaces = text.length;
  const charsNoSpaces = text.replace(/\s/g, '').length;
  const sentences = trimmed
    ? trimmed.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().length > 0).length
    : 0;
  const paragraphs = trimmed
    ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
    : 0;

  const readingTimeSec = words > 0 ? Math.max(1, Math.round((words / 225) * 60)) : 0;
  const speakingTimeSec = words > 0 ? Math.max(1, Math.round((words / 130) * 60)) : 0;

  const freq = new Map<string, number>();
  for (const raw of wordsArr) {
    const clean = raw.toLowerCase().replace(/[^a-z0-9'-]/g, '');
    if (clean.length >= 3 && !STOP_WORDS.has(clean)) {
      freq.set(clean, (freq.get(clean) ?? 0) + 1);
    }
  }
  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));

  return {
    words,
    charsWithSpaces,
    charsNoSpaces,
    sentences,
    paragraphs,
    readingTimeSec,
    speakingTimeSec,
    topKeywords,
  };
}

export type CaseTransformMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'snake'
  | 'cleanSpaces';

const SMALL_TITLE_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet']);

export function transformCase(text: string, mode: CaseTransformMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title': {
      const words = text.toLowerCase().split(/(\s+)/);
      const nonSpaceIndices = words
        .map((w, idx) => (/\S/.test(w) ? idx : -1))
        .filter((i) => i !== -1);
      const firstIdx = nonSpaceIndices[0] ?? -1;
      const lastIdx = nonSpaceIndices[nonSpaceIndices.length - 1] ?? -1;

      return words
        .map((w, idx) => {
          if (!/\S/.test(w)) return w;
          if (idx !== firstIdx && idx !== lastIdx && SMALL_TITLE_WORDS.has(w)) {
            return w;
          }
          return w.charAt(0).toUpperCase() + w.slice(1);
        })
        .join('');
    }
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) => m.toUpperCase());
    case 'camel': {
      const parts = text
        .trim()
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      return parts
        .map((p, i) => (i === 0 ? p : p.charAt(0).toUpperCase() + p.slice(1)))
        .join('');
    }
    case 'snake':
      return text
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    case 'cleanSpaces':
      return text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
}

export interface PasswordStrengthInfo {
  entropyBits: number;
  label: 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  crackTimeLabel: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) {
    return { entropyBits: 0, label: 'Weak', crackTimeLabel: 'Instant' };
  }
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 32;
  pool = Math.max(pool, 10);

  const entropyBits = Math.round(password.length * Math.log2(pool));
  let label: PasswordStrengthInfo['label'] = 'Weak';
  let crackTimeLabel = 'Seconds';

  if (entropyBits >= 90) {
    label = 'Very Strong';
    crackTimeLabel = 'Centuries+';
  } else if (entropyBits >= 65) {
    label = 'Strong';
    crackTimeLabel = 'Years to Decades';
  } else if (entropyBits >= 45) {
    label = 'Fair';
    crackTimeLabel = 'Days to Months';
  } else if (entropyBits >= 28) {
    label = 'Weak';
    crackTimeLabel = 'Minutes to Hours';
  }

  return { entropyBits, label, crackTimeLabel };
}

export interface ExactAgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  birthDayOfWeek: string;
  daysUntilNextBirthday: number;
}

export function calculateExactAge(birthIso: string, refDate = new Date()): ExactAgeResult | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthIso);
  if (!match) return null;
  const by = Number(match[1]);
  const bm = Number(match[2]) - 1;
  const bd = Number(match[3]);
  const birth = new Date(by, bm, bd);
  const ref = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());

  if (Number.isNaN(birth.getTime()) || birth > ref) return null;

  let years = ref.getFullYear() - birth.getFullYear();
  let months = ref.getMonth() - birth.getMonth();
  let days = ref.getDate() - birth.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(ref.getFullYear(), ref.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const totalDays = Math.round((ref.getTime() - birth.getTime()) / 86400000);
  const totalWeeks = Math.floor(totalDays / 7);
  const birthDayOfWeek = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(birth);

  let nextBirthday = new Date(ref.getFullYear(), bm, bd);
  if (nextBirthday < ref) {
    nextBirthday = new Date(ref.getFullYear() + 1, bm, bd);
  }
  const daysUntilNextBirthday = Math.round((nextBirthday.getTime() - ref.getTime()) / 86400000);

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    birthDayOfWeek,
    daysUntilNextBirthday,
  };
}

export interface DateDurationResult {
  calendarDays: number;
  workingDays: number;
  weekendDays: number;
  weeks: number;
  remainingDays: number;
}

export function calculateDateDuration(
  startIso: string,
  endIso: string,
  holidaysCount = 0
): DateDurationResult | null {
  const sMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startIso);
  const eMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endIso);
  if (!sMatch || !eMatch) return null;

  const start = new Date(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
  const end = new Date(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]));

  const from = start <= end ? start : end;
  const to = start <= end ? end : start;

  const calendarDays = Math.round((to.getTime() - from.getTime()) / 86400000);
  let weekdays = 0;
  let weekendDays = 0;

  const cursor = new Date(from.getTime());
  while (cursor < to) {
    const day = cursor.getDay();
    if (day === 0 || day === 6) {
      weekendDays += 1;
    } else {
      weekdays += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  const workingDays = Math.max(0, weekdays - Math.max(0, Math.floor(holidaysCount)));

  return {
    calendarDays,
    workingDays,
    weekendDays,
    weeks: Math.floor(calendarDays / 7),
    remainingDays: calendarDays % 7,
  };
}

export function minifyCode(
  source: string,
  lang: 'html' | 'css' | 'js'
): { minified: string; originalBytes: number; minifiedBytes: number; savingsPct: number } {
  const originalBytes = new TextEncoder().encode(source).length;
  let minified = source;

  if (lang === 'html') {
    minified = source
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  } else if (lang === 'css') {
    minified = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s*([{}:;,>+~])\s*/g, '$1')
      .replace(/;}/g, '}')
      .replace(/\s{2,}/g, ' ')
      .trim();
  } else {
    // Safe JS comment & whitespace minification preserving string literals
    const tokens: string[] = [];
    const regex = /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(source)) !== null) {
      if (match.index > lastIdx) {
        tokens.push(compressJsFragment(source.slice(lastIdx, match.index)));
      }
      if (match[1]) {
        tokens.push(match[1]); // keep string literal intact
      }
      lastIdx = regex.lastIndex;
    }
    if (lastIdx < source.length) {
      tokens.push(compressJsFragment(source.slice(lastIdx)));
    }
    minified = tokens.join('').trim();
  }

  const minifiedBytes = new TextEncoder().encode(minified).length;
  const savingsPct =
    originalBytes > 0 ? ((originalBytes - minifiedBytes) / originalBytes) * 100 : 0;

  return { minified, originalBytes, minifiedBytes, savingsPct };
}

function compressJsFragment(frag: string): string {
  return frag
    .replace(/\s+/g, ' ')
    .replace(/\s*([=+\-*/<>!&|?:,;{}()[\]])\s*/g, '$1')
    .replace(/\b(return|const|let|var|function|if|else|for|while|export|import|from|new|typeof|await|async)\s*([a-zA-Z0-9_${(])/g, '$1 $2');
}
