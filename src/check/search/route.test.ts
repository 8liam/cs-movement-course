import { describe, expect, it } from 'vitest';
import { layMap } from '../../lib/map-file/lay-map';
import { decodeReplay } from '../../lib/replay/replay-codec';
import { FIXTURE_RUNS } from '../../lib/testing/fixture-runs';
import { FIXTURE_TEXTS, mustRead } from '../../lib/testing/map-files';
import { Explorer } from './explore';
import { Lab } from './lab';
import { routeAlong } from './route';

const TRIES = 20_000;

describe('routeAlong', () => {
  // The run through kz touches the floor under the finish on the very tick that it ends.
  it.each(['bhop', 'kz', 'surf'])('leaves a search a way to the end: %s', async (id) => {
    const lab = new Lab(layMap(mustRead(FIXTURE_TEXTS.get(id) ?? ''), id), 64);
    const taught = routeAlong(lab, await decodeReplay(FIXTURE_RUNS.get(id) ?? ''));
    const ground = lab.groundOf(0, 1);
    const explorer = new Explorer(ground, { taught });
    explorer.begin(ground.simulator.atStage(0, ground.surfaces.slopes, 0));
    for (let step = 0; step < TRIES && explorer.goals.length === 0; step++) explorer.step();
    expect(explorer.goals).not.toHaveLength(0);
  });
});
