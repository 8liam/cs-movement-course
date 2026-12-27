import { describe, expect, it } from 'vitest';
import { layMap } from '../../lib/map-file/lay-map';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../../lib/testing/map-files';
import { surfacesOf } from './surfaces';
import type { Surface } from './surfaces.types';

const kindsOf = (all: readonly Surface[]): Readonly<Record<string, number>> => Object.fromEntries(['floor', 'slope', 'ladder', 'water', 'goal'].map((kind) => [kind, all.filter((surface) => surface.kind === kind).length]));

describe('surfacesOf', () => {
  it('finds what a player can use in a plain map', () => {
    const { all } = surfacesOf(layMap(mapWith()));
    expect(kindsOf(all)).toEqual({ floor: 1, slope: 0, ladder: 0, water: 0, goal: 1 });
    expect(all.map(({ id }) => id)).toEqual([0, 1]);
  });

  it('puts tops together that touch in one plane, and keeps others apart', () => {
    const { all } = surfacesOf(layMap(mapWith({
      parts: [
        { id: 'beside', type: 'block', min: [256, -16, -256], max: [400, 0, 256] },
        { id: 'higher', type: 'block', min: [500, -16, -256], max: [600, 40, 256] },
      ],
    })));
    expect(all.filter(({ kind }) => kind === 'floor').map(({ middle }) => middle[1])).toEqual([0, 40]);
  });

  it('leaves out a top where nobody fits', () => {
    const { all } = surfacesOf(layMap(mapWith({ parts: [{ id: 'lid', type: 'block', min: [-256, 20, -256], max: [256, 200, 256] }] })));
    expect(all.filter(({ kind }) => kind === 'floor').map(({ middle }) => middle[1])).toEqual([200]);
  });

  it('gives every fixture something to stand on and one goal for each stage', () => {
    for (const [id, text] of FIXTURE_TEXTS) {
      const room = layMap(mustRead(text), id);
      const { all } = surfacesOf(room);
      const stages = all.flatMap((surface) => (surface.kind === 'goal' ? [surface.stage] : []));
      expect(new Set(stages).size, id).toBe(room.stages.length + 1);
      expect(all.some(({ kind }) => kind === 'floor'), id).toBe(true);
      if (id.startsWith('surf')) expect(all.some(({ kind }) => kind === 'slope'), id).toBe(true);
    }
  });
});
