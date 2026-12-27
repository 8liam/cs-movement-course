import { turnerOf } from '../geometry/turn';
import type { Point } from '../geometry/geometry.types';
import { LIMITS, WARNING_LIMITS } from '../map-file/map-file.config';
import type { MapFile, RampPart } from '../map-file/map-file.types';
import { countPieces, isRampTooShort, layRamp, leastRampLength, mostRampTurn, rampTurn } from '../room/ramp';
import { BACK_WIDTH, LEAST_PIECE, PROPOSAL_STEPS } from '../room/ramp.config';
import type { Cursor } from '../room/ramp.types';
import { addItems } from './commands';
import type { Edit } from './editor.types';
import { SLOPE_PLACES } from './editor.config';
import { furthest, stepTo, tidy } from './exact';
import { BEND_STEP, FREE_STEPS, RAMP_STOPS, RAMP_WARNINGS, SLOPE_STEP, WAY_STEP } from './ramp-numbers.config';
import type { RampKey } from './ramp-numbers.config';
import { plainYaw } from './turn-thing';

/** What is left of a rounding error on the way to the end of a ramp. */
const ROUNDING = 1e-9;
const SETTLED_PLACES = 6;

/** A number that a ramp can have, and why it is not the one that was asked for. */
export interface Fitted {
  readonly value: number;
  readonly why: string | null;
}

export function rampNumber(part: RampPart, key: RampKey): number {
  switch (key) {
    case 'fallAtEnd':
      return part.fallAtEnd ?? part.fall;
    case 'back':
      return part.back ?? BACK_WIDTH;
    case 'turn':
    case 'yaw':
      return part[key] ?? 0;
    default:
      return part[key];
  }
}

/** The ramp with one other number. One that says the same as leaving it out is left out. */
export function withRampNumber(part: RampPart, key: RampKey, value: number): RampPart {
  if (key === 'yaw') return { ...part, yaw: plainYaw(value) };
  if ((key === 'turn' && value === 0) || (key === 'fallAtEnd' && value === part.fall)) {
    const plain = { ...part };
    delete plain[key];
    return plain;
  }
  return { ...part, [key]: value };
}

/** Degrees, slopes and units each have steps of their own. `grid` is null while nothing snaps. */
function stepOf(key: RampKey, grid: number | null): { readonly step: number | null; readonly least: number; readonly places: number } {
  switch (key) {
    case 'turn':
      return { step: grid === null ? null : BEND_STEP, least: FREE_STEPS.degrees, places: 1 };
    case 'yaw':
      return { step: grid === null ? null : WAY_STEP, least: FREE_STEPS.degrees, places: 1 };
    case 'fall':
    case 'fallAtEnd':
    case 'steepness':
      return { step: grid === null ? null : SLOPE_STEP, least: FREE_STEPS.slope, places: SLOPE_PLACES };
    default:
      return { step: grid, least: FREE_STEPS.units, places: 2 };
  }
}

function between(value: number, low: number, high: number, step: number): Fitted {
  if (value < low) return { value: tidy(Math.ceil(low / step) * step), why: RAMP_STOPS.atLeast(low) };
  return value > high ? { value: tidy(Math.floor(high / step) * step), why: RAMP_STOPS.atMost(high) } : { value, why: null };
}

/** How wide the inside of the bend can be, down to 0.01. */
function mostReach(part: RampPart): number {
  const bend = (Math.abs(rampTurn(part)) * Math.PI) / 180;
  return Math.floor(((part.length - countPieces(part) * LEAST_PIECE) / bend) * PROPOSAL_STEPS) / PROPOSAL_STEPS;
}

/**
 * The number closest to `wanted` that this ramp can have, on the grid. The same rules as those of the
 * format, so that a hand stops where they do and hears why.
 */
