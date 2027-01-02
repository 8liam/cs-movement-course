import { describe, expect, it, vi } from 'vitest';
import { emptyMap } from '../map-file/empty-map';
import { pushOf } from '../map-file/lay-part';
import type { MapFile, MapPart, PartOf } from '../map-file/map-file.types';
import { warningsOf } from '../map-file/warnings';
import { booster, moverMap, platform } from '../testing/mover-rooms';
import { thingBounds } from './bounds';
import { readPart } from './check';
import { addItems } from './commands';
import { laidRoom } from './laid-room';
import { MapEditor } from './map-editor';
import { mirrorThing } from './mirror-thing';
import { moveThing } from './move-thing';
import { aimUp, moveEnd, platformSpeed, platformsIn, roundOf } from './mover-shape';
import { newItemAhead } from './new-items';
import { PlatformClock } from './platform-clock';
import { sizeThing } from './size-thing';
import { turnThing } from './turn-thing';
import type { Thing } from './editor.types';

const thing = (item: MapPart): Thing => ({ kind: 'part', item });

function platformIn({ item }: { readonly item: unknown }): PartOf<'platform'> {
  const reading = readPart(item);
  if (!reading.ok || reading.value.type !== 'platform') throw new Error('It is no platform any more.');
  return reading.value;
}

function boosterIn({ item }: { readonly item: unknown }): PartOf<'booster'> {
  const reading = readPart(item);
  if (!reading.ok || reading.value.type !== 'booster') throw new Error('It is no booster any more.');
  return reading.value;
}

/** Puts this part in the place of the one with its id. */
const instead = (item: MapPart) => (map: MapFile) => ({ map: { ...map, parts: map.parts.map((part) => (part.id === item.id ? item : part)) } });

/** Where a booster pushes after a change. */
const pushFrom = (item: MapPart, change: (of: Thing) => Thing): readonly number[] => pushOf(boosterIn(change(thing(item)))).map((value) => Number(value.toFixed(6)) + 0);

const problemsOf = (map: MapFile): string[] => warningsOf(map, laidRoom(map)).map(({ message }) => message);

describe('a platform in the editor', () => {
  const LIFT = platform({ travel: [32, 48, -256] });

  it('goes the same way after it was moved or made larger', () => {
    expect(platformIn(moveThing(thing(LIFT), [16, 8, 0]))).toMatchObject({ min: [-48, 8, -200], travel: LIFT.travel });
    expect(platformIn(sizeThing(thing(LIFT), { axis: 0, side: 'max' }, 16) ?? thing(LIFT))).toMatchObject({ max: [80, 16, -72], travel: LIFT.travel });
  });

  it('turns and mirrors its way with it', () => {
    // To the left, as all parts turn: what was north is west.
    expect(platformIn(turnThing(thing(LIFT), 90, [0, 0, 0])).travel).toEqual([-256, 48, -32]);
    expect(platformIn(turnThing(thing(LIFT), 180, [0, 0, 0])).travel).toEqual([-32, 48, 256]);
    expect(platformIn(mirrorThing(thing(LIFT), 0, 0)).travel).toEqual([-32, 48, -256]);
    expect(platformIn(mirrorThing(thing(LIFT), 2, 0)).travel).toEqual([32, 48, 256]);
  });

  it('is as large as it is built, and its way is no part of it', () => {
    expect(thingBounds(thing(LIFT))).toEqual({ min: LIFT.min, max: LIFT.max });
  });

  it('has an end that can be moved, and takes the same time', () => {
    const longer = moveEnd(LIFT, [0, 16, -256]);
    expect(longer).toEqual({ ...LIFT, travel: [32, 64, -512] });
    expect(platformSpeed({ travel: [0, 0, -256], seconds: 2 })).toBe(128);
    expect(roundOf({ seconds: 2, wait: 0.5 }, 128)).toBe(5);
    // 67 ticks of 15 ms for each of the four.
    expect(roundOf({ seconds: 1, wait: 1 }, 66)).toBeCloseTo(4.02, 9);
  });

  it('is refused by the editor when its way leaves the world or takes no time', () => {
    const editor = new MapEditor(moverMap([LIFT]));
    const before = editor.map;
    editor.change('far', instead(platform({ travel: [0, 0, -70_000], seconds: 600 })));
    editor.change('fast', instead(platform({ travel: [0, 0, -7000], seconds: 1 })));
    expect(editor.map).toBe(before);
    editor.change('fine', instead(platform({ travel: [0, 0, -700], seconds: 1 })));
    expect(platformsIn(editor.map.parts)[0]?.travel).toEqual([0, 0, -700]);
    editor.undo();
    expect(editor.map).toBe(before);
  });
});

describe('a booster in the editor', () => {
  const PAD = booster({ yaw: 90, pitch: 30 });

  it('pushes the other way after a turn or a mirror', () => {
    const level = booster({ pitch: 0 });
    expect(pushFrom(level, (of) => turnThing(of, 90, [0, 0, 0]))).toEqual([-1, 0, 0]);
    expect(pushFrom(level, (of) => turnThing(of, 180, [0, 0, 0]))).toEqual([0, 0, 1]);
    expect(pushFrom(level, (of) => mirrorThing(of, 2, 0))).toEqual([0, 0, 1]);
    expect(pushFrom({ ...level, yaw: 90 }, (of) => mirrorThing(of, 0, 0))).toEqual([1, 0, 0]);
    expect(pushFrom(PAD, (of) => mirrorThing(of, 0, 0))).toEqual([0.866025, 0.5, 0]);
  });

  it('is aimed up and down, and level is not written', () => {
    expect(aimUp(PAD, 45)).toEqual({ ...PAD, pitch: 45 });
    expect(aimUp(PAD, 200).pitch).toBe(90);
    expect(aimUp(PAD, -200).pitch).toBe(-90);
    expect('pitch' in aimUp(PAD, 0)).toBe(false);
    expect('pitch' in aimUp(PAD, -0)).toBe(false);
  });
});

it.each(['bhop', 'surf', 'kz'] as const)('puts new ones where nothing is wrong with them: %s', (mode) => {
  const map = emptyMap(mode);
  for (const kind of ['platform', 'booster'] as const) {
    const items = newItemAhead(map, kind, { at: [0, 0, 40], normal: [0, 1, 0], yaw: 0, top: { min: [-128, -16, -128], max: [128, 0, 128] } }, 16);
    expect(problemsOf(addItems(map, items).map), kind).toEqual(problemsOf(map));
  }
});

describe('the clock of the platforms', () => {
  it('goes on only while it plays, and stops where it is told to', () => {
    const clock = new PlatformClock();
    const told = vi.fn();
    const stop = clock.subscribe(told);
    clock.advance(1);
    expect([clock.seconds, told.mock.calls.length]).toEqual([0, 0]);
    clock.play();
    clock.advance(0.5);
    clock.advance(0.25);
    expect([clock.seconds, clock.isPlaying]).toEqual([0.75, true]);
    clock.stopAt(3);
    clock.advance(1);
    expect([clock.seconds, clock.isPlaying]).toEqual([3, false]);
    clock.stopAt(-1);
    expect(clock.seconds).toBe(0);
    const { length } = told.mock.calls;
    stop();
    clock.play();
    expect(told.mock.calls.length).toBe(length);
  });
});
