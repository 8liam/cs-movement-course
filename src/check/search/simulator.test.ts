import { describe, expect, it } from 'vitest';
import { layMap } from '../../lib/map-file/lay-map';
import type { MapFile } from '../../lib/map-file/map-file.types';
import { FIXTURE_TEXTS, mustRead } from '../../lib/testing/map-files';
import { TurnTaking } from '../threads/turn-taking';
import { Explorer, limitsOf } from './explore';
import { STAND } from './explore.config';
import { findWay } from './find-way';
import { Lab } from './lab';
import { legsOf, playLeg } from './legs';
import { Joiner } from './join';
import type { Stop } from './explore.types';

const labOf = (id: string, more: Partial<MapFile> = {}): Lab => new Lab(layMap({ ...mustRead(FIXTURE_TEXTS.get(id) ?? ''), ...more }, id), 64);
const never = (): boolean => false;

/** Searches with a fixed number of tries, so that a slow computer finds the same. */
function goalOf(lab: Lab, seed: number, steps: number): { readonly goal: Stop; readonly ground: ReturnType<Lab['groundOf']> } {
  const ground = lab.groundOf(0, seed);
  const explorer = new Explorer(ground);
  explorer.begin(ground.simulator.atStage(0, ground.surfaces.slopes, 0));
  for (let step = 0; step < steps && explorer.goals.length === 0; step++) explorer.step();
  const [goal] = explorer.goals;
  if (goal === undefined) throw new Error('No way was found.');
  return { goal, ground };
}

describe('going back to a moment', () => {
  // On ramps the library remembers something out of reach, and the rooms of KZTimer and SimpleKZ have a boost.
  it.each<[string, Partial<MapFile>]>([['bhop', {}], ['surf', {}], ['kz', { movement: 'kzt' }], ['kz', { movement: 'skz' }]])('plays every move of a way again in the same way: %s', (id, more) => {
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

describe('Joiner', () => {
  it('makes one run out of the stages, from the spawn on', async () => {
    const lab = labOf('kz');
    const { goal } = goalOf(lab, 1, 20_000);
    const ticks = await new Joiner(lab, 1, new TurnTaking(10, never)).join([legsOf(goal)]);
    expect(ticks?.length).toBeGreaterThan(100);
    expect(ticks?.every(({ keys, yaw, pitch }) => [keys, yaw, pitch].every(Number.isInteger))).toBe(true);
  });

  it('stops when it is told to', async () => {
    const lab = labOf('kz');
    const { goal } = goalOf(lab, 1, 20_000);
    expect(await new Joiner(lab, 1, new TurnTaking(10, () => true)).join([legsOf(goal)])).toBeNull();
    expect(await findWay(lab.groundOf(0, 1), new TurnTaking(0, never), 0)).toMatchObject({ legs: null });
  });
});
