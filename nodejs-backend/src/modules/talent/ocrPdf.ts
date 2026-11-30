import { createCanvas } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';
import { logger } from '../../config/logger';

// eslint-disable-next-line @typescript-eslint/no-implied-eval
type RenderParams = Parameters<import('pdfjs-dist').PDFPageProxy['render']>[0];
const importEsm = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<unknown>;

// Render every page of a PDF buffer to PNG buffers using pdfjs-dist + @napi-rs/canvas
async function pdfToImages(buffer: Buffer): Promise<Buffer[]> {
  // pdfjs-dist v6 ships ES modules only (legacy/build/pdf.mjs is the Node build). A real import() is needed: tsc
  // (module commonjs) would turn a plain import() into require().
  const pdfjs = (await importEsm('pdfjs-dist/legacy/build/pdf.mjs')) as typeof import('pdfjs-dist');

  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useWorkerFetch: false, isEvalSupported: false } as Parameters<typeof pdfjs.getDocument>[0]).promise;
  const images: Buffer[] = [];
  const SCALE = 2.5; // higher = better OCR accuracy, slower

  for (let p = 1; p <= Math.min(doc.numPages, 4); p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: SCALE });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');

    // Fill white background (pdfjs renders transparent by default)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas: canvas as unknown as RenderParams["canvas"],
      canvasContext: ctx as unknown as RenderParams["canvasContext"],
      viewport,
    } as RenderParams).promise;

    images.push(canvas.toBuffer('image/png'));
  }
  return images;
}

export async function ocrPdf(buffer: Buffer): Promise<string> {
  logger.info('[ocr] starting OCR on scanned PDF');
  const images = await pdfToImages(buffer);
  if (!images.length) return '';

  const worker = await createWorker('eng', 1, {
    // suppress verbose tesseract logs
    logger: () => {},
  });

  const parts: string[] = [];
  for (const img of images) {
    const { data: { text } } = await worker.recognize(img);
    parts.push(text);
  }
  await worker.terminate();

  const combined = parts.join('\n');
  logger.info(`[ocr] extracted ${combined.length} chars from ${images.length} page(s)`);
  return combined;
}
