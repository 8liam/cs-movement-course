import { PHYSICS_VERSION, RULES_VERSION } from '../lib/sandbox/sandbox.config';
import { BOARD_LIMITS, BOARD_NOTE, BOARD_VERSION } from './board-file.config';
import { listOf } from './board-file';
import type { Board, ListId, RunFile } from './board-file';

/** The faster one first. Of two that are as fast, the one that came first. */
function byPlace(a: RunFile, b: RunFile): number {
  return a.ticks - b.ticks || a.order - b.order;
}

/** The best run of each person, fastest first. */
export function bestPerPerson(runs: readonly RunFile[]): readonly RunFile[] {
  const best = new Map<number, RunFile>();
  for (const run of runs.toSorted(byPlace)) if (!best.has(run.user.id)) best.set(run.user.id, run);
  return [...best.values()];
}

function makeList(runs: readonly RunFile[], list: ListId): Board['lists'][ListId] {
  const best = bestPerPerson(runs.filter((run) => listOf(run) === list));
  return {
    count: best.length,
    runs: best
      .slice(0, BOARD_LIMITS.shown)
      .map(({ user: { id, login }, ticks, falls, teleports, issue, day }) => ({ user: { id, login }, ticks, falls, teleports, issue, day })),
  };
}

/** The lists of a board, from nothing but the runs that are kept. */
export function makeLists(runs: readonly RunFile[]): Board['lists'] {
  return {
    '64': makeList(runs, '64'),
    '128': makeList(runs, '128'),
    '64-teleports': makeList(runs, '64-teleports'),
    '128-teleports': makeList(runs, '128-teleports'),
    '66': makeList(runs, '66'),
    '100': makeList(runs, '100'),
    '66-teleports': makeList(runs, '66-teleports'),
    '100-teleports': makeList(runs, '100-teleports'),
  };
}

/** A new board. It belongs to the physics and the rules of this package. */
export function makeBoard(map: string, mapVersion: number, hash: string, runs: readonly RunFile[]): Board {
  return {
    version: BOARD_VERSION,
    map,
    mapVersion,
    hash,
    physics: PHYSICS_VERSION,
    rules: RULES_VERSION,
    isOpen: true,
    note: BOARD_NOTE,
    lists: makeLists(runs),
  };
}
