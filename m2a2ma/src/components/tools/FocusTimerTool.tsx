import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Bell } from 'lucide-react';
import { formatDurationHms } from '../../utils/marketSessions';

type FocusPhase = 'work' | 'short-break' | 'long-break';

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.46);
    });
  } catch {
    // ignore audio errors
  }
}

export default function FocusTimerTool() {
  const [mode, setMode] = useState<'pomodoro' | 'event'>('pomodoro');

  // Pomodoro state
  const [phase, setPhase] = useState<FocusPhase>('work');
  const [workMins, setWorkMins] = useState(25);
  const [shortBreakMins, setShortBreakMins] = useState(5);
  const [longBreakMins, setLongBreakMins] = useState(15);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessionsCompleted, setSessionsCompleted] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Event Countdown state
  const [eventTitle, setEventTitle] = useState(() => {
    try {
      return localStorage.getItem('meridian_event_title') || 'New York Market Open';
    } catch {
      return 'New York Market Open';
    }
  });
  const [eventTargetIso, setEventTargetIso] = useState(() => {
    try {
      const saved = localStorage.getItem('meridian_event_target');
      if (saved) return saved;
    } catch {
      // ignore
    }
    const future = new Date(Date.now() + 3 * 3600 * 1000);
    return future.toISOString().slice(0, 16);
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const getPhaseTotalSeconds = (p: FocusPhase) => {
    if (p === 'work') return Math.max(1, workMins) * 60;
    if (p === 'short-break') return Math.max(1, shortBreakMins) * 60;
    return Math.max(1, longBreakMins) * 60;
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (soundEnabled) playChime();
          if (phaseRef.current === 'work') {
            setSessionsCompleted((s) => s + 1);
            setPhase('short-break');
            setRunning(false);
            return Math.max(1, shortBreakMins) * 60;
          } else {
            setPhase('work');
            setRunning(false);
            return Math.max(1, workMins) * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, soundEnabled, shortBreakMins, workMins]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('meridian_event_title', eventTitle);
      localStorage.setItem('meridian_event_target', eventTargetIso);
    } catch {
      // ignore
    }
  }, [eventTitle, eventTargetIso]);

  const switchPhase = (nextPhase: FocusPhase) => {
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft(getPhaseTotalSeconds(nextPhase));
  };

  const totalPhaseSec = getPhaseTotalSeconds(phase);
  const progressPct = Math.min(100, Math.max(0, ((totalPhaseSec - secondsLeft) / totalPhaseSec) * 100));

  const targetMs = new Date(eventTargetIso).getTime();
  const diffSec = Number.isNaN(targetMs) ? 0 : Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const evDays = Math.floor(diffSec / 86400);
  const evHours = Math.floor((diffSec % 86400) / 3600);
  const evMins = Math.floor((diffSec % 3600) / 60);
  const evSecs = diffSec % 60;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setMode('pomodoro')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              mode === 'pomodoro'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Pomodoro Focus (25/5)
          </button>
          <button
            type="button"
            onClick={() => setMode('event')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              mode === 'event'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Event Countdown Clock
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={playChime}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Test Chime</span>
          </button>
        </div>
      </div>

      {mode === 'pomodoro' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              {[
                { id: 'work' as const, label: 'Focus Work' },
                { id: 'short-break' as const, label: 'Short Break' },
                { id: 'long-break' as const, label: 'Long Break' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchPhase(item.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    phase === item.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="my-8 text-center">
              <p className="font-mono text-6xl sm:text-7xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {formatDurationHms(secondsLeft).replace(/^00:/, '')}
              </p>
              <div className="mt-4 h-2 w-64 sm:w-80 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Completed focus sessions today: <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{sessionsCompleted}</span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{running ? 'Pause' : 'Start Timer'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(getPhaseTotalSeconds(phase));
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Interval Settings */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Custom Interval Durations (Minutes)
            </h4>
            <div>
              <label htmlFor="pomo-work" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Focus Work Minutes
              </label>
              <input
                id="pomo-work"
                type="number"
                min={1}
                max={120}
                value={workMins}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value));
                  setWorkMins(val);
                  if (phase === 'work' && !running) setSecondsLeft(val * 60);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="pomo-short" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Short Break Minutes
              </label>
              <input
                id="pomo-short"
                type="number"
                min={1}
                max={45}
                value={shortBreakMins}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value));
                  setShortBreakMins(val);
                  if (phase === 'short-break' && !running) setSecondsLeft(val * 60);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="pomo-long" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Long Break Minutes
              </label>
              <input
                id="pomo-long"
                type="number"
                min={1}
                max={60}
                value={longBreakMins}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value));
                  setLongBreakMins(val);
                  if (phase === 'long-break' && !running) setSecondsLeft(val * 60);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-title-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Event or Deadline Name
              </label>
              <input
                id="event-title-input"
                type="text"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="e.g., Final Exam, CPI Release"
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="event-date-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Target Date & Time
              </label>
              <input
                id="event-date-input"
                type="datetime-local"
                value={eventTargetIso}
                onChange={(e) => setEventTargetIso(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-6 text-center">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {eventTitle || 'Upcoming Event'}
            </p>
            <div className="mt-4 grid grid-cols-4 gap-3 max-w-lg mx-auto">
              {[
                { label: 'Days', val: evDays },
                { label: 'Hours', val: evHours },
                { label: 'Minutes', val: evMins },
                { label: 'Seconds', val: evSecs },
              ].map((unit) => (
                <div key={unit.label} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                  <span className="block font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                    {String(unit.val).padStart(2, '0')}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {unit.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
