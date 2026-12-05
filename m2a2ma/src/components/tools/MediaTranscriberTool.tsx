import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Languages,
  Link2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorSpeaker,
  Pause,
  Play,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useMediaTranscriber } from '../../context/MediaTranscriberContext';
import { downloadBlob } from '../../utils/download';
import {
  formatClockMmSs,
  segmentsToSrt,
  segmentsToTxt,
  SPEECH_LANGUAGES,
  TRANSLATE_TARGETS,
} from '../../utils/mediaAndSpeech';

interface MediaTranscriberToolProps {
  isActive: boolean;
  onOpenFull: () => void;
}

const SAMPLE_LINKS = [
  {
    label: 'Sample MP4 Video',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  },
  {
    label: 'Sample MP3 Audio',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  },
  {
    label: 'YouTube Demo Link',
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  },
];

export default function MediaTranscriberTool({ isActive, onOpenFull }: MediaTranscriberToolProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    mediaRef,
    urlInput,
    setUrlInput,
    activeSource,
    loadUrl,
    loadLocalFile,
    clearMedia,
    isPlaying,
    setIsPlaying,
    currentTimeSec,
    setCurrentTimeSec,
    durationSec,
    setDurationSec,
    togglePlayPause,
    speechSupported,
    isListening,
    startListening,
    stopListening,
    interimText,
    speechError,
    sourceLang,
    setSourceLang,
    tabAudioActive,
    tabAudioLevel,
    startTabAudioCapture,
    stopTabAudioCapture,
    targetLang,
    setTargetLang,
    autoTranslate,
    setAutoTranslate,
    translateAllExisting,
    segments,
    addTranscriptText,
    clearTranscript,
    runVoiceDemo,
    ttsSupported,
    voices,
    selectedVoiceUri,
    setSelectedVoiceUri,
    ttsRate,
    setTtsRate,
    ttsPitch,
    setTtsPitch,
    autoSpeakTranslation,
    setAutoSpeakTranslation,
    isSpeaking,
    speakText,
    stopSpeaking,
    backgroundPinned,
    setBackgroundPinned,
    dockMinimized,
    setDockMinimized,
  } = useMediaTranscriber();

  const [manualDraft, setManualDraft] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);

  const hasBackgroundActivity = Boolean(
    activeSource || isListening || tabAudioActive || backgroundPinned
  );
  const showFloatingDock = !isActive && hasBackgroundActivity;
  const latestSegment = segments[segments.length - 1];

  const handleManualAdd = async (speakAfter: boolean) => {
    const clean = manualDraft.trim();
    if (!clean) return;
    setManualDraft('');
    await addTranscriptText(clean);
    if (speakAfter) {
      speakText(clean, sourceLang.split('-')[0]);
    }
  };

  const handleCopyAll = async () => {
    const content = segmentsToTxt(segments, true);
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSpeakAllTranslations = () => {
    const joined = segments
      .map((s) => s.translatedText || s.text)
      .filter(Boolean)
      .join('. ');
    if (joined) speakText(joined, targetLang);
  };

  const handleCloseBackgroundDock = () => {
    stopListening();
    stopTabAudioCapture();
    stopSpeaking();
    clearMedia();
    setBackgroundPinned(false);
  };

  // Wrapper styling switches between full workspace and compact floating background dock
  const rootClassName = isActive
    ? 'space-y-4'
    : showFloatingDock
      ? 'fixed bottom-3 right-3 z-40 w-[min(calc(100vw-1.5rem),21.5rem)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur shadow-xl p-3 space-y-2'
      : 'hidden';

  // Persistent media slot class so <video> and <iframe> NEVER unmount when switching tabs
  const mediaContainerClassName = isActive
    ? activeSource
      ? 'relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950'
      : 'hidden'
    : showFloatingDock && !dockMinimized && activeSource
      ? 'relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950'
      : 'h-0 w-0 overflow-hidden opacity-0 pointer-events-none';

  return (
    <div className={rootClassName} data-testid="media-transcriber-root">
      {/* Compact Floating Background Dock Header & Controls (shown ONLY when browsing other tools) */}
      {showFloatingDock && (
        <div data-testid="background-media-dock" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Background Media & Voice
              </p>
              <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
                {activeSource
                  ? activeSource.label
                  : isListening
                    ? 'Listening via Microphone'
                    : 'Background Stand-by'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setDockMinimized(!dockMinimized)}
                aria-label={dockMinimized ? 'Show mini video' : 'Audio-only compact dock'}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {dockMinimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onOpenFull}
                data-testid="dock-open-player-btn"
                className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Open Player</span>
              </button>
              <button
                type="button"
                onClick={handleCloseBackgroundDock}
                aria-label="Stop and close background player"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeSource && (activeSource.kind === 'video' || activeSource.kind === 'audio') && (
              <button
                type="button"
                onClick={togglePlayPause}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                isListening
                  ? 'bg-rose-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {isListening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
              <span>{isListening ? 'Stop Mic' : 'Listen'}</span>
            </button>
            {latestSegment && (
              <button
                type="button"
                onClick={() =>
                  speakText(latestSegment.translatedText || latestSegment.text, targetLang)
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Volume2 className="h-3 w-3" />
                <span>Speak</span>
              </button>
            )}
            <span className="ml-auto font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {segments.length} lines
            </span>
          </div>

          {(interimText || latestSegment) && (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs">
              <p className="line-clamp-1 text-slate-700 dark:text-slate-200">
                {interimText || latestSegment?.text}
              </p>
              {latestSegment?.translatedText && !interimText && (
                <p className="line-clamp-1 text-teal-700 dark:text-teal-400 mt-0.5">
                  {latestSegment.translatedText}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Full Tool Header & Link Loader (hidden when in background dock) */}
      <div
        className={
          isActive
            ? 'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3'
            : 'hidden'
        }
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="media-link-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Video or Audio Link (YouTube, Vimeo, MP4, MP3, WebM, WAV) or Local Media File
            </label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="media-link-input"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') loadUrl();
                }}
                placeholder="https://youtube.com/watch?v=... or direct .mp4 / .mp3 link"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadUrl()}
              data-testid="load-media-link-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Load Link</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadLocalFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Open File</span>
            </button>

            <button
              type="button"
              onClick={() => setBackgroundPinned(!backgroundPinned)}
              data-testid="pin-background-btn"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                backgroundPinned
                  ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>{backgroundPinned ? 'Background Active' : 'Run in Background'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-500 dark:text-slate-400">Quick links:</span>
          {SAMPLE_LINKS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setUrlInput(sample.url);
                loadUrl(sample.url);
              }}
              className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-teal-600"
            >
              {sample.label}
            </button>
          ))}
          <button
            type="button"
            onClick={runVoiceDemo}
            data-testid="run-voice-demo-btn"
            className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Test Transcript + Browser Voice</span>
          </button>
        </div>

        {speechError && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {speechError}
          </div>
        )}
      </div>

      {/* Main Split Workstation: Player & Controls Left (7 cols), Live Transcript & Translation Right (5 cols) */}
      <div
        className={
          isActive
            ? 'grid grid-cols-1 gap-4 lg:grid-cols-12 items-start'
            : showFloatingDock
              ? 'block'
              : 'hidden'
        }
      >
        {/* Left Column: Persistent Video/Audio Viewport + Live Mic & Browser Voices */}
        <div className={isActive ? 'lg:col-span-7 space-y-4' : 'contents'}>
          {/* Persistent Media Viewport (Single DOM instance mounted in both Full View & Floating Dock) */}
          <div className={mediaContainerClassName} data-testid="persistent-media-viewport">
            {activeSource &&
            (activeSource.kind === 'youtube' || activeSource.kind === 'vimeo') &&
            activeSource.embedUrl ? (
              <iframe
                key={activeSource.embedUrl}
                src={activeSource.embedUrl}
                title={activeSource.label}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full border-0"
              />
            ) : activeSource ? (
              <video
                ref={mediaRef}
                src={activeSource.src}
                controls
                playsInline
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
                className={
                  activeSource.kind === 'audio'
                    ? 'w-full h-16 bg-slate-950'
                    : 'aspect-video w-full max-h-[21rem] bg-slate-950'
                }
              />
            ) : null}

            {isActive && activeSource && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
                <span className="truncate font-medium">{activeSource.label}</span>
                <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  {durationSec > 0 && (
                    <span>
                      {formatClockMmSs(currentTimeSec)} / {formatClockMmSs(durationSec)}
                    </span>
                  )}
                  <a
                    href={activeSource.src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-teal-400 hover:underline font-sans"
                  >
                    <span>Source</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={clearMedia}
                    className="text-slate-400 hover:text-white font-sans"
                  >
                    Unload
                  </button>
                </div>
              </div>
            )}
          </div>

          {isActive && !activeSource && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-8 text-center space-y-2">
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Ready to play any video or audio link in the background
              </p>
              <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400">
                Paste a YouTube, Vimeo, MP4, or MP3 link above (or pick a quick sample), then switch freely to Markets, Finance, PDF, or Text tools — your player and live transcript stay docked in the corner.
              </p>
            </div>
          )}

          {/* Listening & Translation + Browser Voices Cards */}
          <div className={isActive ? 'grid grid-cols-1 gap-4 md:grid-cols-2' : 'hidden'}>
            {/* Live Listen & Translation Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Live Listen & Free Translation
              </h2>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="speech-source-lang"
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Spoken
                  </label>
                  <select
                    id="speech-source-lang"
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {SPEECH_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="translate-target-lang"
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Translate To
                  </label>
                  <select
                    id="translate-target-lang"
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {TRANSLATE_TARGETS.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={isListening ? stopListening : startListening}
                  data-testid="toggle-mic-listen-btn"
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                    isListening
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-teal-700 text-white hover:bg-teal-800'
                  }`}
                >
                  {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{isListening ? 'Stop Mic' : 'Start Listen'}</span>
                </button>

                <button
                  type="button"
                  onClick={tabAudioActive ? stopTabAudioCapture : startTabAudioCapture}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    tabAudioActive
                      ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <MonitorSpeaker className="h-3.5 w-3.5" />
                  <span>{tabAudioActive ? 'Stop Tab' : 'Tab Audio'}</span>
                </button>
              </div>

              {tabAudioActive && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Tab Audio Signal</span>
                    <span className="font-mono tabular-nums">{tabAudioLevel}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full bg-teal-600 transition-all duration-75"
                      style={{ width: `${tabAudioLevel}%` }}
                    />
                  </div>
                </div>
              )}

              {!speechSupported && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Live microphone speech requires Chrome/Edge/Safari. Manual input & browser voice playback work everywhere.
                </p>
              )}

              <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoTranslate}
                    onChange={(e) => setAutoTranslate(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>Auto-translate (free, no API key)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSpeakTranslation}
                    onChange={(e) => setAutoSpeakTranslation(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>Auto-speak translations</span>
                </label>
              </div>
            </div>

            {/* Browser Voices to Talk Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Browser Voices to Talk
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {voices.length} voices
                </span>
              </div>

              <div>
                <label
                  htmlFor="browser-voice-select"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  System / Browser Voice
                </label>
                <select
                  id="browser-voice-select"
                  value={selectedVoiceUri}
                  onChange={(e) => setSelectedVoiceUri(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  {voices.length === 0 ? (
                    <option value="">Default Browser Voice</option>
                  ) : (
                    voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <label htmlFor="voice-rate-range" className="text-slate-600 dark:text-slate-400">
                      Speed
                    </label>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {ttsRate.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    id="voice-rate-range"
                    type="range"
                    min="0.6"
                    max="1.6"
                    step="0.1"
                    value={ttsRate}
                    onChange={(e) => setTtsRate(Number(e.target.value))}
                    className="w-full accent-teal-700"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <label htmlFor="voice-pitch-range" className="text-slate-600 dark:text-slate-400">
                      Pitch
                    </label>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {ttsPitch.toFixed(1)}
                    </span>
                  </div>
                  <input
                    id="voice-pitch-range"
                    type="range"
                    min="0.7"
                    max="1.3"
                    step="0.1"
                    value={ttsPitch}
                    onChange={(e) => setTtsPitch(Number(e.target.value))}
                    className="w-full accent-teal-700"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={!ttsSupported || segments.length === 0}
                  onClick={() => {
                    if (latestSegment) {
                      speakText(latestSegment.translatedText || latestSegment.text, targetLang);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Speak Latest</span>
                </button>
                <button
                  type="button"
                  disabled={!ttsSupported || segments.length === 0}
                  onClick={handleSpeakAllTranslations}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Read All</span>
                </button>
                <button
                  type="button"
                  onClick={stopSpeaking}
                  disabled={!isSpeaking}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Timestamped Transcript, Manual Voice-to-Talk & Subtitle Exports */}
        <div
          className={
            isActive
              ? 'lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3.5'
              : 'hidden'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Transcript & Translation Feed
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Timestamped captions with browser voice playback & .SRT/.TXT export.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                disabled={segments.length === 0}
                onClick={translateAllExisting}
                title="Re-translate all lines"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Languages className="h-3 w-3" />
                <span>Translate</span>
              </button>
              <button
                type="button"
                disabled={segments.length === 0}
                onClick={handleCopyAll}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {copiedMsg ? <Check className="h-3 w-3 text-teal-600" /> : <Copy className="h-3 w-3" />}
                <span>{copiedMsg ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                disabled={segments.length === 0}
                onClick={() =>
                  downloadBlob(
                    new Blob([segmentsToTxt(segments, true)], { type: 'text/plain;charset=utf-8' }),
                    'transcript.txt'
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                <span>.TXT</span>
              </button>
              <button
                type="button"
                disabled={segments.length === 0}
                onClick={() =>
                  downloadBlob(
                    new Blob([segmentsToSrt(segments, true)], { type: 'text/plain;charset=utf-8' }),
                    'subtitles.srt'
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                <span>.SRT</span>
              </button>
              <button
                type="button"
                disabled={segments.length === 0}
                onClick={clearTranscript}
                aria-label="Clear transcript"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Manual Note / Voice-to-Talk Bar */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="manual-transcript-input" className="sr-only">
              Type or paste text to translate and speak
            </label>
            <input
              id="manual-transcript-input"
              type="text"
              value={manualDraft}
              onChange={(e) => setManualDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleManualAdd(false);
              }}
              placeholder="Type text to translate & speak..."
              className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleManualAdd(false)}
                data-testid="add-transcript-line-btn"
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Add & Translate
              </button>
              <button
                type="button"
                onClick={() => handleManualAdd(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-700 px-2.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Speak</span>
              </button>
            </div>
          </div>

          {/* Live Feed List */}
          <div
            data-testid="transcript-feed"
            className="min-h-[22rem] max-h-[34rem] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5"
          >
            {interimText && (
              <div className="rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-2.5 text-xs text-slate-700 dark:text-slate-200">
                <span className="font-semibold text-teal-700 dark:text-teal-400 mr-2">Live:</span>
                <span>{interimText}</span>
              </div>
            )}

            {segments.length === 0 && !interimText ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                <p className="font-medium text-slate-700 dark:text-slate-300">
                  No transcript lines captured yet.
                </p>
                <p>
                  Click <span className="font-semibold">Start Listen</span>, type text above, or click{' '}
                  <span className="font-semibold">Test Transcript + Browser Voice</span>.
                </p>
              </div>
            ) : (
              segments.map((seg) => (
                <div
                  key={seg.id}
                  data-testid="transcript-segment"
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 pt-0.5 shrink-0">
                        [{formatClockMmSs(seg.timestampSec)}]
                      </span>
                      <p className="text-xs text-slate-900 dark:text-white leading-relaxed">
                        {seg.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(seg.text, seg.sourceLang)}
                      title="Speak original line"
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 shrink-0"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {seg.translatedText && (
                    <div className="flex items-start justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-1.5 pl-10">
                      <p className="text-xs text-teal-700 dark:text-teal-400 leading-relaxed">
                        {seg.translatedText}
                      </p>
                      <button
                        type="button"
                        onClick={() => speakText(seg.translatedText || '', seg.targetLang)}
                        title="Speak translated line"
                        className="rounded p-1 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 shrink-0"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
