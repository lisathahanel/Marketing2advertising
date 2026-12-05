import {
  createContext,
  ReactNode,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ParsedMediaSource,
  parseMediaLink,
  SPEECH_LANGUAGES,
  TranscriptSegment,
  translateTextFree,
} from '../utils/mediaAndSpeech';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface BrowserVoiceOption {
  name: string;
  lang: string;
  voiceURI: string;
}

interface MediaTranscriberContextValue {
  mediaRef: RefObject<HTMLVideoElement | null>;
  urlInput: string;
  setUrlInput: (val: string) => void;
  activeSource: ParsedMediaSource | null;
  loadUrl: (raw?: string) => void;
  loadLocalFile: (file: File) => void;
  clearMedia: () => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  currentTimeSec: number;
  setCurrentTimeSec: (sec: number) => void;
  durationSec: number;
  setDurationSec: (sec: number) => void;
  togglePlayPause: () => void;

  // Speech-to-Text
  speechSupported: boolean;
  isListening: boolean;
  startListening: () => void;
  stopListening: () => void;
  interimText: string;
  speechError: string;
  sourceLang: string;
  setSourceLang: (lang: string) => void;

  // Tab Audio Monitor
  tabAudioActive: boolean;
  tabAudioLevel: number;
  startTabAudioCapture: () => Promise<void>;
  stopTabAudioCapture: () => void;

  // Translation
  targetLang: string;
  setTargetLang: (lang: string) => void;
  autoTranslate: boolean;
  setAutoTranslate: (val: boolean) => void;
  translateAllExisting: () => Promise<void>;

  // Transcript Segments
  segments: TranscriptSegment[];
  addTranscriptText: (text: string, timestampOverride?: number) => Promise<void>;
  clearTranscript: () => void;
  runVoiceDemo: () => Promise<void>;

  // Browser Voices to Talk (SpeechSynthesis)
  ttsSupported: boolean;
  voices: BrowserVoiceOption[];
  selectedVoiceUri: string;
  setSelectedVoiceUri: (uri: string) => void;
  ttsRate: number;
  setTtsRate: (r: number) => void;
  ttsPitch: number;
  setTtsPitch: (p: number) => void;
  autoSpeakTranslation: boolean;
  setAutoSpeakTranslation: (val: boolean) => void;
  isSpeaking: boolean;
  speakText: (text: string, langHint?: string) => void;
  stopSpeaking: () => void;

  // Background Dock state
  backgroundPinned: boolean;
  setBackgroundPinned: (val: boolean) => void;
  dockMinimized: boolean;
  setDockMinimized: (val: boolean) => void;
}

const MediaTranscriberContext = createContext<MediaTranscriberContextValue | null>(null);

