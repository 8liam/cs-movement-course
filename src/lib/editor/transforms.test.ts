import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { add, subtract } from '../geometry/vector';
import type { MapPart } from '../map-file/map-file.types';
import { EVERY_PART, EVERY_ZONE } from '../testing/every-part';
import { boundsOfAll, laidPart, thingBounds } from './bounds';
import { readPart, readZone } from './check';
import type { Axis, Thing } from './editor.types';
import { furthest, minus, plus, slide, snap } from './exact';
import { mirrorThing } from './mirror-thing';
import { moveThing } from './move-thing';
import { boxOf, sizeThing } from './size-thing';
import { pivotOf, plainYaw, turnThing } from './turn-thing';

const PARTS = EVERY_PART.map((item) => [item.id, item] as const);
const asPart = (item: MapPart): Thing => ({ kind: 'part', item });

/** All corners of what a part is laid out as, in an order that depends on nothing but where they are. */
function corners(thing: Thing, change: (point: Point) => Point = (point) => point): string[] {
  if (thing.kind !== 'part') throw new Error('Not a part.');
  const { solids, ladders, water } = laidPart(thing.item).laid;
  const all = [...solids, ...ladders, ...water].flatMap(({ faces }) => faces.flatMap(({ points }) => points));
  return [...new Set(all.map((point) => change(point).map((value) => (Math.round(value * 50) / 50 + 0).toFixed(2)).join(' ')))].toSorted();
}

function toNumbers(list: readonly string[]): number[][] {
  return list.map((text) => text.split(' ').map(Number));
}

function isNear(a: readonly number[], b: readonly number[]): boolean {
  return a.every((value, index) => Math.abs(value - (b[index] ?? NaN)) < 0.05);
}

/** The same shape, up to the thousandths that a turn is cut to. */
function expectNear(thing: Thing, wanted: readonly string[]): void {
  const [found, goal] = [toNumbers(corners(thing)), toNumbers(wanted)];
  for (const point of goal) expect(found.some((other) => isNear(point, other)), `${point.join(' ')} is missing`).toBe(true);
  for (const point of found) expect(goal.some((other) => isNear(point, other)), `${point.join(' ')} is too much`).toBe(true);
}

function numbersIn(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(numbersIn) : [];
}

describe('exact sums', () => {
  it('adds what is written, not what a computer stores', () => {
    expect(plus(0.1, 0.2)).toBe(0.3);
    expect(plus(127.7, 0.3)).toBe(128);
    expect(minus(0.3, 0.1)).toBe(0.2);
    expect(plus(65_535.125, 0.125)).toBe(65_535.25);
    expect(Object.is(plus(-5, 5), 0)).toBe(true);
    expect(plus(1 / 3, 0)).toBe(1 / 3);
    expect(plus(1e-7, 1)).toBe(1.0000001);
  });

  it('snaps to lines counted from the middle of the map, and leaves a number off the grid alone', () => {
    expect(snap(70, 64)).toBe(64);
    expect(snap(-0.1, 0.125)).toBe(-0.125);
    expect(slide(0, 30, 16)).toBe(32);
    expect(slide(5, 1, 16)).toBe(0);
    expect(slide(5, 9, 16)).toBe(11);
    expect(slide(5, 0, 16)).toBe(0);
    expect(slide(0.5, 1.23456, null)).toBe(1.235);
  });

  it('goes as far as it is allowed', () => {
    expect(furthest(100, 1, (amount) => amount <= 40)).toBe(40);
    expect(furthest(-100, 16, (amount) => amount >= -40)).toBe(-32);
    expect(furthest(100, 1, () => true)).toBe(100);
    expect(furthest(3, 1, () => false)).toBe(0);
  });
});

describe('moving', () => {
  it.each(PARTS)('keeps whole numbers whole and comes back to the same: %s', (_, item) => {
    const moved = moveThing(asPart(item), [128, -16, 64]);
    expectNear(moved, corners(asPart(item), (point) => add(point, [128, -16, 64])));
    expect(moveThing(moved, [-128, 16, -64]).item).toEqual(item);
  });

  it('has no rest after many small steps', () => {
    let thing = asPart({ id: 'a', type: 'block', min: [0, 0, 0], max: [0.1, 1, 1] });
    for (let step = 0; step < 1000; step++) thing = moveThing(thing, [0.1, 0.125, 0]);
    expect(thing.item).toMatchObject({ min: [100, 125, 0], max: [100.1, 126, 1] });
  });
});

