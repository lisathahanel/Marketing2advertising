import { ChangeEvent, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Upload,
  ArrowUp,
  ArrowDown,
  Trash2,
  FileDown,
  RotateCw,
  FilePlus2,
  Copy,
} from 'lucide-react';
import {
  createSamplePdfBytes,
  extractPdfPages,
  formatPdfBytes,
  mergePdfBuffers,
  organizePdfPages,
  parsePageRange,
  readPdfMetadata,
} from '../../utils/pdfEngine';
import { renderPdfPages, RenderedPdfPage } from '../../utils/pdfRender';
import { downloadBlob, downloadBytes } from '../../utils/download';

interface QueuedPdf {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

interface OrganizeItem {
  id: string;
  sourceIndex: number;
  pageNumber: number;
  thumbnail: string;
  rotation: number;
}

export default function PdfMergeSplitTool() {
  const [tab, setTab] = useState<'merge' | 'split' | 'organize'>('merge');

  // Merge state
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const [mergeList, setMergeList] = useState<QueuedPdf[]>([]);
  const [merging, setMerging] = useState(false);

  // Split & Organize shared single-PDF state
  const singleInputRef = useRef<HTMLInputElement>(null);
  const [docName, setDocName] = useState('');
  const [docBytes, setDocBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbs, setThumbs] = useState<RenderedPdfPage[]>([]);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Split controls
  const [splitMode, setSplitMode] = useState<'range' | 'all-zip'>('range');
  const [rangeExpr, setRangeExpr] = useState('1-2');
  const [splitting, setSplitting] = useState(false);

  // Organize controls
  const [orgItems, setOrgItems] = useState<OrganizeItem[]>([]);
  const [savingOrg, setSavingOrg] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const addPdfToMerge = async (name: string, bytes: Uint8Array) => {
    const meta = await readPdfMetadata(bytes);
    setMergeList((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        bytes,
        pageCount: meta.pageCount,
      },
    ]);
  };

