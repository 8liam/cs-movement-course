import { describe, expect, it } from 'vitest';
import type { BoardEntry } from '../../board/board-file';
import { comparedWith } from '../../components/hud/hud.config';
import { SHOWN_ROWS, compare, rowsToShow } from '../../components/stage-table/stage-table.config';
import { buildRoom } from '../map/map';
import type { PlayResult, Replay } from '../replay/replay.types';
import type { TickRate } from '../room/room.types';
import type { RunState } from '../sandbox/sandbox.types';
import { noStages, stagesOf } from '../storage/best-stages';
import { DASH_ROOM, SURF_ROOM } from '../testing/fixtures';
import { NO_RUNS } from './run-shelf';
import type { KeptRun, Runs } from './run-shelf';
import { tableOf } from './stage-compare';
import { StageTimes } from './stage-times';
import type { StageRun, StageTimesHost } from './stage-times';

const HASH = 'a'.repeat(64);

function resultWith(stages: readonly number[], ticks: number, teleports = 0): PlayResult {
  return { finished: true, played: ticks, ticks, seconds: ticks / 128, teleports, falls: 0, stages, firstTickRunning: 0, checksum: '' };
}

function kept(stages: readonly number[], ticks: number, teleports = 0): KeptRun {
  const header = { version: 1, map: 'surf-line', hash: HASH, tickRate: 128, unit: 0.022, physics: '0', ticks } as const satisfies Replay['header'];
  return { replay: { header, keys: new Uint16Array(), yaw: new Int32Array(), pitch: new Int32Array() }, text: '', result: resultWith(stages, ticks, teleports) };
}

function entry(login: string, ticks: number): BoardEntry {
  return { user: { id: 7, login }, ticks, falls: 0, teleports: 0, issue: 1, day: '2026-12-29' };
}

interface World {
  runs?: Runs;
  rival?: ReturnType<StageTimesHost['rivalIn']>;
  leaders?: Partial<Record<'pro' | 'tp', BoardEntry>>;
  played?: PlayResult | null;
}

/** Everything that the times are made from, and what was asked for. */
function world(first: World = {}) {
  const now = { ...first };
  const bests = noStages();
  const seen = { asked: [] as string[], stored: 0 };
  const times = new StageTimes({
    runsOf: () => now.runs ?? NO_RUNS,
    rivalIn: () => now.rival ?? null,
    leaderIn: (_, kind) => now.leaders?.[kind] ?? null,
    playLeader: async (kind, { user }) => {
      seen.asked.push(`${kind} ${user.login}`);
      return now.played ?? null;
    },
    bests: () => bests,
    store: () => {
      seen.stored++;
    },
  });
  return { times, bests, seen, now };
}

const SURF_LINE = buildRoom(SURF_ROOM);
/** Four stages, so five parts. */
const ROOM = { ...SURF_LINE, stages: [...SURF_LINE.stages, ...SURF_LINE.stages].slice(0, 4) };

function player(splits: readonly number[], ticks: number, { teleports = 0, hash = HASH, tickRate = 128 }: { teleports?: number; hash?: string | null; tickRate?: TickRate } = {}): StageRun {
  const run: RunState = { phase: 'running', ticks, teleports, stage: splits.length, falls: 0, splits };
  return { room: { ...ROOM, definition: { ...ROOM.definition, tickRate } }, hash: hash ?? undefined, run };
}

const BEST = kept([100, 300, 400, 600], 1000);
const BEST_TP = kept([90, 200, 300, 400], 800, 3);
const RIVAL = { login: 'fast-one', run: kept([80, 160, 240, 320], 640) };

