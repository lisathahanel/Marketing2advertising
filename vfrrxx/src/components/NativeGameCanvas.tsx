import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw, Play } from 'lucide-react';
import type { NativeGameId } from '../types.ts';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

interface NativeGameCanvasProps {
  gameId: NativeGameId;
  title: string;
}

function playSynthBeep(freq: number, duration: number, enabled: boolean, type: OscillatorType = 'sine') {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    setTimeout(() => {
      void ctx.close();
    }, duration * 1000 + 80);
  } catch {
    // Ignore audio context block
  }
}

// ---------------------------------------------------------------------------
// 1. Signal Snake
// ---------------------------------------------------------------------------

function SignalSnakeGame({ soundOn }: { soundOn: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('m2a_snake_best') || 0));

  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const nextDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const snakeRef = useRef<Array<{ x: number; y: number }>>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const foodRef = useRef<{ x: number; y: number }>({ x: 15, y: 10 });
  const scoreRef = useRef(0);

  const resetAndStart = useCallback(() => {
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = {
      x: Math.floor(Math.random() * 22),
      y: Math.floor(Math.random() * 18),
    };
    scoreRef.current = 0;
    setScore(0);
    setGameState('PLAYING');
    playSynthBeep(520, 0.09, soundOn);
  }, [soundOn]);

  const setDirection = useCallback((nx: number, ny: number) => {
    const cur = dirRef.current;
    if (cur.x + nx === 0 && cur.y + ny === 0) return;
    nextDirRef.current = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setDirection(0, -1);
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setDirection(0, 1);
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setDirection(-1, 0);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setDirection(1, 0);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, setDirection]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const COLS = 24;
    const ROWS = 18;
    const CELL = 24;

    const timer = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const snake = [...snakeRef.current];
      const head = {
        x: snake[0].x + dirRef.current.x,
        y: snake[0].y + dirRef.current.y,
      };

      if (
        head.x < 0 ||
        head.x >= COLS ||
        head.y < 0 ||
        head.y >= ROWS ||
        snake.some((seg) => seg.x === head.x && seg.y === head.y)
      ) {
        playSynthBeep(180, 0.25, soundOn, 'sawtooth');
        setGameState('GAME_OVER');
        return;
      }

      snake.unshift(head);
      if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
        scoreRef.current += 10;
        setScore(scoreRef.current);
        if (scoreRef.current > best) {
          setBest(scoreRef.current);
          localStorage.setItem('m2a_snake_best', String(scoreRef.current));
        }
        playSynthBeep(680, 0.08, soundOn);
        let nextFood = {
          x: Math.floor(Math.random() * COLS),
          y: Math.floor(Math.random() * ROWS),
        };
        while (snake.some((s) => s.x === nextFood.x && s.y === nextFood.y)) {
          nextFood = {
            x: Math.floor(Math.random() * COLS),
            y: Math.floor(Math.random() * ROWS),
          };
        }
        foodRef.current = nextFood;
      } else {
        snake.pop();
      }
      snakeRef.current = snake;

      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#0c0c0f';
      ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL, 0);
        ctx.lineTo(x * CELL, ROWS * CELL);
        ctx.stroke();
      }
      for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL);
        ctx.lineTo(COLS * CELL, y * CELL);
        ctx.stroke();
      }

      // Food
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(
        foodRef.current.x * CELL + CELL / 2,
        foodRef.current.y * CELL + CELL / 2,
        CELL * 0.34,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // Snake
      snake.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#fafafa' : '#fb923c';
        ctx.fillRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4);
      });
    }, 105);

    return () => window.clearInterval(timer);
  }, [gameState, best, soundOn]);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-4 gap-4 select-none">
      <div className="flex items-center justify-between w-full max-w-[576px] text-xs font-mono-tabular text-zinc-400">
        <span>SCORE: <strong className="text-zinc-100">{score}</strong></span>
        <span>BEST: <strong className="text-orange-400">{best}</strong></span>
      </div>

      <div className="relative w-full max-w-[576px] aspect-[4/3] bg-[#0c0c0f] border border-zinc-800 rounded-xl overflow-hidden flex items-center justify-center">
        <canvas ref={canvasRef} width={576} height={432} className="w-full h-full block" />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-zinc-950/90 flex flex-col items-center justify-center text-center p-6 gap-4">
            <h3 className="text-2xl font-bold text-zinc-100">Signal Snake</h3>
            <p className="text-sm text-zinc-400 max-w-sm">
              Use Arrow keys or WASD (or touch buttons below) to collect amber signal nodes without hitting walls or your tail.
            </p>
            <button
              onClick={resetAndStart}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Game
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-zinc-950/90 flex flex-col items-center justify-center text-center p-6 gap-4">
            <p className="text-xs font-mono-tabular uppercase tracking-wider text-orange-400">Session Complete</p>
            <h3 className="text-2xl font-bold text-zinc-100">Final Score: {score}</h3>
            <button
              onClick={resetAndStart}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        )}
      </div>

      {/* Touch D-Pad */}
      <div className="grid grid-cols-3 gap-1.5 sm:hidden">
        <div />
        <button onClick={() => setDirection(0, -1)} className="px-4 py-2 bg-zinc-800 rounded text-xs font-semibold">Up</button>
        <div />
        <button onClick={() => setDirection(-1, 0)} className="px-4 py-2 bg-zinc-800 rounded text-xs font-semibold">Left</button>
        <button onClick={() => setDirection(0, 1)} className="px-4 py-2 bg-zinc-800 rounded text-xs font-semibold">Down</button>
        <button onClick={() => setDirection(1, 0)} className="px-4 py-2 bg-zinc-800 rounded text-xs font-semibold">Right</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Frequency 2048