export function fitRamp(part: RampPart, key: RampKey, wanted: number, grid: number | null): Fitted {
  const { step, least, places } = stepOf(key, grid);
  const value = stepTo(rampNumber(part, key), wanted, step, places);
  const stop = step ?? least;
  const isFine = (amount: number): boolean => !isRampTooShort(withRampNumber(part, key, amount));
  switch (key) {
    case 'length': {
      const low = leastRampLength(part);
      const fitted = between(value, low, LIMITS.coordinate, stop);
      return value < low && rampTurn(part) !== 0 ? { ...fitted, why: RAMP_STOPS.tooShort(String(tidy(Math.abs(rampTurn(part)))), low) } : fitted;
    }
    case 'turn': {
      const fitted = between(value, -LIMITS.turn, LIMITS.turn, stop);
      if (isFine(fitted.value)) return fitted;
      const most = mostRampTurn({ ...part, turn: fitted.value });
      return { value: tidy(furthest(fitted.value, stop, isFine)), why: RAMP_STOPS.mostTurn(String(tidy(part.length)), most) };
    }
    case 'width':
    case 'back': {
      const fitted = between(value, key === 'back' ? 0 : LIMITS.leastSize, LIMITS.coordinate, stop);
      if (isFine(fitted.value)) return fitted;
      return { value: tidy(furthest(fitted.value, stop, isFine)), why: RAMP_STOPS.mostWidth(String(mostReach(part))) };
    }
    case 'fall':
    case 'fallAtEnd':
      return between(value, -LIMITS.fall, LIMITS.fall, stop);
    case 'steepness':
      return between(value, LIMITS.leastSize, LIMITS.steepness, stop);
    default:
      return { value, why: null };
  }
}

/** Does it bend toward the side that players ride on? The format allows that and warns. */
export function bendsToRider(part: RampPart): boolean {
  const turn = rampTurn(part);
  return part.face === 'left' ? turn > 0 : turn < 0;
}

/** What the format would warn about in these numbers, or null. */
export function rampWarning(part: RampPart, key: RampKey): string | null {
  if (key === 'turn' && bendsToRider(part)) return RAMP_WARNINGS.bend(part.face);
  const { from, to } = WARNING_LIMITS.steepness;
  return key === 'steepness' && part.steepness > from && part.steepness < to ? RAMP_WARNINGS.steepness : null;
}

/** Where the ridge is after a part of its length, from 0 to 1, and the way it runs there. */
export function rampCursor(part: RampPart, share: number): Cursor {
  const { at, yaw = 0, length, turn = 0, fall, fallAtEnd = fall } = part;
  if (share === 0) return { at, yaw };
  return layRamp({ at, yaw }, { ...part, length: length * share, turn: turn * share, fallAtEnd: fall + (fallAtEnd - fall) * share }).end;
}

/** The share closest to `share` where the ramp is cut, so that a point there lies on the solid and not beside it. */
export function rampCut(part: RampPart, share: number): number {
  const pieces = countPieces(part);
  return pieces === 1 ? share : Math.round(share * pieces) / pieces;
}

export function aheadAt(yaw: number): Point {
  return turnerOf(yaw)([0, 0, -1]);
}

export function rightAt(yaw: number): Point {
  return turnerOf(yaw)([1, 0, 0]);
}

function settle(value: number): number {
  const plain = tidy(value, SETTLED_PLACES);
  return Math.abs(plain - value) < ROUNDING ? plain : value;
}

/** Where the next ramp has to begin to go on without a gap. */
export function rampEnd(part: RampPart): Cursor {
  const { at: [x, y, z], yaw } = rampCursor(part, 1);
  return { at: [settle(x), settle(y), settle(z)], yaw: plainYaw(settle(yaw)) };
}

/**
 * The next ramp, right where this one ends and the way it runs there. It has the same sides and goes on with
 * the fall this one ends with. `keepsBend` makes it bend the same way again.
 */
export function chainRamp(map: MapFile, part: RampPart, keepsBend: boolean): Edit {
  const { turn, fallAtEnd = part.fall, ...rest } = part;
  const next: RampPart = {
    ...rest,
    ...rampEnd(part),
    fall: fallAtEnd,
    ...(keepsBend && turn !== undefined ? { turn } : {}),
  };
  return addItems(map, { parts: [next], zones: [], signs: [] });
}
