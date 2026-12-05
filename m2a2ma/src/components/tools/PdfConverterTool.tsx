import { ChangeEvent, useRef, useState } from 'react';
import JSZip from 'jszip';
import { Upload, FileDown, Copy, Check, FilePlus2 } from 'lucide-react';
import { createSamplePdfBytes, formatPdfBytes } from '../../utils/pdfEngine';
import {
  extractPdfTextPages,
  renderPdfPages,
  RenderedPdfPage,
  textToPdfBytes,
} from '../../utils/pdfRender';
import { downloadBlob, downloadBytes } from '../../utils/download';

export default function PdfConverterTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'to-image' | 'to-text' | 'text-to-pdf'>('to-image');

  const [docName, setDocName] = useState('');
  const [docBytes, setDocBytes] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);

  // PDF -> JPG/PNG
  const [imgMime, setImgMime] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [renderScale, setRenderScale] = useState<number>(1.5);
  const [renderedImages, setRenderedImages] = useState<RenderedPdfPage[]>([]);

  // PDF -> Text/HTML
  const [extractedPages, setExtractedPages] = useState<Array<{ pageNumber: number; text: string }>>([]);
  const [copiedText, setCopiedText] = useState(false);

  // Text / HTML -> PDF
  const [docTitle, setDocTitle] = useState('Project Brief & Notes');
  const [bodyContent, setBodyContent] = useState(
    'Executive Summary\n\nAll files processed inside marketing2advertising stay strictly inside your local browser session. Use this converter to format notes, reports, or plain HTML text into a clean downloadable PDF.'
  );
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [fontSize, setFontSize] = useState(11);

  const loadPdf = async (name: string, bytes: Uint8Array) => {
    setBusy(true);
    setDocName(name);
    setDocBytes(bytes);
    try {
      const [imgs, txt] = await Promise.all([
        renderPdfPages(bytes, renderScale, imgMime, 0.92, undefined, 20),
        extractPdfTextPages(bytes),
      ]);
      setRenderedImages(imgs);
      setExtractedPages(txt);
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

  const reRenderImages = async (nextMime: 'image/jpeg' | 'image/png', nextScale: number) => {
    setImgMime(nextMime);
    setRenderScale(nextScale);
    if (!docBytes) return;
    setBusy(true);
    try {
      const imgs = await renderPdfPages(docBytes, nextScale, nextMime, 0.92, undefined, 20);
      setRenderedImages(imgs);
    } finally {
      setBusy(false);
    }
  };

  const downloadAllImagesZip = async () => {
    if (renderedImages.length === 0) return;
    const zip = new JSZip();
    const ext = imgMime === 'image/png' ? 'png' : 'jpg';
    for (const pg of renderedImages) {
      const base64 = pg.dataUrl.split(',')[1];
      zip.file(`page-${String(pg.pageNumber).padStart(3, '0')}.${ext}`, base64, { base64: true });
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `${docName.replace(/\.pdf$/i, '')}-images.zip`);
  };

  const fullText = extractedPages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n');

  const downloadExtractedTxt = () => {
    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `${docName.replace(/\.pdf$/i, '')}.txt`);
  };

  const downloadExtractedHtml = () => {
    const body = extractedPages
      .map(
        (p) =>
          `<section><h2>Page ${p.pageNumber}</h2><p>${p.text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')}</p></section>`
      )
      .join('\n');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${docName}</title></head><body>${body}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    downloadBlob(blob, `${docName.replace(/\.pdf$/i, '')}.html`);
  };

  const copyExtracted = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleGeneratePdfFromText = () => {
    const stripped = bodyContent.replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ');
    const bytes = textToPdfBytes(docTitle, stripped, pageSize, fontSize);
    downloadBytes(bytes, `${(docTitle || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        {[
          { id: 'to-image' as const, label: 'PDF to JPG / PNG' },
          { id: 'to-text' as const, label: 'PDF to Text / HTML' },
          { id: 'text-to-pdf' as const, label: 'Text / HTML to PDF' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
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

      {tab !== 'text-to-pdf' && (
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
                const sample = await createSamplePdfBytes('Invoice Summary', 2);
                await loadPdf('invoice-summary.pdf', sample);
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

          {docBytes && (
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {docName} · {formatPdfBytes(docBytes.byteLength)}
            </span>
          )}
        </div>
      )}

      {tab === 'to-image' && (
        <>
          {!docBytes ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Upload a PDF or load the sample PDF to export every page as crisp JPG or PNG images.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label htmlFor="pdf-img-fmt" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Format:
                    </label>
                    <select
                      id="pdf-img-fmt"
                      value={imgMime}
                      onChange={(e) => reRenderImages(e.target.value as 'image/jpeg' | 'image/png', renderScale)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="image/jpeg">JPG</option>
                      <option value="image/png">PNG</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="pdf-img-dpi" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Resolution:
                    </label>
                    <select
                      id="pdf-img-dpi"
                      value={renderScale}
                      onChange={(e) => reRenderImages(imgMime, Number(e.target.value))}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value={1}>Standard (1x)</option>
                      <option value={1.5}>High (1.5x)</option>
                      <option value={2.5}>Print Ultra (2.5x)</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={downloadAllImagesZip}
                  disabled={busy || renderedImages.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <FileDown className="h-4 w-4" />
                  <span>{busy ? 'Rendering...' : `Download All (${renderedImages.length}) as ZIP`}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {renderedImages.map((img) => {
                  const ext = imgMime === 'image/png' ? 'png' : 'jpg';
                  return (
                    <div
                      key={img.pageNumber}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3"
                    >
                      <img
                        src={img.dataUrl}
                        alt={`Page ${img.pageNumber}`}
                        className="w-full max-h-64 rounded border border-slate-100 dark:border-slate-800 object-contain bg-slate-50 dark:bg-slate-950"
                      />
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          Page {img.pageNumber} ({img.width}×{img.height})
                        </span>
                        <a
                          href={img.dataUrl}
                          download={`page-${img.pageNumber}.${ext}`}
                          className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          Save {ext.toUpperCase()}
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'to-text' && (
        <>
          {!docBytes ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Upload a PDF to extract all text locally and export as TXT or HTML.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Extracted {extractedPages.length} page(s)
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyExtracted}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {copiedText ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedText ? 'Copied' : 'Copy Text'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadExtractedTxt}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Download .TXT
                  </button>
                  <button
                    type="button"
                    onClick={downloadExtractedHtml}
                    className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Download .HTML
                  </button>
                </div>
              </div>
              <textarea
                rows={10}
                readOnly
                value={fullText}
                aria-label="Extracted PDF text"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-800 dark:text-slate-200"
              />
            </div>
          )}
        </>
      )}

      {tab === 'text-to-pdf' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <label htmlFor="t2p-title" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Document Heading
              </label>
              <input
                id="t2p-title"
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="t2p-body" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Text or HTML Content
              </label>
              <textarea
                id="t2p-body"
                rows={9}
                value={bodyContent}
                onChange={(e) => setBodyContent(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 self-start">
            <div>
              <label htmlFor="t2p-size" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Page Size
              </label>
              <select
                id="t2p-size"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
            </div>
            <div>
              <label htmlFor="t2p-font" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Body Font Size (pt)
              </label>
              <input
                id="t2p-font"
                type="number"
                min={8}
                max={24}
                value={fontSize}
                onChange={(e) => setFontSize(Math.max(8, Math.min(24, Number(e.target.value))))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="button"
              onClick={handleGeneratePdfFromText}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <FileDown className="h-4 w-4" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