describe('turning', () => {
  const pivot: Point = [32, 0, -8];

  it.each(PARTS)('turns the shape around the pivot, by any angle: %s', (_, item) => {
    for (const degrees of [90, 180, -90, 15, 45, -120]) {
      const turn = turnerOf(degrees);
      const turned = turnThing(asPart(item), degrees, pivot);
      expect(readPart(turned.item).ok).toBe(true);
      expectNear(turned, corners(asPart(item), (point) => add(pivot, turn(subtract(point, pivot)))));
    }
  });

  it.each(PARTS)('gives the same file back after four quarter turns: %s', (_, item) => {
    let thing = asPart(item);
    for (let turns = 0; turns < 4; turns++) thing = turnThing(thing, 90, pivot);
    const { yaw, ...rest } = { yaw: 0, ...item };
    const { yaw: yawNow, ...restNow } = { yaw: 0, ...thing.item };
    expect(restNow).toEqual(rest);
    expect(yawNow).toBe(yaw);
  });

  it('writes a box that lies along the axes again as plain corners', () => {
    let thing = asPart({ id: 'a', type: 'block', min: [0, 0, 0], max: [64, 16, 128] });
    for (let step = 0; step < 6; step++) thing = turnThing(thing, 15, [32, 8, 64]);
    expect(thing.item).toEqual({ id: 'a', type: 'block', min: [-32, 0, 32], max: [96, 16, 96] });
  });

  it('keeps whole units when one side is odd', () => {
    const block = asPart({ id: 'a', type: 'block', min: [0, 0, 0], max: [5, 3, 10] });
    const turned = turnThing(block, 90, pivotOf(thingBounds(block)));
    expect(numbersIn(turned.item).every(Number.isInteger)).toBe(true);
  });

  it('turns zones by quarters only', () => {
    const [zone] = EVERY_ZONE;
    if (zone === undefined) throw new Error('No zone.');
    const quarter = turnThing({ kind: 'zone', item: zone }, 90, [0, 0, 0]);
    expect(quarter.item).toMatchObject({ min: [0, 0, -128], max: [64, 96, 0] });
    const some = turnThing({ kind: 'zone', item: zone }, 30, [64, 0, 32]);
    expect(some.item).toEqual(zone);
  });

  it('has one way to write an angle', () => {
    expect([plainYaw(270), plainYaw(-180), plainYaw(180), plainYaw(-725), plainYaw(-0)]).toEqual([-90, 180, 180, -5, 0]);
  });
});

describe('mirroring', () => {
  it.each(PARTS)('mirrors the shape, and twice is as before: %s', (_, item) => {
    for (const axis of [0, 2] as const) {
      const mirrored = mirrorThing(asPart(item), axis, 24);
      expect(readPart(mirrored.item).ok).toBe(true);
      expectNear(mirrored, corners(asPart(item), ([x, y, z]) => (axis === 0 ? [48 - x, y, z] : [x, y, 48 - z])));
      const { yaw: _yaw, ...back } = { yaw: 0, ...mirrorThing(mirrored, axis, 24).item };
      const { yaw: _own, ...own } = { yaw: 0, ...item };
      expect(back).toEqual(own);
    }
  });

  it('turns signs and spawns to look the other way, and swaps the side text begins at', () => {
    const sign = mirrorThing({ kind: 'sign', item: { id: 's', text: 'a', at: [10, 0, 0], on: 'wall', yaw: 90, align: 'left' } }, 0, 0);
    expect(sign.item).toMatchObject({ at: [-10, 0, 0], yaw: -90, align: 'right' });
    const spawn = mirrorThing({ kind: 'spawn', item: { at: [10, 0, 5], yaw: 0 } }, 2, 0);
    expect(spawn.item).toEqual({ at: [10, 0, -5], yaw: 180 });
  });
});

