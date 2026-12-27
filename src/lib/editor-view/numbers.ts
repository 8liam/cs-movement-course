import type { Box, Point } from '../geometry/geometry.types';
import { AXIS_LETTERS } from './view.config';

/** A number for people: three decimals at most, and none that say nothing. */
export function plain(value: number): string {
  return String(Number(value.toFixed(3)) + 0);
}

/** How far something moved, like `X +64  Z -32`. */
export function movedText(by: Point): string {
  const parts = by.flatMap((value, axis) => (value === 0 ? [] : [`${AXIS_LETTERS[axis] ?? ''} ${value > 0 ? '+' : ''}${plain(value)}`]));
  return parts.length === 0 ? 'Not moved' : parts.join('  ');
}

export function pointText(point: Point): string {
  return point.map(plain).join('  ');
}

/** Width, height and depth, like `128 x 16 x 128`. */
export function sizeText({ min, max }: Box): string {
  return [0, 1, 2].map((axis) => plain((max[axis] ?? 0) - (min[axis] ?? 0))).join(' x ');
}
