import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { judgeRun } from '../lib/replay/judge-run';
import { decodeReplay } from '../lib/replay/replay-codec';
import { bundleCheck } from '../lib/testing/check-bundle';
import type { CheckBundle } from '../lib/testing/check-bundle';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../lib/testing/map-files';
import { createChecker } from './check';
import type { CheckProgress, CheckRequest } from './check.types';
import { handOf } from './hand/hand-limits';
import { createNodeChecker } from './node-checker';
import type { OpenThread } from './threads/threads.types';

const REQUEST = { seed: 1, patience: 30, measures: false, threads: 4 } as const satisfies Omit<CheckRequest, 'map'>;
/** A wall as high as the world, and too wide to strafe around from the side of the floor. The bot does that otherwise. */
const CLOSED = mapWith({ parts: [{ id: 'wall', type: 'block', min: [-4000, -900, -100], max: [4000, 900, -90] }] });

let bundle: CheckBundle;
beforeAll(async () => {
  bundle = await bundleCheck();
});
afterAll(() => bundle.remove());

describe('a check in real threads', () => {
  it.each(['bhop', 'kz', 'surf'])('finds a run through %s that the judge takes', async (id) => {
    const map = mustRead(FIXTURE_TEXTS.get(id) ?? '');
    const told: CheckProgress['kind'][] = [];
    const answer = await createNodeChecker(bundle.thread)({ ...REQUEST, map }, { onProgress: ({ kind }) => told.push(kind) });
    if (answer.kind !== 'proven') throw new Error(`${id} is ${answer.kind}.`);
    const room = layMap(map);
    const replay = await decodeReplay(answer.proof.replay);
    expect(answer.hash).toBe(mapHash(room));
    expect(judgeRun(room, replay, { hash: answer.hash })).toMatchObject({ ok: true, ticks: answer.proof.ticks, falls: 0 });
    expect(handOf(room, replay).isHuman).toBe(true);
    expect(answer.measures).toEqual([]);
    expect(told.slice(-2)).toEqual(['joining', 'proven']);

    // The same run given back is a proof by itself.
    const again = await createNodeChecker(bundle.thread)({ ...REQUEST, map, threads: 1, patience: 0, run: answer.proof.replay });
    expect(again).toEqual(answer);
  });

  it('says where it got stuck when it finds nothing', async () => {
    const answer = await createNodeChecker(bundle.thread)({ ...REQUEST, map: CLOSED, threads: 2, patience: 1 });
    expect(answer).toMatchObject({ kind: 'open', stuck: [{ stage: 0, from: expect.any(Array), to: expect.any(Array) }] });
  });

  it('says how far it got when the finish is out of reach of any move', async () => {
    const map = { ...CLOSED, zones: CLOSED.zones.map((zone) => (zone.type === 'finish' ? { ...zone, min: [6000, 0, 0], max: [6100, 96, 100] } as const : zone)) };
    const answer = await createNodeChecker(bundle.thread)({ ...REQUEST, map, threads: 1, patience: 1 });
    expect(answer).toMatchObject({ kind: 'open', stuck: [{ stage: 0, from: expect.any(Array), to: [6050, expect.any(Number), 50] }] });
  });

  it('refuses a map without a finish, and a run of another map', async () => {
    const check = createNodeChecker(bundle.thread);
    expect(await check({ ...REQUEST, threads: 1, map: { ...CLOSED, zones: CLOSED.zones.slice(0, 1) } })).toMatchObject({ kind: 'refused' });
    expect(await check({ ...REQUEST, threads: 1, map: CLOSED, run: 'abc' })).toMatchObject({ kind: 'refused', message: expect.stringContaining('The run can not be used') });
  });
});

/** Threads that never answer, counted. */
function silentThreads(): { readonly open: OpenThread; readonly alive: () => number } {
  let alive = 0;
  return {
    alive: () => alive,
    open: () => {
      alive++;
      return {
        send: () => {},
        close: async () => {
          alive--;
        },
      };
    },
  };
}

describe('stopping a check', () => {
  it('ends at once and leaves no thread behind', async () => {
    const before = process.getActiveResourcesInfo().filter((name) => name === 'MessagePort').length;
    const stop = new AbortController();
    const checking = createNodeChecker(bundle.thread)({ ...REQUEST, map: CLOSED, patience: 60 }, { signal: stop.signal, onProgress: () => stop.abort() });
    await expect(checking).rejects.toMatchObject({ name: 'AbortError' });
    expect(process.getActiveResourcesInfo().filter((name) => name === 'MessagePort').length).toBe(before);
  });

  it('closes threads that never said a word', async () => {
    const { open, alive } = silentThreads();
    const stop = new AbortController();
    const checking = createChecker(open)({ ...REQUEST, map: CLOSED }, { signal: stop.signal });
    expect(alive()).toBe(4);
    stop.abort();
    await expect(checking).rejects.toMatchObject({ name: 'AbortError' });
    expect(alive()).toBe(0);
    await expect(createChecker(open)({ ...REQUEST, map: CLOSED }, { signal: stop.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(alive()).toBe(0);
  });

  it('closes all threads when one breaks', async () => {
    const { open, alive } = silentThreads();
    const broken: OpenThread = (events) => {
      setTimeout(() => events.onError(new Error('no room')), 0);
      return open(events);
    };
    await expect(createChecker(broken)({ ...REQUEST, map: CLOSED })).rejects.toThrow('no room');
    expect(alive()).toBe(0);
  });
});