describe('sizing', () => {
  const BOXES = PARTS.filter(([, item]) => !['ramp', 'column'].includes(item.type));

  it.each(BOXES)('moves one side and leaves the opposite one: %s', (_, item) => {
    const yaw = item.yaw ?? 0;
    const back = turnerOf(-yaw);
    /** How far the part reaches along its own axes. */
    const reach = (thing: Thing, axis: Axis): readonly [number, number] => {
      if (thing.kind !== 'part') throw new Error('Not a part.');
      const { solids, ladders, water } = laidPart(thing.item).laid;
      const along = [...solids, ...ladders, ...water].flatMap(({ faces }) => faces.flatMap(({ points }) => points.map((point) => back(point)[axis])));
      return [Math.min(...along), Math.max(...along)];
    };
    for (const axis of [0, 1, 2] as const) {
      const [low, high] = reach(asPart(item), axis);
      const larger = sizeThing(asPart(item), { axis, side: 'max' }, 16);
      const lower = sizeThing(asPart(item), { axis, side: 'min' }, -16);
      if (larger === null || lower === null) throw new Error('It has sides.');
      expect(reach(larger, axis)[0]).toBeCloseTo(low, 1);
      expect(reach(larger, axis)[1]).toBeCloseTo(high + 16, 1);
      expect(reach(lower, axis)[0]).toBeCloseTo(low - 16, 1);
      expect(reach(lower, axis)[1]).toBeCloseTo(high, 1);
      if (yaw === 0) expect(numbersIn(larger.item).filter((value) => !Number.isInteger(value)).length).toBeLessThanOrEqual(item.type === 'hull' ? 4 : 0);
    }
  });

  it('keeps the hole of a window where it is, and a doorway open', () => {
    const wall: MapPart = { id: 'w', type: 'window', min: [0, 0, 0], max: [256, 128, 16], hole: { min: [64, 0], max: [128, 100] } };
    const longer = sizeThing(asPart(wall), { axis: 0, side: 'min' }, -32);
    expect(longer?.item).toMatchObject({ min: [-32, 0, 0], hole: { min: [96, 0], max: [160, 100] } });
    const deeper = sizeThing(asPart(wall), { axis: 1, side: 'min' }, -16);
    expect(deeper?.item).toMatchObject({ hole: { min: [64, 0], max: [128, 116] } });
  });

  it('changes the numbers of a column and a ramp', () => {
    const column = asPart({ id: 'c', type: 'column', at: [0, 0, 0], radius: 32, height: 64, sides: 8 });
    expect(sizeThing(column, { axis: 1, side: 'max' }, 16)?.item).toMatchObject({ height: 80, at: [0, 0, 0] });
    expect(sizeThing(column, { axis: 1, side: 'min' }, -16)?.item).toMatchObject({ height: 80, at: [0, -16, 0] });
    expect(sizeThing(column, { axis: 0, side: 'max' }, 16)?.item).toMatchObject({ radius: 40, at: [8, 0, 0] });
    const ramp = asPart({ id: 'r', type: 'ramp', at: [0, 0, 0], face: 'right', length: 100, fall: 0.5, width: 100, steepness: 1.2 });
    expect(sizeThing(ramp, { axis: 2, side: 'min' }, -28)?.item).toMatchObject({ length: 128, at: [0, 0, 0] });
    expect(sizeThing(ramp, { axis: 2, side: 'max' }, 28)?.item).toMatchObject({ length: 128, at: [0, 14, 28] });
    expect(sizeThing(ramp, { axis: 0, side: 'max' }, 28)?.item).toMatchObject({ width: 128 });
    expect(sizeThing(ramp, { axis: 1, side: 'min' }, -10)?.item).toMatchObject({ steepness: 1.3 });
  });

  it('works on every zone', () => {
    for (const item of EVERY_ZONE) {
      const sized = sizeThing({ kind: 'zone', item }, { axis: 0, side: 'max' }, 8);
      expect(readZone(sized?.item).ok).toBe(true);
      expect(sized?.item).toMatchObject({ min: item.min, max: [item.max[0] + 8, item.max[1], item.max[2]] });
    }
  });
});

it('puts a box around several things', () => {
  const things = EVERY_ZONE.map((item): Thing => ({ kind: 'zone', item }));
  expect(boundsOfAll(things)).toEqual({ min: [-64, -96, 0], max: [128, 96, 464] });
  expect(boundsOfAll([])).toBeNull();
});

it('says which box can be pulled for a column and a free shape', () => {
  const boxes = Object.fromEntries(EVERY_PART.map((item) => [item.id, boxOf(asPart(item))]));
  expect(boxes['column-turned']).toEqual({ box: { min: [68, 0, 8], max: [132, 64, 72] }, yaw: 25 });
  expect(boxes['hull-1']).toEqual({ box: { min: [0, 0, 0], max: [64, 48, 96] }, yaw: 0 });
  expect(boxes['ramp-1']).toBeNull();
});
