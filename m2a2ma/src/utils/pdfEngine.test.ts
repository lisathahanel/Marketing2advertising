import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  createSamplePdfBytes,
  extractPdfPages,
  mergePdfBuffers,
  organizePdfPages,
  parsePageRange,
  readPdfMetadata,
  rotatePdfPages,
  stampSignatureOnPdf,
  updatePdfMetadataAndRepair,
} from './pdfEngine';

test('parsePageRange parses single pages and ranges accurately', () => {
  assert.deepEqual(parsePageRange('1, 3-5, 2', 6), [0, 1, 2, 3, 4]);
  assert.deepEqual(parsePageRange('10-12', 5), []);
});

test('mergePdfBuffers combines multiple PDFs into expected total page count', async () => {
  const a = await createSamplePdfBytes('Doc A', 2);
  const b = await createSamplePdfBytes('Doc B', 3);
  const merged = await mergePdfBuffers([a, b]);
  const doc = await PDFDocument.load(merged);
  assert.equal(doc.getPageCount(), 5);
});

test('extractPdfPages and organizePdfPages reorder, duplicate, and rotate pages', async () => {
  const src = await createSamplePdfBytes('Source', 4);
  const extracted = await extractPdfPages(src, [0, 3]);
  const extractedDoc = await PDFDocument.load(extracted);
  assert.equal(extractedDoc.getPageCount(), 2);

  const organized = await organizePdfPages(src, [
    { sourceIndex: 2, extraRotationDeg: 90 },
    { sourceIndex: 0, extraRotationDeg: 0 },
  ]);
  const orgDoc = await PDFDocument.load(organized);
  assert.equal(orgDoc.getPageCount(), 2);
  assert.equal(orgDoc.getPage(0).getRotation().angle, 90);
});

test('rotatePdfPages rotates selected pages and preserves count', async () => {
  const src = await createSamplePdfBytes('Rotate', 2);
  const rotated = await rotatePdfPages(src, 180, [1]);
  const doc = await PDFDocument.load(rotated);
  assert.equal(doc.getPage(0).getRotation().angle, 0);
  assert.equal(doc.getPage(1).getRotation().angle, 180);
});

test('watermark, page numbers, and metadata repair produce valid PDFs', async () => {
  const src = await createSamplePdfBytes('Report', 2);
  const watermarked = await addWatermarkToPdf(src, {
    text: 'APPROVED',
    fontSize: 40,
    opacity: 0.25,
    rotationDeg: 45,
    colorHex: '#0f766e',
  });
  const numbered = await addPageNumbersToPdf(watermarked, {
    position: 'bottom-center',
    format: 'page-of-n',
    startNumber: 1,
    fontSize: 11,
    margin: 24,
  });
  const updated = await updatePdfMetadataAndRepair(numbered, {
    title: 'Updated Title',
    author: 'QA Engineer',
    subject: 'Testing',
    keywords: 'pdf, test',
  });
  const meta = await readPdfMetadata(updated);
  assert.equal(meta.title, 'Updated Title');
  assert.equal(meta.author, 'QA Engineer');
  assert.equal(meta.pageCount, 2);
});

test('stampSignatureOnPdf embeds PNG bytes onto target page', async () => {
  const src = await createSamplePdfBytes('Contract', 2);
  // Minimal valid 1x1 transparent PNG
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const pngBytes = Uint8Array.from(Buffer.from(pngBase64, 'base64'));
  const signed = await stampSignatureOnPdf(src, pngBytes, 2, 'bottom-right', 25);
  const doc = await PDFDocument.load(signed);
  assert.equal(doc.getPageCount(), 2);
});
