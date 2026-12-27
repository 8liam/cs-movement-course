import type { Label } from '../room/room.types';
import {
  LABEL_ATLAS_MAX_HEIGHT,
  LABEL_ATLAS_MAX_PAGES,
  LABEL_ATLAS_WIDTH,
  LABEL_LEAST_PIXELS,
  LABEL_LINE_HEIGHT,
  LABEL_MAX_PIXELS,
  LABEL_MIN_PIXELS,
  LABEL_PADDING,
  LABEL_PIXELS_PER_UNIT,
  LABEL_SHRINK,
} from './render.config';

/** A label's rectangle on its page, in pixels. */
export interface LabelCell {
  readonly label: Label;
  readonly lines: readonly string[];
  /** Height of the font. */
  readonly pixels: number;
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
}

/** One texture. */
export interface LabelPage {
  readonly cells: readonly LabelCell[];
  readonly height: number;
}

type Size = Omit<LabelCell, 'x' | 'y'>;
/** How wide a line is in a font of so many pixels. */
type WidthOf = (line: string, pixels: number) => number;

const ROOM = { width: LABEL_ATLAS_WIDTH - 2 * LABEL_PADDING, height: LABEL_ATLAS_MAX_HEIGHT - 2 * LABEL_PADDING } as const;

function heightOf(lines: readonly string[], pixels: number): number {
  return Math.ceil(lines.length * pixels * LABEL_LINE_HEIGHT);
}

/** One that is larger than a whole page shrinks until it fits. */
function measure(label: Label, shrink: number, widthOf: WidthOf): Size {
  const lines = label.text.split('\n');
  const wanted = Math.round(label.size * LABEL_PIXELS_PER_UNIT);
  const usual = Math.max(LABEL_MIN_PIXELS, Math.min(LABEL_MAX_PIXELS, wanted));
  let pixels = Math.max(LABEL_LEAST_PIXELS, Math.floor(usual * shrink));
  const widest = (): number => Math.max(...lines.map((line) => widthOf(line, pixels)));
  let width = widest();
  const over = Math.max(width / ROOM.width, heightOf(lines, pixels) / ROOM.height);
  if (over > 1) {
    pixels = Math.max(1, Math.floor(pixels / over));
    width = Math.min(widest(), ROOM.width);
  }
  return {
    label,
    lines,
    pixels,
    width: Math.ceil(width) + 2 * LABEL_PADDING,
    height: Math.min(heightOf(lines, pixels), ROOM.height) + 2 * LABEL_PADDING,
  };
}

/** Rows of cells, tallest first, on as many pages as they need. */
function pack(sizes: readonly Size[]): LabelPage[] {
  const pages: { cells: LabelCell[]; height: number }[] = [];
  let page: (typeof pages)[number] | undefined;
  let [x, y, row] = [0, 0, 0];
  for (const size of sizes.toSorted((a, b) => b.height - a.height)) {
    if (x + size.width > LABEL_ATLAS_WIDTH) {
      x = 0;
      y += row;
      row = 0;
    }
    if (page === undefined || y + size.height > LABEL_ATLAS_MAX_HEIGHT) {
      page = { cells: [], height: 0 };
      pages.push(page);
      [x, y, row] = [0, 0, 0];
    }
    page.cells.push({ ...size, x, y });
    x += size.width;
    row = Math.max(row, size.height);
    page.height = Math.max(page.height, Math.ceil((y + row) / 4) * 4);
  }
  return pages;
}

/** Puts every label on a page. However much text there is, all of it is there in the end. */
export function layOutLabels(labels: readonly Label[], widthOf: WidthOf): readonly LabelPage[] {
  let shrink = 1;
  let pages = pack(labels.map((label) => measure(label, shrink, widthOf)));
  while (pages.length > LABEL_ATLAS_MAX_PAGES && shrink * LABEL_MAX_PIXELS > LABEL_LEAST_PIXELS) {
    shrink *= LABEL_SHRINK;
    pages = pack(labels.map((label) => measure(label, shrink, widthOf)));
  }
  return pages;
}
