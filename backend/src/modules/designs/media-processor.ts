import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GlobalFonts, createCanvas, loadImage, type Canvas, type SKRSContext2D } from '@napi-rs/canvas';
import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import { PDFDocument, rgb } from 'pdf-lib';
import sharp from 'sharp';

/*
 * Files the worker makes from design uploads (UC-DESIGN-05, 11, BR-D1):
 * - render: WebP for the public pages
 * - drawing: watermarked WebP previews of the first pages (public), and a copy of the
 *   original stamped with the source (private, what "Tải bản vẽ" gives).
 * Fonts come with pdfjs-dist (Liberation Sans covers Vietnamese), so servers need none.
 */

const require = createRequire(import.meta.url);
const PDFJS_DIR = dirname(require.resolve('pdfjs-dist/package.json'));
const FONT_DIR = join(PDFJS_DIR, 'standard_fonts');
const FONT_FAMILY = 'NdqWatermark';
let fontReady = false;

function ensureFont(): void {
  if (fontReady) return;
  GlobalFonts.registerFromPath(join(FONT_DIR, 'LiberationSans-Bold.ttf'), FONT_FAMILY);
  fontReady = true;
}

export const RENDER_MAX_WIDTH = 2400;
export const PREVIEW_WIDTH = 1600;
export const WATERMARK_TEXT = 'nhadepqua.com.vn';

export interface ProcessedRender {
  webp: Buffer;
  width: number;
  height: number;
}

export async function renderToWebp(input: Uint8Array): Promise<ProcessedRender> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: RENDER_MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { webp: data, width: info.width, height: info.height };
}

export interface ProcessedDrawing {
  /** Watermarked WebP page images, at most `maxPages` */
  previews: Buffer[];
  pageCount: number;
  /** Original with a source line on every page, same format */
  download: Buffer;
}

/**
 * `source` is printed on every page of the download, e.g.
 * "Tải từ nhadepqua.com.vn/kts-a-tk5 · Bản vẽ tham khảo".
 */
export async function processDrawing(
  input: Uint8Array,
  mimeType: string,
  source: string,
  maxPages: number,
): Promise<ProcessedDrawing> {
  ensureFont();
  if (mimeType === 'application/pdf') {
    const [previews, stamped] = await Promise.all([pdfPreviews(input, maxPages), stampPdf(input, source)]);
    return { previews: previews.images, pageCount: previews.pageCount, download: stamped };
  }
  const normalized = await sharp(input).rotate().png().toBuffer();
  const image = await loadImage(normalized);
  const preview = scaledCanvas(image.width, image.height, PREVIEW_WIDTH);
  preview.ctx.drawImage(image, 0, 0, preview.canvas.width, preview.canvas.height);
  watermark(preview.ctx, preview.canvas);

  const full = createCanvas(image.width, image.height);
  const fullCtx = full.getContext('2d');
  fullCtx.drawImage(image, 0, 0);
  stampFooter(fullCtx, full, source);
  const format = mimeType === 'image/png' ? 'image/png' : mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  return {
    previews: [await preview.canvas.encode('webp', 80)],
    pageCount: 1,
    download: format === 'image/png' ? await full.encode('png') : format === 'image/webp' ? await full.encode('webp', 90) : await full.encode('jpeg', 92),
  };
}

async function pdfPreviews(input: Uint8Array, maxPages: number): Promise<{ images: Buffer[]; pageCount: number }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: new Uint8Array(input),
    disableFontFace: true,
    standardFontDataUrl: `${pathToFileURL(FONT_DIR).href}/`,
  });
  try {
    const document = await task.promise;
    const images: Buffer[] = [];
    for (let number = 1; number <= Math.min(document.numPages, maxPages); number += 1) {
      const page = await document.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PREVIEW_WIDTH / base.width });
      const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // pdf.js accepts any 2D context with the canvas API; @napi-rs/canvas provides one.
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport })
        .promise;
      watermark(ctx, canvas);
      images.push(await canvas.encode('webp', 80));
      page.cleanup();
    }
    return { images, pageCount: document.numPages };
  } finally {
    await task.destroy();
  }
}

async function stampPdf(input: Uint8Array, source: string): Promise<Buffer> {
  const pdf = await PDFDocument.load(input, { ignoreEncryption: true });
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(join(FONT_DIR, 'LiberationSans-Regular.ttf')), { subset: true });
  const size = 8;
  for (const page of pdf.getPages()) {
    const { width } = page.getSize();
    const textWidth = font.widthOfTextAtSize(source, size);
    page.drawText(source, {
      x: Math.max(12, width - textWidth - 18),
      y: 10,
      size,
      font,
      color: rgb(0, 62 / 255, 156 / 255),
      opacity: 0.8,
    });
  }
  return Buffer.from(await pdf.save());
}

function scaledCanvas(width: number, height: number, target: number): { canvas: Canvas; ctx: SKRSContext2D } {
  const scale = Math.min(1, target / width);
  const canvas = createCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  return { canvas, ctx: canvas.getContext('2d') };
}

/** Diagonal repeated site name over the whole page (light, still readable drawing). */
function watermark(ctx: SKRSContext2D, canvas: Canvas): void {
  const size = Math.max(18, Math.round(canvas.width / 22));
  ctx.save();
  ctx.font = `${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(0, 62, 156, 0.16)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-Math.PI / 6);
  const stepX = size * 12;
  const stepY = size * 5;
  const reach = Math.hypot(canvas.width, canvas.height);
  for (let y = -reach; y <= reach; y += stepY) {
    for (let x = -reach; x <= reach; x += stepX) {
      ctx.fillText(WATERMARK_TEXT, x + ((y / stepY) % 2 ? stepX / 2 : 0), y);
    }
  }
  ctx.restore();
}

function stampFooter(ctx: SKRSContext2D, canvas: Canvas, source: string): void {
  const size = Math.max(12, Math.round(canvas.width / 90));
  ctx.save();
  ctx.font = `${size}px ${FONT_FAMILY}`;
  const padding = size * 0.6;
  const width = ctx.measureText(source).width + padding * 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(canvas.width - width - padding, canvas.height - size * 2 - padding, width, size * 2);
  ctx.fillStyle = '#003E9C';
  ctx.textBaseline = 'middle';
  ctx.fillText(source, canvas.width - width, canvas.height - size - padding);
  ctx.restore();
}
