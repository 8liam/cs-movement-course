import { boundsOf, convexFromPoints, boxCorners } from '../../../lib/geometry/convex';
import type { Box, Convex, Point } from '../../../lib/geometry/geometry.types';
import { cross, dot, length, scale } from '../../../lib/geometry/vector';
import { laidPart, shapesOf } from '../../../lib/editor/bounds';
import { newItem } from '../../../lib/editor/new-items';
import type { NewKind } from '../../../lib/editor/new-items.config';
import { COLOURS } from '../../../lib/editor-view/view.config';
import { emptyMap } from '../../../lib/map-file/empty-map';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { PICTURE, PICTURE_COLOURS, PICTURE_EYE, PICTURE_LIGHT } from './palette.config';

const SVG = 'http://www.w3.org/2000/svg';
type Paint = readonly [number, number, number];

function unit(point: Point): Point {
  return scale(point, 1 / length(point));
}

const EYE = unit(PICTURE_EYE);
const RIGHT = unit(cross([0, 1, 0], EYE));
const UP = cross(EYE, RIGHT);
const LIGHT = unit(PICTURE_LIGHT);

interface Pane {
  readonly points: readonly Point[];
  readonly colour: string;
}

function depth({ points }: Convex['faces'][number]): number {
  return points.reduce((sum, point) => sum + dot(point, EYE), 0) / points.length;
}

/** Those sides that can be seen, from the back to the front. */
function panesOf(pieces: readonly Convex[], paint: Paint, cover: number): Pane[] {
  const faces = pieces.flatMap((piece) => piece.faces).filter(({ normal }) => cover < 1 || dot(normal, EYE) > 1e-3);
  return faces.toSorted((a, b) => depth(a) - depth(b)).map(({ points, normal }) => {
    const shade = cover < 1 ? 1 : 0.62 + 0.38 * Math.max(0, dot(normal, LIGHT));
    return { points, colour: `rgb(${paint.map((value) => Math.round(value * shade)).join(' ')} / ${cover})` };
  });
}

const PAPER: Paint = [246, 249, 255];
const SLOPE: Paint = [104, 122, 150];
const WATER: Paint = [96, 160, 232];
const BOOSTER: Paint = [70, 126, 236];
const MOVES = 'rgb(21 88 207)';
const PUSHES = 'rgb(255 255 255 / 0.92)';
const DARK: Paint = [120, 134, 158];

function paintOf(kind: NewKind): Paint {
  if (kind === 'water') return WATER;
  if (kind === 'ladder') return DARK;
  if (kind === 'booster') return BOOSTER;
  return kind.startsWith('ramp') || kind.startsWith('bend') ? SLOPE : PAPER;
}

/** Arrows on the top: to both sides for what goes to and fro, and three in a row for what pushes. */
function marksOf(kind: NewKind, { min, max }: Box): Pane[] {
  if (kind !== 'platform' && kind !== 'booster') return [];
  const [x, z] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
  const [wide, long] = [(max[0] - min[0]) / 2, (max[2] - min[2]) / 2];
  /** From -1 to 1 across and along the top. Ahead is -Z. */
  const on = (across: number, ahead: number): Point => [x + across * wide, max[1], z - ahead * long];
  if (kind === 'booster') {
    return [-0.75, -0.1, 0.55].map((at) => ({
      colour: PUSHES,
      points: [on(-0.6, at - 0.25), on(0, at + 0.2), on(0.6, at - 0.25), on(0.6, at), on(0, at + 0.45), on(-0.6, at)],
    }));
  }
  const head = (way: 1 | -1): Pane => ({ colour: MOVES, points: [on(-0.42, way * 0.4), on(0, way * 0.9), on(0.42, way * 0.4)] });
  return [head(1), head(-1), { colour: MOVES, points: [on(-0.14, -0.42), on(-0.14, 0.42), on(0.14, 0.42), on(0.14, -0.42)] }];
}

function shapeOf(kind: NewKind, mode: MapFile['mode']): Pane[] {
  const map = emptyMap(mode);
  const { parts: [part], zones: [zone] } = newItem(map, kind, { at: [0, 0, 0], normal: [0, 1, 0], yaw: 0 }, 1);
  if (part !== undefined) {
    const { laid, bounds } = laidPart(part);
    return [...panesOf(shapesOf(laid), paintOf(kind), 1), ...marksOf(kind, bounds)];
  }
  return zone === undefined ? [] : panesOf([convexFromPoints(boxCorners(zone))], COLOURS.zones[zone.type], PICTURE_COLOURS.zone);
}

function pane(points: readonly Point[], fill: string): SVGPolygonElement {
  const node = document.createElementNS(SVG, 'polygon');
  node.setAttribute('points', points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
  node.setAttribute('fill', fill);
  return node;
}

/** A small picture of a part, drawn from the part itself. */
export function pictureOf(kind: NewKind, mode: MapFile['mode']): SVGSVGElement {
  const { width, height, rim } = PICTURE;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('aria-hidden', 'true');
  if (kind === 'floor-sign' || kind === 'wall-sign') {
    const letter = document.createElementNS(SVG, 'text');
    letter.textContent = 'Aa';
    letter.setAttribute('x', String(width / 2));
    letter.setAttribute('y', String(height * 0.72));
    letter.setAttribute('text-anchor', 'middle');
    if (kind === 'floor-sign') letter.setAttribute('transform', `translate(${width * 0.27} ${height * 0.3}) skewX(-28) scale(1 0.62)`);
    svg.append(letter);
    return svg;
  }
  const flat = shapeOf(kind, mode).map(({ points, colour }) => ({ colour, points: points.map((point): Point => [dot(point, RIGHT), -dot(point, UP), 0]) }));
  const { min, max } = boundsOf(flat.flatMap(({ points }) => points));
  const size = Math.min((width - rim * 2) / (max[0] - min[0]), (height - rim * 2) / (max[1] - min[1]));
  const [left, top] = [(width - (max[0] - min[0]) * size) / 2, (height - (max[1] - min[1]) * size) / 2];
  svg.append(...flat.map(({ points, colour }) => pane(points.map(([x, y]): Point => [left + (x - min[0]) * size, top + (y - min[1]) * size, 0]), colour)));
  return svg;
}
