import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

/** Blank space kept at the top of continuation pages and the bottom of pages that continue. */
const PAGE_MARGIN_MM = 10;
const PAGE_NUMBER_AREA_MM = 6;

/**
 * Elements marked with this attribute are never split across pages:
 * a page break may only fall before or after them.
 */
export const PDF_BLOCK_ATTR = 'data-pdf-block';
/** Marks the table header that is repeated at the top of continuation pages. */
export const PDF_REPEAT_HEADER_ATTR = 'data-pdf-repeat-header';
/** Marks the region (table body) in which the repeated header is needed. */
export const PDF_REPEAT_REGION_ATTR = 'data-pdf-repeat-region';

interface Span {
  top: number;
  bottom: number;
}

const spanOf = (el: Element, rootTop: number): Span => {
  const r = el.getBoundingClientRect();
  return { top: r.top - rootTop, bottom: r.bottom - rootTop };
};

/**
 * Splits a document of height `total` into page slices of at most `capacity(pageIndex)`,
 * preferring to cut at one of `cuts` (block boundaries). Returns [start, end] pairs.
 */
export const paginate = (
  total: number,
  cuts: number[],
  capacity: (pageIndex: number, start: number) => number,
  tolerance = 1
): Array<[number, number]> => {
  const sorted = [...new Set(cuts)].sort((a, b) => a - b);
  const pages: Array<[number, number]> = [];
  let start = 0;
  while (total - start > tolerance) {
    const cap = capacity(pages.length, start);
    const limit = start + cap;
    if (limit >= total - tolerance) {
      pages.push([start, total]);
      break;
    }
    // Largest safe cut that fits on this page and makes progress.
    let end = -1;
    for (const c of sorted) {
      if (c > start + tolerance && c <= limit + tolerance) end = c;
      if (c > limit + tolerance) break;
    }
    if (end < 0) end = limit; // a single block taller than a page: hard cut
    pages.push([start, end]);
    start = end;
  }
  return pages;
};

export interface GeneratePdfOptions {
  filename: string;
  /** Canvas scale; 2 gives sharp text without huge files. */
  scale?: number;
}

/**
 * Renders an A4-width element to a multi-page PDF, breaking pages only between
 * elements marked with `data-pdf-block` and repeating the table header on
 * continuation pages.
 */
/** Waits until every image inside `root` has loaded (or failed), so the logo is in the capture. */
const imagesReady = (root: HTMLElement, timeoutMs = 5000) =>
  Promise.race([
    Promise.all(
      Array.from(root.querySelectorAll('img')).map(img =>
        img.complete ? Promise.resolve() : img.decode().catch(() => undefined)
      )
    ),
    new Promise(resolve => setTimeout(resolve, timeoutMs)),
  ]);

export const buildInvoicePdf = async (root: HTMLElement, scale = 2): Promise<jsPDF> => {
  await imagesReady(root);
  const rootRect = root.getBoundingClientRect();
  const widthPx = rootRect.width;
  const pxPerMm = widthPx / A4_WIDTH_MM;
  const totalPx = root.scrollHeight;
  const pageHeightPx = A4_HEIGHT_MM * pxPerMm;
  const marginPx = PAGE_MARGIN_MM * pxPerMm;

  const blocks = Array.from(root.querySelectorAll(`[${PDF_BLOCK_ATTR}]`)).map(el => spanOf(el, rootRect.top));
  const cuts = blocks.flatMap(b => [b.top, b.bottom]);

  const headerEl = root.querySelector(`[${PDF_REPEAT_HEADER_ATTR}]`);
  const regionEl = root.querySelector(`[${PDF_REPEAT_REGION_ATTR}]`);
  const header = headerEl ? spanOf(headerEl, rootRect.top) : null;
  const region = regionEl ? spanOf(regionEl, rootRect.top) : null;
  const headerH = header ? header.bottom - header.top : 0;
  const needsHeader = (start: number) =>
    !!header && !!region && start > region.top + 1 && start < region.bottom - 1;

  const singlePage = totalPx <= pageHeightPx + 1;
  const pages = singlePage
    ? [[0, totalPx] as [number, number]]
    : paginate(totalPx, cuts, (i, start) => {
        const top = i === 0 ? 0 : marginPx;
        const repeated = i > 0 && needsHeader(start) ? headerH : 0;
        return pageHeightPx - top - marginPx - repeated;
      });

  const canvas = await html2canvas(root, {
    scale,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: Math.ceil(widthPx),
    windowHeight: Math.ceil(totalPx),
    scrollX: 0,
    scrollY: 0,
  });
  const k = canvas.width / widthPx; // canvas px per CSS px

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

  pages.forEach(([start, end], i) => {
    if (i > 0) pdf.addPage();
    let yMm = i === 0 ? 0 : PAGE_MARGIN_MM;

    const draw = (fromPx: number, toPx: number) => {
      const h = Math.max(1, Math.round((toPx - fromPx) * k));
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = h;
      const ctx = slice.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, slice.width, h);
      ctx.drawImage(canvas, 0, Math.round(fromPx * k), canvas.width, h, 0, 0, canvas.width, h);
      const hMm = (toPx - fromPx) / pxPerMm;
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, yMm, A4_WIDTH_MM, hMm, undefined, 'FAST');
      yMm += hMm;
    };

    if (i > 0 && header && needsHeader(start)) draw(header.top, header.bottom);
    draw(start, end);

    if (pages.length > 1) {
      pdf.setFontSize(8);
      pdf.setTextColor(140);
      pdf.text(`${i + 1} / ${pages.length}`, A4_WIDTH_MM - PAGE_MARGIN_MM, A4_HEIGHT_MM - PAGE_NUMBER_AREA_MM, {
        align: 'right',
      });
    }
  });

  return pdf;
};

export const downloadInvoicePdf = async (root: HTMLElement, { filename, scale }: GeneratePdfOptions) => {
  const pdf = await buildInvoicePdf(root, scale);
  pdf.save(filename);
};
