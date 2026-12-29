import { describe, expect, it } from 'vitest';
import type { MapFile } from '../../lib/map-file/map-file.types';
import { goalOf, labOf } from '../../lib/testing/search-goal';
import { limitsOf } from './explore';
import { STAND } from './explore.config';
import type { Stop } from './explore.types';
import { legsOf, playLeg } from './legs';

describe('going back to a moment', () => {
  // On ramps the library remembers something out of reach, and the rooms of KZTimer and SimpleKZ have a boost.
  it.each<[string, Partial<MapFile>]>([['bhop', {}], ['surf', {}], ['kz', { movement: 'kzt' }], ['kz', { movement: 'skz' }], ['bhop-lifts', {}]])('plays every move of a way again in the same way: %s', (id, more) => {
    const { goal, ground: { simulator } } = goalOf(labOf(id, more), 1, 20_000);
    let moves = 0;
    for (let stop: Stop = goal; stop.by !== null; stop = stop.by.from) {
      const { move, from } = stop.by;
      const again = simulator.play(from.moment, move, move === null ? STAND : limitsOf(move, -Infinity));
      expect(again.kind).toBe('ended');
      if (again.kind === 'ended') expect([again.moment.body, again.moment.run, again.moment.view]).toEqual([stop.moment.body, stop.moment.run, stop.moment.view]);
      moves++;
    }
    expect(moves).toBeGreaterThan(2);
  });

  it('gets to the end again with the legs alone', () => {
    const { goal, ground } = goalOf(labOf('surf'), 1, 20_000);
    let first: Stop = goal;
    while (first.by !== null && first.by.from.by !== null) first = first.by.from;
    const end = legsOf(goal).reduce<Stop['moment'] | null>((at, leg) => (at === null ? null : playLeg(ground, at, leg, 0)), first.moment);
    expect(end?.run.phase).toBe('finished');
  });
});
