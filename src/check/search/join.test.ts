import { beforeAll, describe, expect, it } from 'vitest';
import { goalOf, labOf } from '../../lib/testing/search-goal';
import { TurnTaking } from '../threads/turn-taking';
import type { Stop } from './explore.types';
import { findWay } from './find-way';
import { Joiner } from './join';
import { legsOf } from './legs';

const never = (): boolean => false;

describe('Joiner', () => {
  const lab = labOf('kz');
  let goal: Stop;
  beforeAll(() => {
    ({ goal } = goalOf(lab, 1, 20_000));
  });

  it('makes one run out of the stages, from the spawn on', async () => {
    const ticks = await new Joiner(lab, 1, new TurnTaking(10, never)).join([legsOf(goal)]);
    expect(ticks?.length).toBeGreaterThan(100);
    expect(ticks?.every(({ keys, yaw, pitch }) => [keys, yaw, pitch].every(Number.isInteger))).toBe(true);
  });

  it('stops when it is told to', async () => {
    expect(await new Joiner(lab, 1, new TurnTaking(10, () => true)).join([legsOf(goal)])).toBeNull();
    expect(await findWay(lab.groundOf(0, 1), new TurnTaking(0, never), 0)).toMatchObject({ legs: null });
  });
});
