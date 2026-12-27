import type { Point } from '../geometry/geometry.types';
import { EXACT_PARTS, MOST_PLACES, TIDY_PLACES } from './editor.config';

function hasNoRest(value: number): boolean {
  return Number.isInteger(value * EXACT_PARTS);
}

/** How many decimals a number is written with. */
function placesOf(value: number): number {
  const [digits = '', power] = String(value).split('e');
  const written = digits.split('.')[1]?.length ?? 0;
  return power === undefined ? written : Math.max(0, written - Number(power));
}

/**
 * Adds two numbers the way they are written: 0.1 and 0.2 make 0.3. Whole units stay whole, and adding 0
 * changes nothing.
 */
export function plus(a: number, b: number): number {
  const sum = a + b + 0;
  if (b === 0 || (hasNoRest(a) && hasNoRest(b))) return sum;
  const places = Math.max(placesOf(a), placesOf(b));
  return places > MOST_PLACES ? sum : Number(sum.toFixed(places)) + 0;
}

export function minus(a: number, b: number): number {
  return plus(a, -b);
}

export function plusPoint(a: Point, b: Point): Point {
  return [plus(a[0], b[0]), plus(a[1], b[1]), plus(a[2], b[2])];
}

/** Cuts off what a turn or a mouse leaves behind the decimals that matter. */
export function tidy(value: number, places: number = TIDY_PLACES): number {
  return Number(value.toFixed(places)) + 0;
}

export function tidyPoint([x, y, z]: Point): Point {
  return [tidy(x), tidy(y), tidy(z)];
}

/** The line of the grid that is closest. */
export function snap(value: number, grid: number): number {
  return Math.round(value / grid) * grid + 0;
}

/**
 * How far something at `from` really moves when a hand moves it by `by`. It stops on the lines of the grid,
 * counted from the middle of the map, and at the place it came from, so a number off the grid is not
 * lost by touching it. Without a grid it goes anywhere.
 */
export function slide(from: number, by: number, grid: number | null): number {
  if (by === 0) return 0;
  const wanted = from + by;
  if (grid === null) return minus(tidy(wanted), from);
  const line = snap(wanted, grid);
  return Math.abs(by) <= Math.abs(wanted - line) ? 0 : minus(line, from);
}

/**
 * The amount closest to `wanted` that is allowed, in steps from 0, for something that is allowed up to
 * some point and not beyond it.
 */
export function furthest(wanted: number, step: number, isAllowed: (amount: number) => boolean): number {
  if (wanted === 0 || isAllowed(wanted)) return wanted;
  const direction = Math.sign(wanted);
  let good = 0;
  let bad = Math.ceil(Math.abs(wanted) / step);
  while (bad - good > 1) {
    const middle = Math.floor((good + bad) / 2);
    if (isAllowed(middle * step * direction)) good = middle;
    else bad = middle;
  }
  return good * step * direction + 0;
}

/**
 * The number closest to `wanted` in whole steps. The one it came from counts as well, so a number between
 * the steps is not lost by touching it. Without a step it goes anywhere.
 */
export function stepTo(from: number, wanted: number, step: number | null, places: number = TIDY_PLACES): number {
  if (step === null) return tidy(wanted, places);
  const line = tidy(snap(wanted, step), MOST_PLACES);
  return Math.abs(wanted - from) <= Math.abs(wanted - line) ? from : line;
}
