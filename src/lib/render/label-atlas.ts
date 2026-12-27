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
import { layOutLabels } from './label-layout';
import type { LabelCell, LabelPage } from './label-layout';
import { GREY, LABEL_ANISOTROPY, LABEL_ATLAS_WIDTH, LABEL_FONT, LABEL_LINE_HEIGHT, LABEL_PADDING } from './render.config';

function setFont(context: CanvasRenderingContext2D, pixels: number): void {
  context.font = LABEL_FONT.replace('{size}', `${pixels}`);
}

function drawCell(context: CanvasRenderingContext2D, cell: LabelCell): void {
  setFont(context, cell.pixels);
  context.textAlign = cell.label.align;
  const inner = cell.width - 2 * LABEL_PADDING;
  const anchor = { left: 0, center: inner / 2, right: inner }[cell.label.align];
  for (const [i, line] of cell.lines.entries()) {
    const middle = (i + 0.5) * cell.pixels * LABEL_LINE_HEIGHT;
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

function buildGeometry(cells: readonly LabelCell[], atlasHeight: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const greys: number[] = [];
  const indices: number[] = [];
  for (const [index, cell] of cells.entries()) {
    const { label } = cell;
    const unitsPerPixel = label.size / cell.pixels;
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

/** One mesh and its texture. */
export interface Labels {
  readonly geometry: BufferGeometry;
  readonly texture: DataTexture;
}

function buildPage(context: CanvasRenderingContext2D, { cells, height }: LabelPage): Labels {
  const { canvas } = context;
  // This also wipes the page before it.
  canvas.width = LABEL_ATLAS_WIDTH;
  canvas.height = height;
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

/**
 * The labels of a room. Most rooms get by with one mesh and one texture. One with a lot of text gets
 * more of them, and smaller letters if need be, but never none. The font has to be loaded first.
 */
export function buildLabels(labels: readonly Label[]): readonly Labels[] {
  if (labels.length === 0) return [];
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (context === null) throw new Error('No 2D canvas.');
  const pages = layOutLabels(labels, (line, pixels) => {
    setFont(context, pixels);
    return context.measureText(line).width;
  });
  return pages.map((page) => buildPage(context, page));
}
