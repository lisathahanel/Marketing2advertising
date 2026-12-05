import { ChangeEvent, useRef, useState } from 'react';
import { Upload, FileDown, RotateCw, FilePlus2 } from 'lucide-react';
import {
  createSamplePdfBytes,
  formatPdfBytes,
  parsePageRange,
  PdfMetadataInfo,
  readPdfMetadata,
  rotatePdfPages,
  updatePdfMetadataAndRepair,
} from '../../utils/pdfEngine';
import { compressPdfViaCanvas, renderPdfPages, RenderedPdfPage } from '../../utils/pdfRender';
import { downloadBytes } from '../../utils/download';

export default function PdfCompressRotateTool() {
  const inputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'compress' | 'rotate' | 'metadata'>('compress');
  const [docName, setDocName] = useState('');
  const [docBytes, setDocBytes] = useState<Uint8Array | null>(null);
  const [meta, setMeta] = useState<PdfMetadataInfo | null>(null);
  const [thumbs, setThumbs] = useState<RenderedPdfPage[]>([]);

  // Compress state
  const [preset, setPreset] = useState<'high' | 'balanced' | 'light'>('balanced');
  const [compressedBytes, setCompressedBytes] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);

  // Rotate state
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [rotatePagesExpr, setRotatePagesExpr] = useState('');

  // Metadata / Repair state
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editKeywords, setEditKeywords] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const loadPdf = async (name: string, bytes: Uint8Array) => {
    setBusy(true);
    setStatusMsg('');
    setCompressedBytes(null);
    try {
      const info = await readPdfMetadata(bytes);
      const rendered = await renderPdfPages(bytes, 0.32, 'image/jpeg', 0.8, undefined, 8);
      setDocName(name);
      setDocBytes(bytes);
      setMeta(info);
      setThumbs(rendered);
      setEditTitle(info.title);
      setEditAuthor(info.author);
      setEditSubject(info.subject);
      setEditKeywords(info.keywords);
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ab = await file.arrayBuffer();
    await loadPdf(file.name, new Uint8Array(ab));
    e.target.value = '';
  };

  const runCompress = async () => {
    if (!docBytes) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const out = await compressPdfViaCanvas(docBytes, preset);
      setCompressedBytes(out);
      setStatusMsg(`Optimized PDF ready (${formatPdfBytes(out.byteLength)}).`);
    } finally {
      setBusy(false);
    }
  };

  const runRotate = async () => {
    if (!docBytes || !meta) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const targetIndices = rotatePagesExpr.trim()
        ? parsePageRange(rotatePagesExpr, meta.pageCount)
        : undefined;
      const out = await rotatePdfPages(docBytes, rotateAngle, targetIndices);
      downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-rotated.pdf`);
      setStatusMsg(`Rotated PDF (${rotateAngle}°) downloaded.`);
    } finally {
      setBusy(false);
    }
  };

  const runRepairAndMetadata = async () => {
    if (!docBytes) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const out = await updatePdfMetadataAndRepair(docBytes, {
        title: editTitle,
        author: editAuthor,
        subject: editSubject,
        keywords: editKeywords,
      });
      downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-repaired.pdf`);
      setStatusMsg('Rebuilt PDF structure and saved updated metadata.');
    } finally {
      setBusy(false);
    }
  };

  const origSize = docBytes?.byteLength ?? 0;
  const newSize = compressedBytes?.byteLength ?? 0;
  const diffPct = origSize > 0 && newSize > 0 ? ((origSize - newSize) / origSize) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          {[
            { id: 'compress' as const, label: 'Compress PDF' },
            { id: 'rotate' as const, label: 'Rotate PDF' },
            { id: 'metadata' as const, label: 'Metadata & Repair' },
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
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
          >
            <Upload className="h-4 w-4" />
            <span>{docBytes ? 'Change PDF' : 'Select PDF File'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const sample = await createSamplePdfBytes('Brochure Deck', 3);
              await loadPdf('brochure-deck.pdf', sample);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Load Sample PDF</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleUpload}
            className="hidden"
          />
        </div>

        {meta && (
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {docName} · {meta.pageCount} pages · {formatPdfBytes(origSize)}
          </span>
        )}
      </div>

      {!docBytes ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Upload a PDF or load the sample file to compress, rotate, or rebuild document metadata locally.
          </p>
        </div>
      ) : tab === 'compress' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Compression Level
            </h4>
            <div className="space-y-2">
              {[
                { id: 'high' as const, title: 'Extreme Compression', desc: 'Smallest file size, ideal for portals and email.' },
                { id: 'balanced' as const, title: 'Recommended Balance', desc: 'Good quality with meaningful size reduction.' },
                { id: 'light' as const, title: 'High Visual Clarity', desc: 'Minimal compression, crisp text and diagrams.' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreset(opt.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    preset === opt.id
                      ? 'border-teal-700 bg-teal-50/50 dark:border-teal-500 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{opt.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{opt.desc}</p>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={runCompress}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <span>{busy ? 'Optimizing PDF...' : 'Compress PDF Now'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Original Size</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatPdfBytes(origSize)}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Compressed Size</span>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  {compressedBytes ? formatPdfBytes(newSize) : '—'}
                </p>
              </div>
            </div>

            {compressedBytes ? (
              <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Size change:{' '}
                  <span className="font-mono font-semibold">
                    {diffPct >= 0 ? `-${diffPct.toFixed(1)}% smaller` : `+${Math.abs(diffPct).toFixed(1)}% (vector PDF was already compact)`}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() =>
                    downloadBytes(compressedBytes, `${docName.replace(/\.pdf$/i, '')}-compressed.pdf`)
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  <FileDown className="h-4 w-4" />
                  <span>Download Compressed PDF</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Note: Scanned and photo-heavy PDFs see the largest reductions; clean text-only PDFs are already ultra-compact.
              </p>
            )}
          </div>
        </div>
      ) : tab === 'rotate' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 self-start">
            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Rotation Angle (Clockwise)
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([90, 180, 270] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRotateAngle(deg)}
                    className={`rounded-lg border py-2 font-mono text-xs font-semibold ${
                      rotateAngle === deg
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="rot-pages" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Specific Pages (Optional, blank = All)
              </label>
              <input
                id="rot-pages"
                type="text"
                value={rotatePagesExpr}
                onChange={(e) => setRotatePagesExpr(e.target.value)}
                placeholder={`All 1–${meta?.pageCount ?? 1}`}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="button"
              onClick={runRotate}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <RotateCw className="h-4 w-4" />
              <span>Rotate & Download PDF</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {thumbs.map((t) => {
              const applies =
                !rotatePagesExpr.trim() ||
                parsePageRange(rotatePagesExpr, meta?.pageCount ?? 1).includes(t.pageNumber - 1);
              return (
                <div
                  key={t.pageNumber}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-center"
                >
                  <div className="flex h-40 items-center justify-center overflow-hidden">
                    <img
                      src={t.dataUrl}
                      alt={`Page ${t.pageNumber}`}
                      style={{ transform: applies ? `rotate(${rotateAngle}deg)` : 'none' }}
                      className="max-h-32 max-w-full rounded border border-slate-200 object-contain transition-transform"
                    />
                  </div>
                  <span className="mt-1 block font-mono text-xs text-slate-600 dark:text-slate-400">
                    Page {t.pageNumber} {applies ? `(+${rotateAngle}°)` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-w-2xl">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Edit Document Metadata & Rebuild Cross-Reference Table
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="meta-pdf-title" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Document Title
              </label>
              <input
                id="meta-pdf-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-pdf-author" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Author
              </label>
              <input
                id="meta-pdf-author"
                type="text"
                value={editAuthor}
                onChange={(e) => setEditAuthor(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-pdf-sub" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Subject
              </label>
              <input
                id="meta-pdf-sub"
                type="text"
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-pdf-kw" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Keywords (comma-separated)
              </label>
              <input
                id="meta-pdf-kw"
                type="text"
                value={editKeywords}
                onChange={(e) => setEditKeywords(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={runRepairAndMetadata}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <FileDown className="h-4 w-4" />
            <span>Rebuild Structure & Download PDF</span>
          </button>
        </div>
      )}
    </div>
  );
}