export function MediaTranscriberProvider({ children }: { children: ReactNode }) {
  const mediaRef = useRef<HTMLVideoElement | null>(null);

  const [urlInput, setUrlInput] = useState('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4');
  const [activeSource, setActiveSource] = useState<ParsedMediaSource | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);

  const [sourceLang, setSourceLang] = useState('en-US');
  const [targetLang, setTargetLang] = useState('es');
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [autoSpeakTranslation, setAutoSpeakTranslation] = useState(false);

  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState('');

  const [tabAudioActive, setTabAudioActive] = useState(false);
  const [tabAudioLevel, setTabAudioLevel] = useState(0);

  const [voices, setVoices] = useState<BrowserVoiceOption[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsPitch, setTtsPitch] = useState(1);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [backgroundPinned, setBackgroundPinned] = useState(false);
  const [dockMinimized, setDockMinimized] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const tabStreamRef = useRef<MediaStream | null>(null);
  const rafMeterRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  // Refs for latest settings inside callbacks
  const sourceLangRef = useRef(sourceLang);
  sourceLangRef.current = sourceLang;
  const targetLangRef = useRef(targetLang);
  targetLangRef.current = targetLang;
  const autoTranslateRef = useRef(autoTranslate);
  autoTranslateRef.current = autoTranslate;
  const autoSpeakRef = useRef(autoSpeakTranslation);
  autoSpeakRef.current = autoSpeakTranslation;
  const currentTimeRef = useRef(currentTimeSec);
  currentTimeRef.current = currentTimeSec;

  // Load browser speechSynthesis voices
  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      const mapped = list.map((v) => ({
        name: v.name,
        lang: v.lang,
        voiceURI: v.voiceURI,
      }));
      setVoices(mapped);
      if (mapped.length > 0) {
        setSelectedVoiceUri((prev) => prev || mapped[0].voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  const speakText = useCallback(
    (text: string, langHint?: string) => {
      if (!ttsSupported || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const allVoices = window.speechSynthesis.getVoices();
        const chosen =
          allVoices.find((v) => v.voiceURI === selectedVoiceUri) ||
          (langHint ? allVoices.find((v) => v.lang.toLowerCase().startsWith(langHint.toLowerCase())) : undefined);
        if (chosen) utter.voice = chosen;
        if (langHint) utter.lang = langHint;
        utter.rate = ttsRate;
        utter.pitch = ttsPitch;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [ttsSupported, selectedVoiceUri, ttsRate, ttsPitch]
  );

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [ttsSupported]);

  const addTranscriptText = useCallback(
    async (text: string, timestampOverride?: number) => {
      const clean = text.trim();
      if (!clean) return;
      const srcSpec =
        SPEECH_LANGUAGES.find((l) => l.code === sourceLangRef.current) ?? SPEECH_LANGUAGES[0];
      const tgt = targetLangRef.current;
      const id = `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const stamp = timestampOverride ?? currentTimeRef.current;

      const baseSeg: TranscriptSegment = {
        id,
        timestampSec: stamp,
        text: clean,
        sourceLang: srcSpec.short,
        targetLang: tgt,
      };
      setSegments((prev) => [...prev, baseSeg]);

      if (autoTranslateRef.current) {
        const res = await translateTextFree(clean, srcSpec.short, tgt);
        setSegments((prev) =>
          prev.map((s) => (s.id === id ? { ...s, translatedText: res.translated } : s))
        );
        if (autoSpeakRef.current && res.translated && res.via !== 'offline') {
          speakText(res.translated, tgt);
        }
      }
    },
    [speakText]
  );

  const translateAllExisting = useCallback(async () => {
    const srcSpec =
      SPEECH_LANGUAGES.find((l) => l.code === sourceLangRef.current) ?? SPEECH_LANGUAGES[0];
    const tgt = targetLangRef.current;
    const snapshot = [...segments];
    for (const seg of snapshot) {
      const res = await translateTextFree(seg.text, srcSpec.short, tgt);
      setSegments((prev) =>
        prev.map((s) =>
          s.id === seg.id ? { ...s, targetLang: tgt, translatedText: res.translated } : s
        )
      );
    }
  }, [segments]);

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startListening = useCallback(() => {
    if (!speechSupported) {
      setSpeechError('Live microphone speech recognition requires Chrome, Edge, or Safari.');
      return;
    }
    setSpeechError('');
    shouldKeepListeningRef.current = true;
    setBackgroundPinned(true);

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechCtor) return;

    const launch = () => {
      if (!shouldKeepListeningRef.current) return;
      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = sourceLangRef.current;

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            addTranscriptText(text);
          } else {
            interim += text;
          }
        }
        setInterimText(interim);
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setSpeechError('Microphone permission denied. Allow mic access or type/paste text manually.');
          shouldKeepListeningRef.current = false;
          setIsListening(false);
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setSpeechError(`Speech engine notice: ${ev.error}`);
        }
      };

      rec.onend = () => {
        setInterimText('');
        if (shouldKeepListeningRef.current) {
          setTimeout(launch, 250);
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    };

    launch();
  }, [speechSupported, addTranscriptText]);

  const stopTabAudioCapture = useCallback(() => {
    if (rafMeterRef.current) cancelAnimationFrame(rafMeterRef.current);
    rafMeterRef.current = null;
    tabStreamRef.current?.getTracks().forEach((t) => t.stop());
    tabStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setTabAudioActive(false);
    setTabAudioLevel(0);
  }, []);

  const startTabAudioCapture = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setSpeechError('No audio track shared. Check "Share tab audio" in the browser picker.');
        return;
      }
      // Stop video track if we only want audio
      stream.getVideoTracks().forEach((t) => t.stop());
      tabStreamRef.current = stream;
      setTabAudioActive(true);
      setBackgroundPinned(true);
      setSpeechError('');

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setTabAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafMeterRef.current = requestAnimationFrame(tick);
      };
      tick();

      audioTracks[0].onended = () => {
        stopTabAudioCapture();
      };
    } catch {
      setSpeechError('Tab audio capture canceled or unavailable in this browser.');
    }
  }, [stopTabAudioCapture]);

  const loadUrl = useCallback(
    (raw?: string) => {
      const target = raw ?? urlInput;
      const parsed = parseMediaLink(target);
      if (parsed.kind === 'invalid') {
        setSpeechError(parsed.label);
        return;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setSpeechError('');
      setActiveSource(parsed);
      setBackgroundPinned(true);
      setIsPlaying(false);
      setCurrentTimeSec(0);
    },
    [urlInput]
  );

  const loadLocalFile = useCallback((file: File) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const blobUrl = URL.createObjectURL(file);
    objectUrlRef.current = blobUrl;
    const isAudio = file.type.startsWith('audio/');
    setActiveSource({
      kind: isAudio ? 'audio' : 'video',
      src: blobUrl,
      label: file.name,
    });
    setUrlInput(file.name);
    setBackgroundPinned(true);
    setIsPlaying(false);
    setCurrentTimeSec(0);
  }, []);

  const clearMedia = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setActiveSource(null);
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setDurationSec(0);
  }, []);

  const togglePlayPause = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, []);

  const clearTranscript = useCallback(() => {
    setSegments([]);
    setInterimText('');
  }, []);

  const runVoiceDemo = useCallback(async () => {
    const sampleLines = [
      'Welcome to the marketing2advertising live media transcriber and translator.',
      'You can play any video or audio link and keep listening in the background while using other tools.',
    ];
    for (let i = 0; i < sampleLines.length; i++) {
      await addTranscriptText(sampleLines[i], i * 4);
    }
    if (ttsSupported) {
      speakText(sampleLines[0], 'en');
    }
  }, [addTranscriptText, speakText, ttsSupported]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      stopTabAudioCapture();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [stopTabAudioCapture]);

  return (
    <MediaTranscriberContext.Provider
      value={{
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
      }}
    >
      {children}
    </MediaTranscriberContext.Provider>
  );
}

export function useMediaTranscriber() {
  const ctx = useContext(MediaTranscriberContext);
  if (!ctx) {
    throw new Error('useMediaTranscriber must be used inside MediaTranscriberProvider');
  }
  return ctx;
}