describe('who a player is compared with', () => {
  it('is the one who is raced, before their own best run', () => {
    const { times } = world({ runs: { ...NO_RUNS, pro: BEST }, rival: RIVAL, leaders: { pro: entry('first-one', 500) } });
    expect(times.reach(player([100, 290], 290))).toMatchObject({ stage: 2, ticks: 290, than: 160, against: { kind: 'rival', login: 'fast-one' } });
    // Also when the run has a teleport and that one has none.
    expect(times.reach(player([100, 290], 290, { teleports: 1 }))).toMatchObject({ than: 160, against: { kind: 'rival', list: 'pro' } });
  });

  it('is the best run of the same list, before the record', () => {
    const { times } = world({ runs: { pro: BEST, tp: BEST_TP, last: null }, leaders: { pro: entry('first-one', 500) } });
    expect(times.reach(player([100, 290], 290))).toMatchObject({ than: 300, against: { kind: 'best', list: 'pro', login: null } });
    expect(times.reach(player([100, 290], 290, { teleports: 1 }))).toMatchObject({ than: 200, against: { kind: 'best', list: 'tp' } });
    expect(times.finish(player([100, 290, 400, 500], 990)).split).toMatchObject({ stage: null, ticks: 990, than: 1000 });
  });

  it('is the record without a run in this list, once its stages are known', async () => {
    const { times, seen } = world({ runs: { ...NO_RUNS, tp: BEST_TP }, leaders: { pro: entry('first-one', 500) }, played: resultWith([50, 100, 150, 200], 500) });
    const run = player([60], 60);
    // Only the time is on the board.
    expect(times.reach(run)).toMatchObject({ than: null, against: { kind: 'record', login: 'first-one', stages: null } });
    times.prepare(run);
    times.prepare(run);
    await Promise.resolve();
    await Promise.resolve();
    expect(seen.asked).toEqual(['pro first-one']);
    expect(times.reach(run)).toMatchObject({ than: 50, against: { kind: 'record' } });
    expect(times.finish(player([60, 120, 160, 210], 520)).split.than).toBe(500);
  });

  it('asks for a record of the TP list only after a teleport, and never where another run comes first', () => {
    const { times, seen, now } = world({ runs: { ...NO_RUNS, pro: BEST }, leaders: { pro: entry('first-one', 500), tp: entry('tp-one', 400) } });
    times.prepare(player([], 10));
    expect(seen.asked).toEqual([]);
    times.prepare(player([], 10, { teleports: 1 }));
    expect(seen.asked).toEqual(['tp tp-one']);
    now.runs = NO_RUNS;
    now.rival = RIVAL;
    times.prepare(player([], 10));
    expect(seen.asked).toHaveLength(1);
  });

  it('is nobody without any of them, and with other movement settings', () => {
    const { times } = world();
    expect(times.reach(player([100], 100))).toMatchObject({ than: null, against: null });
    const own = world({ runs: { ...NO_RUNS, pro: BEST }, rival: RIVAL });
    const { split, table } = own.times.finish(player([90, 100, 110, 120], 130, { hash: null }));
    expect(split).toMatchObject({ ticks: 130, than: null, against: null });
    expect(table).toMatchObject({ than: null, ticks: 130 });
    expect(own.seen.stored).toBe(0);
  });

  it('is named, with its list where there are two', () => {
    const { times } = world({ runs: { ...NO_RUNS, tp: BEST_TP } });
    const { against } = times.reach(player([100], 100, { teleports: 1 }));
    if (against === null) throw new Error('Nobody.');
    expect(comparedWith(against, true)).toBe('your best TP run');
    expect(comparedWith(against, false)).toBe('your best run');
    expect(comparedWith({ ...against, kind: 'record', login: 'tp-one' }, true)).toBe('the TP record of tp-one');
    expect(comparedWith({ ...against, kind: 'rival', login: 'tp-one' }, true)).toBe('tp-one, who you race');
  });
});

describe('the parts of a run', () => {
  it('are each compared by themselves, and add up', () => {
    const { times, bests } = world({ runs: { ...NO_RUNS, pro: BEST } });
    times.learn(ROOM, HASH);
    expect(stagesOf(bests.pro, HASH, 5)).toEqual([100, 200, 100, 200, 400]);
    times.reach(player([110], 110));
    times.reach(player([110, 290], 290));
    const { table } = times.finish(player([110, 290, 400, 650], 1010));
    expect(table?.rows).toEqual([
      { stage: 1, ticks: 110, than: 100, best: 100, isNew: false },
      { stage: 2, ticks: 180, than: 200, best: 180, isNew: true },
      { stage: 3, ticks: 110, than: 100, best: 100, isNew: false },
      { stage: 4, ticks: 250, than: 200, best: 200, isNew: false },
      { stage: null, ticks: 360, than: 400, best: 360, isNew: true },
    ]);
    expect(table).toMatchObject({ ticks: 1010, than: 1000, bestTogether: 100 + 180 + 100 + 200 + 360 });
    expect(stagesOf(bests.pro, HASH, 5)).toEqual([100, 180, 100, 200, 360]);
  });

  it('count for the best ones without a finish, in the list that the run was in by then', () => {
    const { times, bests, seen } = world();
    times.reach(player([110], 110));
    times.reach(player([110, 290], 290, { teleports: 1 }));
    expect(stagesOf(bests.pro, HASH, 5)).toEqual([110, null, null, null, null]);
    expect(stagesOf(bests.tp, HASH, 5)).toEqual([110, 180, null, null, null]);
    expect(seen.stored).toBe(2);
    times.reach(player([120], 120));
    expect(seen.stored).toBe(2);
  });

  it('are not there in a map without stages, which still compares the finish', () => {
    const { times } = world({ runs: { ...NO_RUNS, pro: kept([], 300) } });
    const room = buildRoom(DASH_ROOM);
    expect(times.finish({ ...player([], 310), room })).toMatchObject({ split: { ticks: 310, than: 300 }, table: null });
  });

  it('use the ticks of the map', () => {
    const { times } = world({ runs: { ...NO_RUNS, pro: BEST } });
    const { ticks, than, tickRate } = times.reach(player([80], 80, { tickRate: 64 }));
    expect([ticks, than, tickRate]).toEqual([80, 100, 64]);
    expect(compare(ticks, than ?? 0, tickRate)).toEqual({ text: '-0.32', state: 'ahead' });
    expect(compare(101, 100, 128)).toEqual({ text: '+1 tick', state: 'behind' });
    expect(compare(100, 100, 128)).toEqual({ text: '0.00', state: 'even' });
  });

  it('are cut down to those that matter when there are many', () => {
    const stages = Array.from({ length: 19 }, (_, index) => (index + 1) * 100);
    const slowAt4 = stages.map((clock, index) => (index < 3 ? clock : clock + 50));
    const table = tableOf({ stages: slowAt4, ticks: 2050 }, 128, { kind: 'best', list: 'pro', login: null, stages, ticks: 2000 }, []);
    const shown = rowsToShow(table);
    expect(table.rows).toHaveLength(20);
    expect(shown).toHaveLength(SHOWN_ROWS);
    expect(shown.some(({ stage }) => stage === 4)).toBe(true);
    expect(shown.map(({ stage }) => stage ?? Infinity)).toEqual(shown.map(({ stage }) => stage ?? Infinity).toSorted((a, b) => a - b));
  });
});
