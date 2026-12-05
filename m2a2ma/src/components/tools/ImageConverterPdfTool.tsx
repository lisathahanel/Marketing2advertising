import { ChangeEvent, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Upload, ArrowUp, ArrowDown, Trash2, FileDown, ImagePlus } from 'lucide-react';

interface QueuedImage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}

function makeSamplePageDataUrl(pageNumber: number): string {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 1200;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = pageNumber % 2 === 0 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 900, 18);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(`Document Scan — Page ${pageNumber}`, 72, 140);
    ctx.fillStyle = '#475569';
    ctx.font = '24px sans-serif';
    ctx.fillText('Generated locally via HTML5 Canvas for instant conversion & PDF merge.', 72, 200);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 260, 756, 820);
  }
  return c.toDataURL('image/jpeg', 0.9);
}

export default function ImageConverterPdfTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [targetFormat, setTargetFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/webp');
  const [pdfPageSize, setPdfPageSize] = useState<'a4' | 'letter'>('a4');
  const [pdfOrientation, setPdfOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [pdfMarginMm, setPdfMarginMm] = useState<number>(10);

  const addDataUrl = (name: string, dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      setItems((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name,
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
        },
      ]);
    };
    img.src = dataUrl;
  };

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          addDataUrl(file.name, reader.result);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const downloadSingleConverted = (item: QueuedImage) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = item.width;
      c.height = item.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      if (targetFormat === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(img, 0, 0);
      c.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const ext = targetFormat === 'image/png' ? 'png' : targetFormat === 'image/webp' ? 'webp' : 'jpg';
          a.href = url;
          a.download = `${item.name.replace(/\.[^.]+$/, '')}.${ext}`;
          a.click();
          URL.revokeObjectURL(url);
        },
        targetFormat,
        0.92
      );
    };
    img.src = item.dataUrl;
  };

  const mergeToPdf = () => {
    if (items.length === 0) return;
    const doc = new jsPDF({
      orientation: pdfOrientation,
      unit: 'mm',
      format: pdfPageSize,
    });

    items.forEach((item, idx) => {
      if (idx > 0) doc.addPage();
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const availW = pageW - pdfMarginMm * 2;
      const availH = pageH - pdfMarginMm * 2;

      const ratio = Math.min(availW / item.width, availH / item.height);
      const drawW = item.width * ratio;
      const drawH = item.height * ratio;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      const isPng = item.dataUrl.startsWith('data:image/png');
      doc.addImage(item.dataUrl, isPng ? 'PNG' : 'JPEG', x, y, drawW, drawH);
    });

    doc.save('merged-documents.pdf');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
          >
            <Upload className="h-4 w-4" />
            <span>Add Images</span>
          </button>
          <button
            type="button"
            onClick={() => addDataUrl(`scan-page-${items.length + 1}.jpg`, makeSamplePageDataUrl(items.length + 1))}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ImagePlus className="h-4 w-4" />
            <span>Add Sample Page</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFiles}
            className="hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="conv-fmt" className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Convert To:
            </label>
            <select
              id="conv-fmt"
              value={targetFormat}
              onChange={(e) => setTargetFormat(e.target.value as typeof targetFormat)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPG</option>
              <option value="image/webp">WEBP</option>
            </select>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No images queued yet. Add PNG, JPG, or WEBP files to convert formats or merge them into a multi-page PDF.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {items.map((item, idx) => (
              <div key={item.id} className="flex items-center justify-between gap-4 p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-slate-400 w-5">{idx + 1}.</span>
                  <img
                    src={item.dataUrl}
                    alt={item.name}
                    className="h-12 w-12 rounded border border-slate-200 dark:border-slate-700 object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {item.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {item.width} × {item.height} px
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadSingleConverted(item)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Save {targetFormat.split('/')[1].toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    aria-label={`Move ${item.name} up`}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    aria-label={`Move ${item.name} down`}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 self-start">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Merge {items.length} Image{items.length > 1 ? 's' : ''} into Single PDF
            </h4>
            <div>
              <label htmlFor="pdf-size" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Page Size
              </label>
              <select
                id="pdf-size"
                value={pdfPageSize}
                onChange={(e) => setPdfPageSize(e.target.value as 'a4' | 'letter')}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">US Letter (8.5 × 11 in)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pdf-orient" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Orientation
              </label>
              <select
                id="pdf-orient"
                value={pdfOrientation}
                onChange={(e) => setPdfOrientation(e.target.value as 'portrait' | 'landscape')}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label htmlFor="pdf-margin" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Page Margin (mm)
              </label>
              <input
                id="pdf-margin"
                type="number"
                min={0}
                max={40}
                value={pdfMarginMm}
                onChange={(e) => setPdfMarginMm(Math.max(0, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="button"
              onClick={mergeToPdf}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              <FileDown className="h-4 w-4" />
              <span>Download Merged PDF</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