  const handleMergeUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const f of files) {
      const ab = await f.arrayBuffer();
      await addPdfToMerge(f.name, new Uint8Array(ab));
    }
    e.target.value = '';
  };

  const handleAddSampleMerge = async () => {
    const idx = mergeList.length + 1;
    const sample = await createSamplePdfBytes(`Document Part ${idx}`, 2);
    await addPdfToMerge(`sample-part-${idx}.pdf`, sample);
  };

  const moveMerge = (idx: number, dir: -1 | 1) => {
    setMergeList((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const runMerge = async () => {
    if (mergeList.length < 2) return;
    setMerging(true);
    setStatusMsg('');
    try {
      const merged = await mergePdfBuffers(mergeList.map((m) => m.bytes));
      downloadBytes(merged, 'merged-document.pdf');
      setStatusMsg(`Merged ${mergeList.length} PDFs (${formatPdfBytes(merged.byteLength)}).`);
    } finally {
      setMerging(false);
    }
  };

  const loadSinglePdf = async (name: string, bytes: Uint8Array) => {
    setLoadingDoc(true);
    setStatusMsg('');
    try {
      const meta = await readPdfMetadata(bytes);
      const rendered = await renderPdfPages(bytes, 0.35, 'image/jpeg', 0.8, undefined, 24);
      setDocName(name);
      setDocBytes(bytes);
      setPageCount(meta.pageCount);
      setThumbs(rendered);
      setRangeExpr(meta.pageCount > 1 ? `1-${Math.min(2, meta.pageCount)}` : '1');
      setOrgItems(
        Array.from({ length: meta.pageCount }, (_, i) => ({
          id: `pg-${i}-${Date.now()}`,
          sourceIndex: i,
          pageNumber: i + 1,
          thumbnail: rendered[i]?.dataUrl ?? '',
          rotation: 0,
        }))
      );
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleSingleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ab = await file.arrayBuffer();
    await loadSinglePdf(file.name, new Uint8Array(ab));
    e.target.value = '';
  };

  const runSplit = async () => {
    if (!docBytes) return;
    setSplitting(true);
    setStatusMsg('');
    try {
      if (splitMode === 'range') {
        const indices = parsePageRange(rangeExpr, pageCount);
        if (indices.length === 0) {
          setStatusMsg('Enter a valid page range (e.g., 1-2 or 1, 3).');
          return;
        }
        const out = await extractPdfPages(docBytes, indices);
        downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-extracted.pdf`);
        setStatusMsg(`Extracted ${indices.length} page(s) (${formatPdfBytes(out.byteLength)}).`);
      } else {
        const zip = new JSZip();
        for (let i = 0; i < pageCount; i++) {
          const single = await extractPdfPages(docBytes, [i]);
          zip.file(`page-${String(i + 1).padStart(3, '0')}.pdf`, single);
        }
        const blob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(blob, `${docName.replace(/\.pdf$/i, '')}-split-pages.zip`);
        setStatusMsg(`Exported ${pageCount} individual PDFs inside ZIP.`);
      }
    } finally {
      setSplitting(false);
    }
  };

  const moveOrg = (idx: number, dir: -1 | 1) => {
    setOrgItems((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const rotateOrg = (id: string) => {
    setOrgItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, rotation: (item.rotation + 90) % 360 } : item
      )
    );
  };

  const duplicateOrg = (idx: number) => {
    setOrgItems((prev) => {
      const target = prev[idx];
      const copy: OrganizeItem = {
        ...target,
        id: `pg-copy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const removeOrg = (id: string) => {
    if (orgItems.length <= 1) return;
    setOrgItems((prev) => prev.filter((i) => i.id !== id));
  };

  const runSaveOrganized = async () => {
    if (!docBytes || orgItems.length === 0) return;
    setSavingOrg(true);
    setStatusMsg('');
    try {
      const out = await organizePdfPages(
        docBytes,
        orgItems.map((i) => ({ sourceIndex: i.sourceIndex, extraRotationDeg: i.rotation }))
      );
      downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-organized.pdf`);
      setStatusMsg(`Saved organized PDF with ${orgItems.length} pages.`);
    } finally {
      setSavingOrg(false);
    }
  };

  const totalMergePages = mergeList.reduce((acc, item) => acc + item.pageCount, 0);

  return (
    <div className="space-y-6">
      {/* Sub-mode tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          {[
            { id: 'merge' as const, label: 'Merge PDFs' },
            { id: 'split' as const, label: 'Split & Extract Pages' },
            { id: 'organize' as const, label: 'Organize & Delete Pages' },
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
          <span
            data-testid="pdf-merge-split-status"
            className="text-xs font-medium text-emerald-700 dark:text-emerald-400"
          >
            {statusMsg}
          </span>
        )}
      </div>

      {tab === 'merge' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => mergeInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                <Upload className="h-4 w-4" />
                <span>Add PDF Files</span>
              </button>
              <button
                type="button"
                onClick={handleAddSampleMerge}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Add Sample PDF</span>
              </button>
              <input
                ref={mergeInputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={handleMergeUpload}
                className="hidden"
              />
            </div>

            <button
              type="button"
              onClick={runMerge}
              disabled={mergeList.length < 2 || merging}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-teal-700 disabled:opacity-40 transition-colors"
            >
              <FileDown className="h-4 w-4" />
              <span>
                {merging
                  ? 'Merging...'
                  : `Merge ${mergeList.length} PDFs (${totalMergePages} pages)`}
              </span>
            </button>
          </div>

          {mergeList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Add 2 or more PDF documents to reorder and combine them into one file locally.
              </p>
            </div>
          ) : (
            <div
              data-testid="pdf-merge-queue"
              className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              {mergeList.map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between gap-4 p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-slate-400 w-5">{idx + 1}.</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {item.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.pageCount} page{item.pageCount > 1 ? 's' : ''} · {formatPdfBytes(item.bytes.byteLength)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveMerge(idx, -1)}
                      aria-label={`Move ${item.name} up`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveMerge(idx, 1)}
                      aria-label={`Move ${item.name} down`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMergeList((prev) => prev.filter((x) => x.id !== item.id))}
                      aria-label={`Remove ${item.name}`}
                      className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Single PDF Upload Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => singleInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                <Upload className="h-4 w-4" />
                <span>{docBytes ? 'Replace PDF' : 'Select PDF File'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const sample = await createSamplePdfBytes('Quarterly Report', 4);
                  await loadSinglePdf('quarterly-report.pdf', sample);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Load 4-Page Sample PDF</span>
              </button>
              <input
                ref={singleInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleSingleUpload}
                className="hidden"
              />
            </div>

            {docBytes && (
              <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                {docName} · {pageCount} pages · {formatPdfBytes(docBytes.byteLength)}
              </span>
            )}
          </div>

          {!docBytes ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {loadingDoc
                  ? 'Rendering PDF pages locally...'
                  : 'Select a PDF file or load the sample document to split, extract, reorder, or delete pages.'}
              </p>
            </div>
          ) : tab === 'split' ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 self-start">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setSplitMode('range')}
                    className={`rounded py-1.5 text-xs font-semibold ${
                      splitMode === 'range'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Extract Range
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitMode('all-zip')}
                    className={`rounded py-1.5 text-xs font-semibold ${
                      splitMode === 'all-zip'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Split All (ZIP)
                  </button>
                </div>

                {splitMode === 'range' ? (
                  <div>
                    <label htmlFor="split-range" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Pages to Extract (1 to {pageCount})
                    </label>
                    <input
                      id="split-range"
                      type="text"
                      value={rangeExpr}
                      onChange={(e) => setRangeExpr(e.target.value)}
                      placeholder="e.g., 1-2, 4"
                      className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Every page (1–{pageCount}) will be exported as a separate PDF bundled in a single ZIP download.
                  </p>
                )}

                <button
                  type="button"
                  onClick={runSplit}
                  disabled={splitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
                >
                  <FileDown className="h-4 w-4" />
                  <span>{splitting ? 'Processing...' : splitMode === 'range' ? 'Download Extracted PDF' : 'Download Split ZIP'}</span>
                </button>
              </div>

              {/* Visual Page Preview Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {thumbs.map((t) => {
                  const selected =
                    splitMode === 'all-zip' ||
                    parsePageRange(rangeExpr, pageCount).includes(t.pageNumber - 1);
                  return (
                    <div
                      key={t.pageNumber}
                      className={`rounded-xl border p-2.5 text-center transition-colors ${
                        selected
                          ? 'border-teal-600 bg-teal-50/40 dark:border-teal-500 dark:bg-teal-950/20'
                          : 'border-slate-200 bg-white opacity-60 dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <img
                        src={t.dataUrl}
                        alt={`Page ${t.pageNumber}`}
                        className="mx-auto max-h-44 rounded border border-slate-200 dark:border-slate-700 object-contain"
                      />
                      <span className="mt-2 block font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                        Page {t.pageNumber}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Reorder, rotate, duplicate, or remove pages, then export your updated PDF.
                </p>
                <button
                  type="button"
                  onClick={runSaveOrganized}
                  disabled={savingOrg}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
                >
                  <FileDown className="h-4 w-4" />
                  <span>{savingOrg ? 'Building PDF...' : `Save Organized PDF (${orgItems.length} pages)`}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {orgItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                      <span>#{idx + 1} (Orig p.{item.pageNumber})</span>
                      {item.rotation !== 0 && <span>{item.rotation}°</span>}
                    </div>
                    <div className="flex h-40 items-center justify-center rounded bg-slate-50 dark:bg-slate-950 p-2 overflow-hidden">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={`Original page ${item.pageNumber}`}
                          style={{ transform: `rotate(${item.rotation}deg)` }}
                          className="max-h-36 max-w-full object-contain transition-transform"
                        />
                      ) : (
                        <span className="font-mono text-xs text-slate-400">Page {item.pageNumber}</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => moveOrg(idx, -1)}
                        aria-label={`Move page ${idx + 1} left`}
                        className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5 -rotate-90" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveOrg(idx, 1)}
                        aria-label={`Move page ${idx + 1} right`}
                        className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5 -rotate-90" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateOrg(item.id)}
                        aria-label={`Rotate page ${idx + 1}`}
                        className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateOrg(idx)}
                        aria-label={`Duplicate page ${idx + 1}`}
                        className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeOrg(item.id)}
                        disabled={orgItems.length <= 1}
                        aria-label={`Delete page ${idx + 1}`}
                        className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
