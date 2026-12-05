import { ChangeEvent, MouseEvent, TouchEvent, useEffect, useRef, useState } from 'react';
import { Upload, FileDown, Eraser, FilePlus2 } from 'lucide-react';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  createSamplePdfBytes,
  formatPdfBytes,
  PageNumberPosition,
  readPdfMetadata,
  stampSignatureOnPdf,
} from '../../utils/pdfEngine';
import { downloadBytes } from '../../utils/download';

export default function PdfEditSignTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  const [tab, setTab] = useState<'watermark' | 'numbers' | 'sign'>('watermark');
  const [docName, setDocName] = useState('');
  const [docBytes, setDocBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  // Watermark options
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmSize, setWmSize] = useState(48);
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmAngle, setWmAngle] = useState(45);
  const [wmColor, setWmColor] = useState('#0f766e');

  // Page numbers options
  const [pnPosition, setPnPosition] = useState<PageNumberPosition>('bottom-center');
  const [pnFormat, setPnFormat] = useState<'number' | 'page-of-n' | 'slash'>('page-of-n');
  const [pnStart, setPnStart] = useState(1);
  const [pnSize, setPnSize] = useState(11);

  // Signature options
  const [sigPenColor, setSigPenColor] = useState('#0f172a');
  const [sigHasStroke, setSigHasStroke] = useState(false);
  const [sigPage, setSigPage] = useState(1);
  const [sigPlace, setSigPlace] = useState<'bottom-left' | 'bottom-center' | 'bottom-right' | 'center'>('bottom-left');
  const [sigWidthPct, setSigWidthPct] = useState(28);

  useEffect(() => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = sigPenColor;
  }, [sigPenColor, tab]);

  const loadPdf = async (name: string, bytes: Uint8Array) => {
    const meta = await readPdfMetadata(bytes);
    setDocName(name);
    setDocBytes(bytes);
    setPageCount(meta.pageCount);
    setSigPage(1);
    setStatusMsg('');
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ab = await file.arrayBuffer();
    await loadPdf(file.name, new Uint8Array(ab));
    e.target.value = '';
  };

  const applyWatermark = async () => {
    if (!docBytes) return;
    const out = await addWatermarkToPdf(docBytes, {
      text: wmText,
      fontSize: wmSize,
      opacity: wmOpacity,
      rotationDeg: wmAngle,
      colorHex: wmColor,
    });
    downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-watermarked.pdf`);
    setStatusMsg('Watermarked PDF downloaded.');
  };

  const applyPageNumbers = async () => {
    if (!docBytes) return;
    const out = await addPageNumbersToPdf(docBytes, {
      position: pnPosition,
      format: pnFormat,
      startNumber: pnStart,
      fontSize: pnSize,
      margin: 24,
    });
    downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-numbered.pdf`);
    setStatusMsg('Numbered PDF downloaded.');
  };

  const getCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawMouse = (e: MouseEvent<HTMLCanvasElement>) => {
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    ctx.strokeStyle = sigPenColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
    setSigHasStroke(true);
  };

  const moveDrawMouse = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const startDrawTouch = (e: TouchEvent<HTMLCanvasElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(t.clientX, t.clientY);
    ctx.strokeStyle = sigPenColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
    setSigHasStroke(true);
  };

  const moveDrawTouch = (e: TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(t.clientX, t.clientY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = () => {
    isDrawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setSigHasStroke(false);
  };

  const stampTypedSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = sigPenColor;
    ctx.font = 'italic 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A. Meridian', canvas.width / 2, canvas.height / 2);
    setSigHasStroke(true);
  };

  const applySignature = async () => {
    if (!docBytes || !sigCanvasRef.current) return;
    const blob = await new Promise<Blob | null>((res) =>
      sigCanvasRef.current!.toBlob((b) => res(b), 'image/png')
    );
    if (!blob) return;
    const sigBytes = new Uint8Array(await blob.arrayBuffer());
    const out = await stampSignatureOnPdf(docBytes, sigBytes, sigPage, sigPlace, sigWidthPct);
    downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-signed.pdf`);
    setStatusMsg(`Stamped signature onto page ${sigPage}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          {[
            { id: 'watermark' as const, label: 'Watermark PDF' },
            { id: 'numbers' as const, label: 'Page Numbers' },
            { id: 'sign' as const, label: 'Sign PDF' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setStatusMsg('');
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {statusMsg}
          </span>
        )}
      </div>

      {/* File Loader */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Upload className="h-4 w-4" />
            <span>{docBytes ? 'Change PDF' : 'Select PDF File'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const sample = await createSamplePdfBytes('Agreement Draft', 2);
              await loadPdf('agreement-draft.pdf', sample);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Load Sample Agreement</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleUpload}
            className="hidden"
          />
        </div>

        {docBytes && (
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {docName} · {pageCount} pages · {formatPdfBytes(docBytes.byteLength)}
          </span>
        )}
      </div>

      {!docBytes ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select a PDF file or load the sample agreement to add watermarks, page numbers, or your signature.
          </p>
        </div>
      ) : tab === 'watermark' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-w-2xl">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="wm-text" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Watermark Text
              </label>
              <input
                id="wm-text"
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="wm-color" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Color
              </label>
              <input
                id="wm-color"
                type="color"
                value={wmColor}
                onChange={(e) => setWmColor(e.target.value)}
                className="mt-1.5 h-10 w-full cursor-pointer rounded border border-slate-200 dark:border-slate-700 bg-transparent p-0.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="wm-size" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Font Size ({wmSize}pt)
              </label>
              <input
                id="wm-size"
                type="range"
                min={18}
                max={96}
                value={wmSize}
                onChange={(e) => setWmSize(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
            <div>
              <label htmlFor="wm-opacity" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Opacity ({Math.round(wmOpacity * 100)}%)
              </label>
              <input
                id="wm-opacity"
                type="range"
                min={0.05}
                max={0.8}
                step={0.05}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
            <div>
              <label htmlFor="wm-angle" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Angle ({wmAngle}°)
              </label>
              <input
                id="wm-angle"
                type="range"
                min={-60}
                max={60}
                step={15}
                value={wmAngle}
                onChange={(e) => setWmAngle(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={applyWatermark}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <FileDown className="h-4 w-4" />
            <span>Stamp Watermark & Download PDF</span>
          </button>
        </div>
      ) : tab === 'numbers' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-w-2xl">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pn-pos" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Placement Position
              </label>
              <select
                id="pn-pos"
                value={pnPosition}
                onChange={(e) => setPnPosition(e.target.value as PageNumberPosition)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
              </select>
            </div>
            <div>
              <label htmlFor="pn-fmt" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Format Style
              </label>
              <select
                id="pn-fmt"
                value={pnFormat}
                onChange={(e) => setPnFormat(e.target.value as typeof pnFormat)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="page-of-n">Page 1 of {pageCount}</option>
                <option value="slash">1 / {pageCount}</option>
                <option value="number">1, 2, 3...</option>
              </select>
            </div>
            <div>
              <label htmlFor="pn-start" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Starting Number
              </label>
              <input
                id="pn-start"
                type="number"
                min={1}
                value={pnStart}
                onChange={(e) => setPnStart(Math.max(1, Number(e.target.value)))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="pn-size" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Font Size (pt)
              </label>
              <input
                id="pn-size"
                type="number"
                min={8}
                max={24}
                value={pnSize}
                onChange={(e) => setPnSize(Math.max(8, Math.min(24, Number(e.target.value))))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={applyPageNumbers}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <FileDown className="h-4 w-4" />
            <span>Insert Page Numbers & Download PDF</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Draw Your Signature Below (Mouse or Touch)
              </span>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Signature Ink Color"
                  type="color"
                  value={sigPenColor}
                  onChange={(e) => setSigPenColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-transparent p-0"
                />
                <button
                  type="button"
                  onClick={stampTypedSignature}
                  className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Insert Sample Signature
                </button>
                <button
                  type="button"
                  onClick={clearSignature}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <canvas
              ref={sigCanvasRef}
              width={560}
              height={180}
              onMouseDown={startDrawMouse}
              onMouseMove={moveDrawMouse}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              onTouchStart={startDrawTouch}
              onTouchMove={moveDrawTouch}
              onTouchEnd={endDraw}
              className="w-full h-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white cursor-crosshair touch-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 self-start">
            <div>
              <label htmlFor="sig-page" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Target Page (1–{pageCount})
              </label>
              <input
                id="sig-page"
                type="number"
                min={1}
                max={pageCount}
                value={sigPage}
                onChange={(e) => setSigPage(Math.max(1, Math.min(pageCount, Number(e.target.value))))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="sig-place" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Placement
              </label>
              <select
                id="sig-place"
                value={sigPlace}
                onChange={(e) => setSigPlace(e.target.value as typeof sigPlace)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="bottom-left">Bottom Left (Signature Line)</option>
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="center">Page Center</option>
              </select>
            </div>

            <div>
              <label htmlFor="sig-width" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Signature Size ({sigWidthPct}% page width)
              </label>
              <input
                id="sig-width"
                type="range"
                min={14}
                max={50}
                value={sigWidthPct}
                onChange={(e) => setSigWidthPct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <button
              type="button"
              onClick={applySignature}
              disabled={!sigHasStroke}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-40"
            >
              <FileDown className="h-4 w-4" />
              <span>Stamp Signature & Download</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
