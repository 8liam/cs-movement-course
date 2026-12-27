import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  UnsignedByteType,
} from 'three';
import type { Point } from '../geometry/geometry.types';
import { add, scale } from '../geometry/vector';
import type { Label } from '../room/room.types';
import {
  GREY,
  LABEL_ANISOTROPY,
  LABEL_ATLAS_MAX_HEIGHT,
  LABEL_ATLAS_WIDTH,
  LABEL_FONT,
  LABEL_LINE_HEIGHT,
  LABEL_MAX_PIXELS,
  LABEL_MIN_PIXELS,
  LABEL_PADDING,
  LABEL_PIXELS_PER_UNIT,
} from './render.config';

/** A label's rectangle in the atlas, in pixels. */
interface Cell {
  readonly label: Label;
  readonly lines: readonly string[];
  readonly fontPixels: number;
  readonly width: number;
  readonly height: number;
  x: number;
  y: number;
}

function fontPixels(size: number): number {
  const wanted = Math.round(size * LABEL_PIXELS_PER_UNIT);
  return Math.max(LABEL_MIN_PIXELS, Math.min(LABEL_MAX_PIXELS, wanted));
}

function setFont(context: CanvasRenderingContext2D, pixels: number): void {
  context.font = LABEL_FONT.replace('{size}', `${pixels}`);
}

function measure(context: CanvasRenderingContext2D, label: Label): Cell {
  const lines = label.text.split('\n');
  let pixels = fontPixels(label.size);
  const widest = (): number => {
    setFont(context, pixels);
    return Math.max(...lines.map((line) => context.measureText(line).width));
  };
  let width = widest();
  const room = LABEL_ATLAS_WIDTH - 2 * LABEL_PADDING;
  if (width > room) {
    pixels = Math.floor((pixels * room) / width);
    width = widest();
  }
  return {
    label,
    lines,
    fontPixels: pixels,
    width: Math.ceil(width) + 2 * LABEL_PADDING,
    height: Math.ceil(lines.length * pixels * LABEL_LINE_HEIGHT) + 2 * LABEL_PADDING,
    x: 0,
    y: 0,
  };
}

/** Rows of cells, tallest first. Returns the height used. */
function pack(cells: Cell[]): number {
  let x = 0;
  let y = 0;
  let row = 0;
  for (const cell of cells.toSorted((a, b) => b.height - a.height)) {
    if (x + cell.width > LABEL_ATLAS_WIDTH) {
      x = 0;
      y += row;
      row = 0;
    }
    cell.x = x;
    cell.y = y;
    x += cell.width;
    row = Math.max(row, cell.height);
  }
  return y + row;
}

function drawCell(context: CanvasRenderingContext2D, cell: Cell): void {
  setFont(context, cell.fontPixels);
  context.textAlign = cell.label.align;
  const inner = cell.width - 2 * LABEL_PADDING;
  const anchor = { left: 0, center: inner / 2, right: inner }[cell.label.align];
  for (const [i, line] of cell.lines.entries()) {
    const middle = (i + 0.5) * cell.fontPixels * LABEL_LINE_HEIGHT;
    context.fillText(line, cell.x + LABEL_PADDING + anchor, cell.y + LABEL_PADDING + middle);
  }
}

/** The reader's right and up on the surface the label is painted on. */
function labelAxes({ yaw, on }: Label): { right: Point; up: Point } {
  const angle = (yaw * Math.PI) / 180;
  const right: Point = [Math.cos(angle), 0, -Math.sin(angle)];
  const forward: Point = [-Math.sin(angle), 0, -Math.cos(angle)];
  return { right, up: on === 'floor' ? forward : [0, 1, 0] };
}

function buildGeometry(cells: readonly Cell[], atlasHeight: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const greys: number[] = [];
  const indices: number[] = [];
  for (const [index, cell] of cells.entries()) {
    const { label } = cell;
    const unitsPerPixel = label.size / cell.fontPixels;
    const width = cell.width * unitsPerPixel;
    const height = cell.height * unitsPerPixel;
    const pad = LABEL_PADDING * unitsPerPixel;
    const left = { left: -pad, center: -width / 2, right: pad - width }[label.align];
    const { right, up } = labelAxes(label);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const across = scale(right, left + u * width);
      const along = scale(up, (0.5 - v) * height);
      positions.push(...add(label.at, add(across, along)));
      uvs.push((cell.x + u * cell.width) / LABEL_ATLAS_WIDTH, (cell.y + v * cell.height) / atlasHeight);
      greys.push(label.tone === 'ink' ? GREY.ink : GREY.paper);
    }
    const first = index * 4;
    indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute('grey', new BufferAttribute(new Float32Array(greys), 1));
  geometry.setIndex(indices);
  return geometry;
}

/** One byte per pixel is enough for coverage, a quarter of what a canvas texture takes. */
function toTexture(context: CanvasRenderingContext2D, width: number, height: number): DataTexture {
  const { data } = context.getImageData(0, 0, width, height);
  const coverage = new Uint8Array(width * height);
  for (let i = 0; i < coverage.length; i++) coverage[i] = data[i * 4] ?? 0;
  const texture = new DataTexture(coverage, width, height, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = LABEL_ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

export interface Labels {
  readonly geometry: BufferGeometry;
  readonly texture: DataTexture;
}

/** The labels of a room as one mesh and one texture, or null when it has none. The font has to be loaded first. */
export function buildLabels(labels: readonly Label[]): Labels | null {
  if (labels.length === 0) return null;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) throw new Error('No 2D canvas.');
  const cells = labels.map((label) => measure(context, label));
  const used = pack(cells);
  if (used > LABEL_ATLAS_MAX_HEIGHT) throw new Error('Too much text in one room.');
  canvas.width = LABEL_ATLAS_WIDTH;
  canvas.height = Math.ceil(used / 4) * 4;
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.textBaseline = 'middle';
  for (const cell of cells) drawCell(context, cell);
  return {
    geometry: buildGeometry(cells, canvas.height),
    texture: toTexture(context, canvas.width, canvas.height),
  };
}
