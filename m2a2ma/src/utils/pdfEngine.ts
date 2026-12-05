import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export function formatPdfBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Parses a human page range expression like "1-3, 5, 7-8" into 0-based unique sorted indices.
 */
export function parsePageRange(expr: string, totalPages: number): number[] {
  const result = new Set<number>();
  const parts = expr
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const dashMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (dashMatch) {
      const rawA = Number(dashMatch[1]);
      const rawB = Number(dashMatch[2]);
      const low = Math.min(rawA, rawB);
      const high = Math.max(rawA, rawB);
      const start = Math.max(1, low);
      const end = Math.min(totalPages, high);
      for (let p = start; p <= end; p++) {
        result.add(p - 1);
      }
    } else {
      const single = Number(part);
      if (Number.isInteger(single) && single >= 1 && single <= totalPages) {
        result.add(single - 1);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

/**
 * Generates a crisp multi-page sample PDF locally so users can test any PDF tool immediately.
 */
export async function createSamplePdfBytes(
  title = 'marketing2advertising Sample Document',
  pageCount = 3
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor('marketing2advertising');
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 0,
      y: height - 16,
      width,
      height: 16,
      color: rgb(0.06, 0.46, 0.43),
    });

    page.drawText(`${title} — Page ${i + 1}`, {
      x: 54,
      y: height - 88,
      size: 22,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });

    page.drawText(
      `Section ${i + 1}.0 · Generated locally in your browser for testing PDF workflows.`,
      {
        x: 54,
        y: height - 122,
        size: 11,
        font: fontReg,
        color: rgb(0.28, 0.33, 0.41),
      }
    );

    // Draw clean placeholder document lines
    for (let line = 0; line < 8; line++) {
      const y = height - 180 - line * 36;
      page.drawRectangle({
        x: 54,
        y,
        width: line % 3 === 2 ? 320 : 487,
        height: 10,
        color: rgb(0.92, 0.94, 0.96),
      });
    }

    page.drawText('Signature Line: _______________________________', {
      x: 54,
      y: 120,
      size: 11,
      font: fontReg,
      color: rgb(0.2, 0.25, 0.33),
    });
  }

  return doc.save();
}

