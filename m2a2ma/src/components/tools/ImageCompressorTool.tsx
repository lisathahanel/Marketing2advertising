import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Upload, Download, Lock, Unlock, Image as ImageIcon } from 'lucide-react';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createSampleDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1000;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1600, 1000);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#0f766e');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1600, 1000);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.03 + (i % 5) * 0.02})`;
      ctx.beginPath();
      ctx.arc((i * 197) % 1600, (i * 131) % 1000, 40 + (i % 6) * 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('Sample High-Resolution Photo', 120, 480);
    ctx.font = '28px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('1600 × 1000 px · Processed 100% locally in your browser', 120, 540);
  }
  return c.toDataURL('image/png');
}

export default function ImageCompressorTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [origName, setOrigName] = useState<string>('');
  const [origSize, setOrigSize] = useState<number>(0);
  const [origW, setOrigW] = useState<number>(0);
  const [origH, setOrigH] = useState<number>(0);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);

  const [targetW, setTargetW] = useState<number>(0);
  const [targetH, setTargetH] = useState<number>(0);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [quality, setQuality] = useState<number>(80);
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');

  const [outUrl, setOutUrl] = useState<string>('');
  const [outSize, setOutSize] = useState<number>(0);
  const [processing, setProcessing] = useState<boolean>(false);

  const loadImageFromSrc = (src: string, name: string, knownSize?: number) => {
    const img = new Image();
    img.onload = () => {
      setSourceImg(img);
      setOrigName(name);
      setOrigW(img.naturalWidth);
      setOrigH(img.naturalHeight);
      setTargetW(img.naturalWidth);
      setTargetH(img.naturalHeight);
      if (knownSize !== undefined) {
        setOrigSize(knownSize);
      } else {
        fetch(src)
          .then((r) => r.blob())
          .then((b) => setOrigSize(b.size))
          .catch(() => setOrigSize(0));
      }
    };
    img.src = src;
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadImageFromSrc(reader.result, file.name, file.size);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderCompressed = async (
    img: HTMLImageElement,
    w: number,
    h: number,
    q: number,
    mime: 'image/jpeg' | 'image/webp' | 'image/png'
  ): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, w);
    canvas.height = Math.max(1, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mime, q / 100);
    });
  };

  useEffect(() => {
    if (!sourceImg || targetW <= 0 || targetH <= 0) return;
    let cancelled = false;
    setProcessing(true);

    renderCompressed(sourceImg, targetW, targetH, quality, format).then((blob) => {
      if (cancelled || !blob) return;
      const url = URL.createObjectURL(blob);
      setOutUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setOutSize(blob.size);
      setProcessing(false);
    });

    return () => {
      cancelled = true;
    };
  }, [sourceImg, targetW, targetH, quality, format]);

  const handleTargetKb = async (maxKb: number) => {
    if (!sourceImg) return;
    const targetMime = format === 'image/png' ? 'image/jpeg' : format;
    if (format === 'image/png') setFormat('image/jpeg');
    let low = 10;
    let high = 95;
    let bestQ = 60;
    for (let i = 0; i < 6; i++) {
      const mid = Math.round((low + high) / 2);
      const blob = await renderCompressed(sourceImg, targetW, targetH, mid, targetMime);
      if (!blob) break;
      if (blob.size <= maxKb * 1024) {
        bestQ = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    setQuality(bestQ);
  };

  const updateWidth = (val: number) => {
    const w = Math.max(1, Math.min(8000, val));
    setTargetW(w);
    if (lockAspect && origW > 0) {
      setTargetH(Math.max(1, Math.round((w * origH) / origW)));
    }
  };

  const updateHeight = (val: number) => {
    const h = Math.max(1, Math.min(8000, val));
    setTargetH(h);
    if (lockAspect && origH > 0) {
      setTargetW(Math.max(1, Math.round((h * origW) / origH)));
    }
  };

  const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
  const savingsPct = origSize > 0 && outSize > 0 ? ((origSize - outSize) / origSize) * 100 : 0;

  return (
    <div className="space-y-6">
      {!sourceImg ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <ImageIcon className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Drop or Choose an Image to Compress & Resize
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            100% browser HTML5 Canvas processing. Photos never leave your device.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              <Upload className="h-4 w-4" />
              <span>Select Photo</span>
            </button>
            <button
              type="button"
              onClick={() => loadImageFromSrc(createSampleDataUrl(), 'sample-photo.png')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>Load Sample Image</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
          {/* Controls */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200 max-w-[190px]">
                {origName}
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Change Photo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <div>
              <label htmlFor="img-format" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Output Format
              </label>
              <select
                id="img-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as typeof format)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="image/jpeg">JPEG (Best for Photos / Forms)</option>
                <option value="image/webp">WEBP (Smallest Web Size)</option>
                <option value="image/png">PNG (Lossless Transparency)</option>
              </select>
            </div>

            {format !== 'image/png' && (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="img-quality" className="font-medium text-slate-600 dark:text-slate-400">
                    Compression Quality
                  </label>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {quality}%
                  </span>
                </div>
                <input
                  id="img-quality"
                  type="range"
                  min={10}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="mt-2 w-full accent-teal-700"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 self-center">
                    Target:
                  </span>
                  {[100, 200, 500].map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => handleTargetKb(kb)}
                      className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      &lt;{kb}KB
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Resize Dimensions (px)
                </span>
                <button
                  type="button"
                  onClick={() => setLockAspect((a) => !a)}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  {lockAspect ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  <span>{lockAspect ? 'Aspect Locked' : 'Unlocked'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="img-w" className="block text-[11px] text-slate-500">
                    Width
                  </label>
                  <input
                    id="img-w"
                    type="number"
                    min={1}
                    value={targetW}
                    onChange={(e) => updateWidth(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="img-h" className="block text-[11px] text-slate-500">
                    Height
                  </label>
                  <input
                    id="img-h"
                    type="number"
                    min={1}
                    value={targetH}
                    onChange={(e) => updateHeight(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {outUrl && (
              <a
                href={outUrl}
                download={`compressed-${origName.replace(/\.[^.]+$/, '')}.${ext}`}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>Download Compressed Image</span>
              </a>
            )}
          </div>

          {/* Preview & Stats */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-3 gap-4 border-b border-slate-100 dark:border-slate-800 pb-4 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Original</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatBytes(origSize)} · {origW}×{origH}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Compressed</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  {processing ? 'Calculating...' : `${formatBytes(outSize)} · ${targetW}×${targetH}`}
                </p>
              </div>
              <div className="text-right">
                <span className="text-slate-500 dark:text-slate-400">Size Change</span>
                <p
                  className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                    savingsPct >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {savingsPct >= 0 ? `-${savingsPct.toFixed(1)}%` : `+${Math.abs(savingsPct).toFixed(1)}%`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-4 min-h-[260px]">
              {outUrl && (
                <img
                  src={outUrl}
                  alt="Compressed preview"
                  className="max-h-80 max-w-full rounded object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
