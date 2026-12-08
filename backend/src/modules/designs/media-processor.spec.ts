import { PDFDocument, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PREVIEW_WIDTH, processDrawing, renderToWebp } from './media-processor.js';

async function samplePdf(pages: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i += 1) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`Mat bang tang ${i}`, { x: 50, y: 760, size: 24, font });
    page.drawRectangle({ x: 50, y: 100, width: 400, height: 600, borderWidth: 2 });
  }
  return pdf.save();
}

describe('media processor', () => {
  it('turns a render into a WebP no wider than 2400 px', async () => {
    const png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#E6F0FF' } }).png().toBuffer();
    const result = await renderToWebp(png);
    expect(result.width).toBe(2400);
    expect(result.height).toBe(1600);
    expect((await sharp(result.webp).metadata()).format).toBe('webp');
  });

  it('makes watermarked previews of the first pages and stamps every page of the PDF download', async () => {
    const source = 'Tải từ nhadepqua.com.vn/kts-a-tk5 · Bản vẽ tham khảo';
    const result = await processDrawing(await samplePdf(3), 'application/pdf', source, 2);
    expect(result.pageCount).toBe(3);
    expect(result.previews).toHaveLength(2);
    const meta = await sharp(result.previews[0]).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(PREVIEW_WIDTH);
    const stamped = await PDFDocument.load(result.download);
    expect(stamped.getPageCount()).toBe(3);
    expect(result.download.length).toBeGreaterThan(1000);
  }, 30_000);

  it('handles an image drawing: one preview, download in the same format', async () => {
    const jpg = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#FFFFFF' } }).jpeg().toBuffer();
    const result = await processDrawing(jpg, 'image/jpeg', 'nhadepqua.com.vn', 6);
    expect(result.pageCount).toBe(1);
    expect(result.previews).toHaveLength(1);
    expect((await sharp(result.download).metadata()).format).toBe('jpeg');
  });

  it('changes the preview pixels (watermark drawn)', async () => {
    const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#FFFFFF' } }).jpeg().toBuffer();
    const result = await processDrawing(jpg, 'image/jpeg', 'x', 6);
    const { channels } = await sharp(result.previews[0]).stats();
    expect(channels[0].min).toBeLessThan(250);
  });
});
