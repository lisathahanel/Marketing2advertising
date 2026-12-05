import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { jsPDF } from 'jspdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export async function renderPdfPages(
  bytes: Uint8Array,
  scale = 0.5,
  mime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.85,
  password?: string,
  maxPages?: number
): Promise<RenderedPdfPage[]> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    password: password || undefined,
  });
  const pdf = await loadingTask.promise;
  const count = maxPages ? Math.min(pdf.numPages, maxPages) : pdf.numPages;
  const results: RenderedPdfPage[] = [];

  for (let p = 1; p <= count; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    results.push({
      pageNumber: p,
      dataUrl: canvas.toDataURL(mime, quality),
      width: canvas.width,
      height: canvas.height,
    });
  }

  return results;
}

export async function extractPdfTextPages(
  bytes: Uint8Array,
  password?: string
): Promise<Array<{ pageNumber: number; text: string }>> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    password: password || undefined,
  });
  const pdf = await loadingTask.promise;
  const pages: Array<{ pageNumber: number; text: string }> = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pages.push({ pageNumber: p, text: strings.join(' ').replace(/\s+/g, ' ').trim() });
  }

  return pages;
}

export async function compressPdfViaCanvas(
  bytes: Uint8Array,
  preset: 'high' | 'balanced' | 'light'
): Promise<Uint8Array> {
  const scale = preset === 'high' ? 1.0 : preset === 'balanced' ? 1.35 : 1.75;
  const quality = preset === 'high' ? 0.5 : preset === 'balanced' ? 0.72 : 0.88;

  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;

  let doc: jsPDF | null = null;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const jpegData = canvas.toDataURL('image/jpeg', quality);
    const wPt = baseVp.width;
    const hPt = baseVp.height;
    const orient = wPt > hPt ? 'landscape' : 'portrait';

    if (!doc) {
      doc = new jsPDF({ orientation: orient, unit: 'pt', format: [wPt, hPt] });
    } else {
      doc.addPage([wPt, hPt], orient);
    }
    doc.addImage(jpegData, 'JPEG', 0, 0, wPt, hPt, undefined, 'FAST');
  }

  if (!doc) return bytes;
  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}

export async function protectPdfWithPassword(
  bytes: Uint8Array,
  userPassword: string,
  ownerPassword: string,
  allowPrint: boolean,
  allowCopy: boolean
): Promise<Uint8Array> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;

  const permissions: Array<'print' | 'copy'> = [];
  if (allowPrint) permissions.push('print');
  if (allowCopy) permissions.push('copy');

  let doc: jsPDF | null = null;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const jpegData = canvas.toDataURL('image/jpeg', 0.9);
    const wPt = baseVp.width;
    const hPt = baseVp.height;
    const orient = wPt > hPt ? 'landscape' : 'portrait';

    if (!doc) {
      doc = new jsPDF({
        orientation: orient,
        unit: 'pt',
        format: [wPt, hPt],
        encryption: {
          userPassword,
          ownerPassword: ownerPassword || userPassword,
          userPermissions: permissions,
        },
      });
    } else {
      doc.addPage([wPt, hPt], orient);
    }
    doc.addImage(jpegData, 'JPEG', 0, 0, wPt, hPt);
  }

  if (!doc) throw new Error('Unable to read PDF pages');
  return new Uint8Array(doc.output('arraybuffer'));
}

export async function unlockPdfWithPassword(
  bytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    password: password || undefined,
  });
  const pdf = await loadingTask.promise;

  let doc: jsPDF | null = null;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const jpegData = canvas.toDataURL('image/jpeg', 0.92);
    const wPt = baseVp.width;
    const hPt = baseVp.height;
    const orient = wPt > hPt ? 'landscape' : 'portrait';

    if (!doc) {
      doc = new jsPDF({ orientation: orient, unit: 'pt', format: [wPt, hPt] });
    } else {
      doc.addPage([wPt, hPt], orient);
    }
    doc.addImage(jpegData, 'JPEG', 0, 0, wPt, hPt);
  }

  if (!doc) throw new Error('Unable to unlock PDF');
  return new Uint8Array(doc.output('arraybuffer'));
}

export function textToPdfBytes(
  title: string,
  bodyText: string,
  pageSize: 'a4' | 'letter' = 'a4',
  fontSize = 11
): Uint8Array {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: pageSize });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxW = pageW - margin * 2;
  let y = margin + 12;

  if (title.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(title.trim(), margin, y);
    y += 28;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(bodyText || ' ', maxW) as string[];
  const lineH = fontSize * 1.45;

  for (const line of lines) {
    if (y + lineH > pageH - margin) {
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += lineH;
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
