import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatClockMmSs,
  formatSrtTimestamp,
  parseMediaLink,
  segmentsToSrt,
  segmentsToTxt,
} from './mediaAndSpeech';

test('parseMediaLink parses YouTube, Vimeo, direct audio, direct video, and rejects unsafe URLs', () => {
  const yt = parseMediaLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt.kind, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ?enablejsapi=1&rel=0');

  const ytShort = parseMediaLink('https://youtu.be/abc123XYZ');
  assert.equal(ytShort.kind, 'youtube');

  const vimeo = parseMediaLink('https://vimeo.com/76979871');
  assert.equal(vimeo.kind, 'vimeo');
  assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/76979871');

  const mp3 = parseMediaLink('https://example.com/podcast/episode1.mp3');
  assert.equal(mp3.kind, 'audio');

  const mp4 = parseMediaLink('https://example.com/videos/clip.mp4');
  assert.equal(mp4.kind, 'video');

  const unsafe = parseMediaLink('javascript:alert(1)');
  assert.equal(unsafe.kind, 'invalid');
});

test('SRT and TXT formatters generate valid cue timings and text lines', () => {
  assert.equal(formatClockMmSs(75), '01:15');
  assert.equal(formatSrtTimestamp(65.5), '00:01:05,500');

  const segs = [
    {
      id: '1',
      timestampSec: 0,
      text: 'Hello everyone',
      translatedText: 'Hola a todos',
      sourceLang: 'en',
      targetLang: 'es',
    },
    {
      id: '2',
      timestampSec: 5,
      text: 'Welcome to the session',
      translatedText: 'Bienvenidos a la sesión',
      sourceLang: 'en',
      targetLang: 'es',
    },
  ];

  const srt = segmentsToSrt(segs, true);
  assert.ok(srt.includes('00:00:00,000 --> 00:00:05,000'));
  assert.ok(srt.includes('Hola a todos'));

  const txt = segmentsToTxt(segs, true);
  assert.ok(txt.includes('[00:00] Hello everyone'));
  assert.ok(txt.includes('→ Hola a todos'));
});
