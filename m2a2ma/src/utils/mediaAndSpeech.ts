export interface ParsedMediaSource {
  kind: 'youtube' | 'vimeo' | 'audio' | 'video' | 'invalid';
  src: string;
  embedUrl?: string;
  label: string;
}

export interface TranscriptSegment {
  id: string;
  timestampSec: number;
  text: string;
  translatedText?: string;
  sourceLang: string;
  targetLang: string;
}

export const SPEECH_LANGUAGES = [
  { code: 'en-US', short: 'en', label: 'English (US)' },
  { code: 'en-GB', short: 'en', label: 'English (UK)' },
  { code: 'es-ES', short: 'es', label: 'Spanish' },
  { code: 'fr-FR', short: 'fr', label: 'French' },
  { code: 'de-DE', short: 'de', label: 'German' },
  { code: 'pt-PT', short: 'pt', label: 'Portuguese' },
  { code: 'ar-SA', short: 'ar', label: 'Arabic' },
  { code: 'sw-KE', short: 'sw', label: 'Swahili' },
  { code: 'hi-IN', short: 'hi', label: 'Hindi' },
  { code: 'zh-CN', short: 'zh-CN', label: 'Chinese (Simplified)' },
  { code: 'ja-JP', short: 'ja', label: 'Japanese' },
  { code: 'ko-KR', short: 'ko', label: 'Korean' },
  { code: 'it-IT', short: 'it', label: 'Italian' },
  { code: 'ru-RU', short: 'ru', label: 'Russian' },
  { code: 'tr-TR', short: 'tr', label: 'Turkish' },
];

export const TRANSLATE_TARGETS = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'sw', label: 'Swahili' },
  { code: 'ar', label: 'Arabic' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'hi', label: 'Hindi' },
  { code: 'zh-CN', label: 'Chinese' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'it', label: 'Italian' },
  { code: 'ru', label: 'Russian' },
  { code: 'tr', label: 'Turkish' },
];

export function parseMediaLink(rawUrl: string): ParsedMediaSource {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { kind: 'invalid', src: '', label: 'Empty URL' };
  }

  // Block unsafe protocols
  if (/^(javascript|vbscript|data:text\/html):/i.test(trimmed)) {
    return { kind: 'invalid', src: '', label: 'Unsupported URL protocol' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') || trimmed.startsWith('blob:') ? trimmed : `https://${trimmed}`);
  } catch {
    return { kind: 'invalid', src: '', label: 'Invalid media URL' };
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube
  if (host.includes('youtube.com') || host === 'youtu.be') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0] ?? '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] ?? '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] ?? '';
    } else {
      videoId = parsed.searchParams.get('v') ?? '';
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,15}$/.test(videoId)) {
      return {
        kind: 'youtube',
        src: parsed.toString(),
        embedUrl: `https://www.youtube.com/embed/${videoId}?enablejsapi=1&rel=0`,
        label: `YouTube (${videoId})`,
      };
    }
  }

  // Vimeo
  if (host.includes('vimeo.com')) {
    const match = /\/(\d+)/.exec(parsed.pathname);
    if (match) {
      return {
        kind: 'vimeo',
        src: parsed.toString(),
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        label: `Vimeo (${match[1]})`,
      };
    }
  }

  // Direct audio extensions
  if (/\.(mp3|wav|ogg|m4a|aac|flac|opus)(\?.*)?$/i.test(parsed.pathname)) {
    return {
      kind: 'audio',
      src: parsed.toString(),
      label: parsed.pathname.split('/').pop() || 'Audio Stream',
    };
  }

  return {
    kind: 'video',
    src: parsed.toString(),
    label: parsed.pathname.split('/').pop() || parsed.hostname,
  };
}

export function formatClockMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatSrtTimestamp(totalSeconds: number): string {
  const safeMs = Math.max(0, Math.round(totalSeconds * 1000));
  const hours = Math.floor(safeMs / 3600000);
  const mins = Math.floor((safeMs % 3600000) / 60000);
  const secs = Math.floor((safeMs % 60000) / 1000);
  const ms = safeMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function segmentsToSrt(segments: TranscriptSegment[], includeTranslation = false): string {
  return segments
    .map((seg, idx) => {
      const start = formatSrtTimestamp(seg.timestampSec);
      const nextTime = segments[idx + 1]?.timestampSec ?? seg.timestampSec + 4;
      const end = formatSrtTimestamp(Math.max(seg.timestampSec + 1, nextTime));
      const lines = [seg.text];
      if (includeTranslation && seg.translatedText) {
        lines.push(seg.translatedText);
      }
      return `${idx + 1}\n${start} --> ${end}\n${lines.join('\n')}`;
    })
    .join('\n\n');
}

export function segmentsToTxt(segments: TranscriptSegment[], includeTranslation = true): string {
  return segments
    .map((seg) => {
      const stamp = `[${formatClockMmSs(seg.timestampSec)}]`;
      if (includeTranslation && seg.translatedText) {
        return `${stamp} ${seg.text}\n    → ${seg.translatedText}`;
      }
      return `${stamp} ${seg.text}`;
    })
    .join('\n');
}

export async function translateTextFree(
  text: string,
  sourceShort: string,
  targetShort: string
): Promise<{ translated: string; via: 'free-api' | 'same-lang' | 'offline' }> {
  const clean = text.trim();
  if (!clean) return { translated: '', via: 'same-lang' };
  if (sourceShort === targetShort) {
    return { translated: clean, via: 'same-lang' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sourceShort
    )}&tl=${encodeURIComponent(targetShort)}&dt=t&q=${encodeURIComponent(clean.slice(0, 800))}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const json = (await res.json()) as unknown;
      if (Array.isArray(json) && Array.isArray(json[0])) {
        const translated = (json[0] as unknown[])
          .map((chunk) => (Array.isArray(chunk) && typeof chunk[0] === 'string' ? chunk[0] : ''))
          .join('')
          .trim();
        if (translated) {
          return { translated, via: 'free-api' };
        }
      }
    }
  } catch {
    // network unavailable
  } finally {
    clearTimeout(timer);
  }

  return {
    translated: `[${targetShort.toUpperCase()} offline] ${clean}`,
    via: 'offline',
  };
}
