import { describe, expect, it } from 'vitest';
import { writeMap } from '../../lib/map-file/write-map';
import { FIXTURE_TEXTS, mapWith, mustRead } from '../../lib/testing/map-files';
import { RESULT_SCHEMAS, toThreadSchema } from './messages.schema';
import type { FromThread, Setup } from './messages.schema';
import { serve } from './serve';

const setupWith = (map: string): Setup => ({ kind: 'setup', map, tickRate: 64 });

/** Talks to the code of a thread without a thread. */
function talk(): { readonly say: (message: unknown) => void; readonly next: () => Promise<FromThread> } {
  const heard: FromThread[] = [];
  let wake: (() => void) | null = null;
  const say = serve((message) => {
    // A thread only gets copies.
    heard.push(structuredClone(message));
    wake?.();
  });
  const next = async (): Promise<FromThread> => {
    if (heard.length === 0) await new Promise<void>((resolve) => (wake = resolve));
    const message = heard.shift();
    if (message === undefined) throw new Error('Nothing was said.');
    return message;
  };
  return { say, next };
}

describe('a thread', () => {
  it('reads the map, searches, and sends what was asked for', async () => {
    const { say, next } = talk();
    say(setupWith(FIXTURE_TEXTS.get('surf') ?? ''));
    expect(await next()).toMatchObject({ kind: 'ready', stages: 1 });
    say({ kind: 'work', id: 3, task: { kind: 'find', stage: 0, seed: 1, seconds: 10, more: 0 } });
    const done = await next();
    expect(done).toMatchObject({ kind: 'done', id: 3 });
    const { legs, lessons } = RESULT_SCHEMAS.find.parse(done.kind === 'done' ? done.result : null);
    expect(legs?.at(-1)?.isGoal).toBe(true);
    expect(lessons.size).toBeGreaterThan(0);
    say({ kind: 'work', id: 4, task: { kind: 'join', seed: 1, seconds: 10, stages: [legs ?? []] } });
    const joined = await next();
    expect(RESULT_SCHEMAS.join.parse(joined.kind === 'done' ? joined.result : null)?.ticks).toBeGreaterThan(64);
  });

  it('stops its search when it is told to', async () => {
    const { say, next } = talk();
    say(setupWith(writeMap(mapWith({ parts: [{ id: 'wall', type: 'block', min: [-256, 0, -100], max: [256, 900, -90] }] }))));
    await next();
    const begun = performance.now();
    say({ kind: 'work', id: 1, task: { kind: 'find', stage: 0, seed: 1, seconds: 30, more: 0 } });
    say({ kind: 'stop', id: 1 });
    expect(await next()).toMatchObject({ kind: 'done', id: 1, result: { legs: null } });
    expect(performance.now() - begun).toBeLessThan(5000);
  });

  it('says what is wrong with a map or a message', async () => {
    const { say, next } = talk();
    say(setupWith('{}'));
    expect(await next()).toMatchObject({ kind: 'refused' });
    const { zones, ...map } = mustRead(FIXTURE_TEXTS.get('bhop') ?? '');
    say(setupWith(writeMap({ ...map, zones: zones.filter(({ type }) => type !== 'finish') })));
    expect(await next()).toMatchObject({ kind: 'refused', message: expect.stringContaining('no start or no finish') });
    say({ kind: 'work', id: 1, task: { kind: 'dance' } });
    expect(await next()).toMatchObject({ kind: 'broken' });
  });
});

describe('the messages', () => {
  it('refuse anything that is not known', () => {
    expect(toThreadSchema.safeParse({ kind: 'work', id: 1, task: { kind: 'score', stage: 0, seed: 1, legs: [], more: 1 } }).success).toBe(false);
    expect(toThreadSchema.safeParse({ kind: 'setup', map: '', tickRate: 100 }).success).toBe(false);
  });
});