export async function mergePdfBuffers(buffers: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export async function extractPdfPages(
  buf: Uint8Array,
  zeroBasedIndices: number[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buf, { ignoreEncryption: true });
  const total = src.getPageCount();
  const safeIndices = zeroBasedIndices.filter((i) => i >= 0 && i < total);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, safeIndices);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export interface OrganizePageInstruction {
  sourceIndex: number; // 0-based
  extraRotationDeg: number; // 0, 90, 180, 270
}

export async function organizePdfPages(
  buf: Uint8Array,
  instructions: OrganizePageInstruction[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buf, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const total = src.getPageCount();

  for (const item of instructions) {
    if (item.sourceIndex < 0 || item.sourceIndex >= total) continue;
    const [copiedPage] = await out.copyPages(src, [item.sourceIndex]);
    if (item.extraRotationDeg !== 0) {
      const current = copiedPage.getRotation().angle;
      copiedPage.setRotation(degrees((current + item.extraRotationDeg) % 360));
    }
    out.addPage(copiedPage);
  }
  return out.save();
}

export async function rotatePdfPages(
  buf: Uint8Array,
  rotationDeg: 90 | 180 | 270,
  targetZeroBasedIndices?: number[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targets =
    targetZeroBasedIndices && targetZeroBasedIndices.length > 0
      ? new Set(targetZeroBasedIndices)
      : null;

  pages.forEach((page, idx) => {
    if (!targets || targets.has(idx)) {
      const cur = page.getRotation().angle;
      page.setRotation(degrees((cur + rotationDeg) % 360));
    }
  });

  return doc.save();
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.1, 0.1, 0.1];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

export interface WatermarkOptions {
  text: string;
  fontSize: number;
  opacity: number;
  rotationDeg: number;
  colorHex: string;
}

export async function addWatermarkToPdf(
  buf: Uint8Array,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const [r, g, b] = hexToRgbTuple(opts.colorHex);
  const text = opts.text.trim() || 'CONFIDENTIAL';

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, opts.fontSize);
    page.drawText(text, {
      x: Math.max(24, width / 2 - textWidth * 0.35),
      y: height / 2,
      size: opts.fontSize,
      font,
      color: rgb(r, g, b),
      opacity: Math.min(1, Math.max(0.05, opts.opacity)),
      rotate: degrees(opts.rotationDeg),
    });
  }
  return doc.save();
}

export type PageNumberPosition =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-center'
  | 'top-right'
  | 'top-left';

export interface PageNumberOptions {
  position: PageNumberPosition;
  format: 'number' | 'page-of-n' | 'slash';
  startNumber: number;
  fontSize: number;
  margin: number;
}

export async function addPageNumbersToPdf(
  buf: Uint8Array,
  opts: PageNumberOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const num = opts.startNumber + idx;
    const label =
      opts.format === 'page-of-n'
        ? `Page ${num} of ${total + opts.startNumber - 1}`
        : opts.format === 'slash'
        ? `${num} / ${total + opts.startNumber - 1}`
        : `${num}`;

    const textW = font.widthOfTextAtSize(label, opts.fontSize);
    const margin = Math.max(10, opts.margin);

    let x = width / 2 - textW / 2;
    if (opts.position.endsWith('left')) x = margin;
    if (opts.position.endsWith('right')) x = width - textW - margin;

    const y = opts.position.startsWith('top') ? height - margin - opts.fontSize : margin;

    page.drawText(label, {
      x,
      y,
      size: opts.fontSize,
      font,
      color: rgb(0.15, 0.2, 0.28),
    });
  });

  return doc.save();
}

export async function stampSignatureOnPdf(
  buf: Uint8Array,
  signaturePngBytes: Uint8Array,
  targetPageOneBased: number,
  placement: 'bottom-left' | 'bottom-center' | 'bottom-right' | 'center',
  widthPct = 28
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const img = await doc.embedPng(signaturePngBytes);
  const pages = doc.getPages();
  const idx = Math.min(pages.length - 1, Math.max(0, targetPageOneBased - 1));
  const page = pages[idx];
  const { width, height } = page.getSize();

  const drawW = (width * Math.min(60, Math.max(10, widthPct))) / 100;
  const drawH = (drawW * img.height) / Math.max(1, img.width);
  const margin = 48;

  let x = margin;
  let y = 80;
  if (placement === 'bottom-center') x = (width - drawW) / 2;
  if (placement === 'bottom-right') x = width - drawW - margin;
  if (placement === 'center') {
    x = (width - drawW) / 2;
    y = (height - drawH) / 2;
  }

  page.drawImage(img, { x, y, width: drawW, height: drawH });
  return doc.save();
}

export interface PdfMetadataInfo {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  pageCount: number;
}

export async function readPdfMetadata(buf: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    pageCount: doc.getPageCount(),
  };
}

export async function updatePdfMetadataAndRepair(
  buf: Uint8Array,
  meta: Omit<PdfMetadataInfo, 'pageCount'>
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buf, { ignoreEncryption: true });
  const rebuilt = await PDFDocument.create();
  const copied = await rebuilt.copyPages(src, src.getPageIndices());
  copied.forEach((p) => rebuilt.addPage(p));
  rebuilt.setTitle(meta.title);
  rebuilt.setAuthor(meta.author);
  rebuilt.setSubject(meta.subject);
  if (meta.keywords.trim()) {
    rebuilt.setKeywords(meta.keywords.split(',').map((k) => k.trim()).filter(Boolean));
  }
  rebuilt.setProducer('marketing2advertising PDF Engine');
  return rebuilt.save();
}