// ---------------------------------------------------------------------------

function createEmptyGrid(): number[][] {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(grid: number[][]): number[][] {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const copy = grid.map((row) => [...row]);
  copy[r][c] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const filtered = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < filtered.length; i++) {
    if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
      const val = filtered[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(filtered[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function hasMovesLeft(grid: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, string> = {
  0: 'bg-zinc-900/80 text-transparent border-zinc-800/70',
  2: 'bg-zinc-800 text-zinc-100 border-zinc-700',
  4: 'bg-zinc-700 text-zinc-50 border-zinc-600',
  8: 'bg-orange-950/90 text-orange-200 border-orange-800/60',
  16: 'bg-orange-900/90 text-orange-100 border-orange-700/70',
  32: 'bg-orange-700 text-white border-orange-600',
  64: 'bg-orange-600 text-white border-orange-500',
  128: 'bg-orange-500 text-zinc-950 border-orange-400',
  256: 'bg-amber-400 text-zinc-950 border-amber-300',
  512: 'bg-amber-300 text-zinc-950 border-amber-200',
  1024: 'bg-zinc-100 text-zinc-950 border-white',
  2048: 'bg-orange-400 text-zinc-950 border-white',
};

function Frequency2048Game({ soundOn }: { soundOn: boolean }) {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [grid, setGrid] = useState<number[][]>(() => addRandomTile(addRandomTile(createEmptyGrid())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('m2a_2048_best') || 0));

  const startGame = useCallback(() => {
    setGrid(addRandomTile(addRandomTile(createEmptyGrid())));
    setScore(0);
    setGameState('PLAYING');
    playSynthBeep(480, 0.08, soundOn);
  }, [soundOn]);

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (gameState !== 'PLAYING') return;
      let changed = false;
      let totalGained = 0;
      const next = createEmptyGrid();

      if (dir === 'left' || dir === 'right') {
        for (let r = 0; r < 4; r++) {
          const source = dir === 'left' ? [...grid[r]] : [...grid[r]].reverse();
          const { row, gained } = slideRowLeft(source);
          const finalRow = dir === 'left' ? row : [...row].reverse();
          totalGained += gained;
          for (let c = 0; c < 4; c++) {
            next[r][c] = finalRow[c];
            if (next[r][c] !== grid[r][c]) changed = true;
          }
        }
      } else {
        for (let c = 0; c < 4; c++) {
          const col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
          const source = dir === 'up' ? col : [...col].reverse();
          const { row, gained } = slideRowLeft(source);
          const finalCol = dir === 'up' ? row : [...row].reverse();
          totalGained += gained;
          for (let r = 0; r < 4; r++) {
            next[r][c] = finalCol[r];
            if (next[r][c] !== grid[r][c]) changed = true;
          }
        }
      }

      if (!changed) return;
      const withTile = addRandomTile(next);
      setGrid(withTile);
      if (totalGained > 0) {
        playSynthBeep(580, 0.07, soundOn);
      }
      setScore((prev) => {
        const updated = prev + totalGained;
        if (updated > best) {
          setBest(updated);
          localStorage.setItem('m2a_2048_best', String(updated));
        }
        return updated;
      });
      if (!hasMovesLeft(withTile)) {
        playSynthBeep(180, 0.25, soundOn, 'sawtooth');
        setGameState('GAME_OVER');
      }
    },
    [gameState, grid, best, soundOn],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key === 'a') move('left');
      if (e.key === 'ArrowRight' || e.key === 'd') move('right');
      if (e.key === 'ArrowUp' || e.key === 'w') move('up');
      if (e.key === 'ArrowDown' || e.key === 's') move('down');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, move]);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-4 gap-4 select-none">
      <div className="flex items-center justify-between w-full max-w-[380px] text-xs font-mono-tabular text-zinc-400">
        <span>SCORE: <strong className="text-zinc-100">{score}</strong></span>
        <span>BEST: <strong className="text-orange-400">{best}</strong></span>
      </div>

      <div className="relative w-full max-w-[380px] aspect-square bg-zinc-950 border border-zinc-800 rounded-xl p-3">
        <div className="grid grid-cols-4 gap-2.5 w-full h-full">
          {grid.flat().map((val, idx) => (
            <div
              key={idx}
              className={`rounded-lg border flex items-center justify-center font-mono-tabular font-bold text-xl transition-transform duration-150 ${
                TILE_COLORS[val] || 'bg-white text-zinc-950 border-white'
              }`}
            >
              {val > 0 ? val : ''}
            </div>
          ))}
        </div>

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-zinc-950/90 rounded-xl flex flex-col items-center justify-center text-center p-6 gap-4">
            <h3 className="text-2xl font-bold text-zinc-100">Frequency 2048</h3>
            <p className="text-sm text-zinc-400">
              Slide matching numbered frequencies using Arrow keys or the controls below to reach 2048.
            </p>
            <button
              onClick={startGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Game
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-zinc-950/90 rounded-xl flex flex-col items-center justify-center text-center p-6 gap-4">
            <p className="text-xs font-mono-tabular uppercase tracking-wider text-orange-400">No Moves Remaining</p>
            <h3 className="text-2xl font-bold text-zinc-100">Score: {score}</h3>
            <button
              onClick={startGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button onClick={() => move('left')} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded text-xs font-medium">Left</button>
        <button onClick={() => move('up')} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded text-xs font-medium">Up</button>
        <button onClick={() => move('down')} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded text-xs font-medium">Down</button>
        <button onClick={() => move('right')} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded text-xs font-medium">Right</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Brick Pulse
// ---------------------------------------------------------------------------

function BrickPulseGame({ soundOn }: { soundOn: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);

  const stateRef = useRef({
    paddleX: 250,
    ballX: 300,
    ballY: 340,
    dx: 3.4,
    dy: -3.4,
    score: 0,
    lives: 3,
    bricks: [] as Array<{ x: number; y: number; alive: boolean; color: string }>,
  });

  const initBricks = () => {
    const colors = ['#f97316', '#fb923c', '#f59e0b', '#e4e4e7'];
    const list: Array<{ x: number; y: number; alive: boolean; color: string }> = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        list.push({
          x: 24 + c * 69,
          y: 36 + r * 26,
          alive: true,
          color: colors[r % colors.length],
        });
      }
    }
    return list;
  };

  const startGame = useCallback(() => {
    stateRef.current = {
      paddleX: 250,
      ballX: 300,
      ballY: 340,
      dx: 3.4,
      dy: -3.4,
      score: 0,
      lives: 3,
      bricks: initBricks(),
    };
    setScore(0);
    setLives(3);
    setGameState('PLAYING');
    playSynthBeep(540, 0.08, soundOn);
  }, [soundOn]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let raf = 0;
    const W = 600;
    const H = 400;
    const PADDLE_W = 100;
    const PADDLE_H = 12;

    const loop = () => {
      const st = stateRef.current;
      st.ballX += st.dx;
      st.ballY += st.dy;

      if (st.ballX <= 7 || st.ballX >= W - 7) {
        st.dx = -st.dx;
        playSynthBeep(320, 0.04, soundOn);
      }
      if (st.ballY <= 7) {
        st.dy = -st.dy;
        playSynthBeep(320, 0.04, soundOn);
      }

      // Paddle collision
      if (
        st.ballY >= H - 28 &&
        st.ballY <= H - 14 &&
        st.ballX >= st.paddleX &&
        st.ballX <= st.paddleX + PADDLE_W &&
        st.dy > 0
      ) {
        const hitPos = (st.ballX - (st.paddleX + PADDLE_W / 2)) / (PADDLE_W / 2);
        st.dx = hitPos * 4.5;
        st.dy = -Math.abs(st.dy);
        playSynthBeep(440, 0.05, soundOn);
      }

      // Brick collisions
      for (const b of st.bricks) {
        if (!b.alive) continue;
        if (st.ballX >= b.x && st.ballX <= b.x + 62 && st.ballY >= b.y && st.ballY <= b.y + 18) {
          b.alive = false;
          st.dy = -st.dy;
          st.score += 25;
          setScore(st.score);
          playSynthBeep(680, 0.06, soundOn);
          break;
        }
      }

      if (st.bricks.every((b) => !b.alive)) {
        st.bricks = initBricks();
        st.dy *= 1.08;
      }

      if (st.ballY > H + 10) {
        st.lives -= 1;
        setLives(st.lives);
        playSynthBeep(180, 0.2, soundOn, 'sawtooth');
        if (st.lives <= 0) {
          setGameState('GAME_OVER');
          return;
        }
        st.ballX = W / 2;
        st.ballY = H - 60;
        st.dx = 3.2;
        st.dy = -3.4;
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0c0c0f';
        ctx.fillRect(0, 0, W, H);

        for (const b of st.bricks) {
          if (!b.alive) continue;
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x, b.y, 62, 18);
        }

        ctx.fillStyle = '#fafafa';
        ctx.fillRect(st.paddleX, H - 24, PADDLE_W, PADDLE_H);

        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(st.ballX, st.ballY, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameState, soundOn]);

  const handleMove = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * 600;
    stateRef.current.paddleX = Math.max(0, Math.min(500, relX - 50));
  };

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-4 gap-4 select-none">
      <div className="flex items-center justify-between w-full max-w-[600px] text-xs font-mono-tabular text-zinc-400">
        <span>SCORE: <strong className="text-zinc-100">{score}</strong></span>
        <span>LIVES: <strong className="text-orange-400">{lives}</strong></span>
      </div>

      <div
        className="relative w-full max-w-[600px] aspect-[3/2] bg-[#0c0c0f] border border-zinc-800 rounded-xl overflow-hidden cursor-ew-resize"
        onMouseMove={(e) => handleMove(e.clientX)}
        onTouchMove={(e) => e.touches[0] && handleMove(e.touches[0].clientX)}
      >
        <canvas ref={canvasRef} width={600} height={400} className="w-full h-full block" />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-zinc-950/90 flex flex-col items-center justify-center text-center p-6 gap-4">
            <h3 className="text-2xl font-bold text-zinc-100">Brick Pulse</h3>
            <p className="text-sm text-zinc-400 max-w-sm">
              Move your mouse or finger horizontally to deflect the pulse ball and clear every row.
            </p>
            <button
              onClick={startGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Game
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-zinc-950/90 flex flex-col items-center justify-center text-center p-6 gap-4">
            <p className="text-xs font-mono-tabular uppercase tracking-wider text-orange-400">Run Finished</p>
            <h3 className="text-2xl font-bold text-zinc-100">Final Score: {score}</h3>
            <button
              onClick={startGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Export Wrapper
// ---------------------------------------------------------------------------

export function NativeGameCanvas({ gameId, title }: NativeGameCanvasProps) {
  const [soundOn, setSoundOn] = useState(true);

  return (
    <div className="relative w-full h-full flex flex-col bg-[#0b0b0e]">
      <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800/80 text-xs text-zinc-400">
        <span className="truncate">{title} · Studio Original</span>
        <button
          onClick={() => setSoundOn((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded hover:bg-zinc-800 text-zinc-300 transition-colors whitespace-nowrap"
        >
          {soundOn ? <Volume2 className="w-3.5 h-3.5 text-orange-400" /> : <VolumeX className="w-3.5 h-3.5" />}
          {soundOn ? 'FX On' : 'FX Muted'}
        </button>
      </div>
      <div className="flex-1 flex items-center justify-center overflow-auto">
        {gameId === 'native-snake' && <SignalSnakeGame soundOn={soundOn} />}
        {gameId === 'native-2048' && <Frequency2048Game soundOn={soundOn} />}
        {gameId === 'native-breaker' && <BrickPulseGame soundOn={soundOn} />}
      </div>
    </div>
  );
}
