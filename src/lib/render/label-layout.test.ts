import { describe, expect, it } from 'vitest';
import { LIMITS } from '../map-file/map-file.config';
import type { Label } from '../room/room.types';
import { layOutLabels } from './label-layout';
import type { LabelPage } from './label-layout';
import { LABEL_ATLAS_MAX_HEIGHT, LABEL_ATLAS_MAX_PAGES, LABEL_ATLAS_WIDTH } from './render.config';

/** About as wide as the letters of the font. */
const widthOf = (line: string, pixels: number): number => line.length * pixels * 0.45;

function labels(count: number, text: string, size = 24): Label[] {
  return Array.from({ length: count }, () => ({ text, at: [0, 0, 0], on: 'floor', yaw: 0, size, align: 'center', tone: 'ink' }));
}

/** Every label is on a page, inside of it and over no other. */
function expectAll(pages: readonly LabelPage[], count: number): void {
  expect(pages.reduce((sum, { cells }) => sum + cells.length, 0)).toBe(count);
  for (const { cells, height } of pages) {
    expect(height).toBeLessThanOrEqual(LABEL_ATLAS_MAX_HEIGHT);
    for (const cell of cells) {
      expect(cell.x + cell.width).toBeLessThanOrEqual(LABEL_ATLAS_WIDTH);
      expect(cell.y + cell.height).toBeLessThanOrEqual(height);
      expect(cell.pixels).toBeGreaterThanOrEqual(1);
    }
    let bottom = 0;
    for (const y of [...new Set(cells.map((cell) => cell.y))].toSorted((a, b) => a - b)) {
      const row = cells.filter((cell) => cell.y === y);
      expect(y).toBeGreaterThanOrEqual(bottom);
      bottom = y + Math.max(...row.map((cell) => cell.height));
      let right = 0;
      for (const { x, width } of row.toSorted((a, b) => a.x - b.x)) {
        expect(x).toBeGreaterThanOrEqual(right);
        right = x + width;
      }
    }
  }
}

describe('the text of a room', () => {
  it('fits on one page in full size, as long as it is not much', () => {
    const pages = layOutLabels(labels(20, 'First hop'), widthOf);
    expectAll(pages, 20);
    expect(pages.length).toBe(1);
    expect(pages[0]?.cells[0]?.pixels).toBe(38);
  });

  it('goes on another page when there are many large signs', () => {
    const pages = layOutLabels(labels(120, 'A long line of text on a wall', 1024), widthOf);
    expectAll(pages, 120);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0]?.cells[0]?.pixels).toBe(112);
  });

  it('gets smaller instead of breaking, up to the most a map can have', () => {
    for (const text of ['W'.repeat(LIMITS.text), 'a\n'.repeat(LIMITS.text / 2), '\n'.repeat(LIMITS.text)]) {
      const pages = layOutLabels(labels(LIMITS.signs, text, LIMITS.signSize), widthOf);
      expectAll(pages, LIMITS.signs);
      expect(pages.length).toBeLessThanOrEqual(LABEL_ATLAS_MAX_PAGES);
    }
  });

  it('has nothing to do without any', () => {
    expect(layOutLabels([], widthOf)).toEqual([]);
  });
});
