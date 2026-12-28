import type { Refusal } from './board.config';
import { BOARD_LIMITS, BOARD_VERSION } from './board-file.config';
import { listOf } from './board-file';
import type { JudgedRun } from './board-file';
import type { BoardFolder } from './board-folder';
import { makeLists } from './make-board';
import type { AcceptedRun } from './result';

export type Placement =
  | { readonly kind: 'new' }
  /** This very issue brought it before, so a workflow that is started again says the same as the first time. */
  | { readonly kind: 'there' }
  | { readonly kind: 'refused'; readonly reason: Refusal };

/** Has this person used up the day? The day is one in UTC, as 2026-12-27. */
async function isOverLimit(folder: BoardFolder, user: number, day: string): Promise<boolean> {
  const person = await folder.person(user);
  return person !== null && person.day === day && person.stored >= BOARD_LIMITS.storedPerDay;
}

/** Whether a judged run gets a place, going by what is on the board now. */
export async function placeRun(folder: BoardFolder, { user, issue, run }: Pick<AcceptedRun, 'user' | 'issue' | 'run'>, day: string): Promise<Placement> {
  const board = await folder.board(run.hash);
  if (board === null || board.map !== run.map || !board.isOpen) return { kind: 'refused', reason: 'no-board' };
  if ((await folder.removed(run.hash)).includes(run.print)) return { kind: 'refused', reason: 'taken-away' };
  const runs = await folder.runs(run.hash);
  const same = runs.find(({ print }) => print === run.print);
  if (same !== undefined) return same.user.id === user.id && same.issue === issue ? { kind: 'there' } : { kind: 'refused', reason: 'same-run' };
  const list = listOf(run);
  const own = runs.find((other) => other.user.id === user.id && listOf(other) === list);
  if (own !== undefined && own.ticks <= run.ticks) return { kind: 'refused', reason: 'slower' };
  return (await isOverLimit(folder, user.id, day)) ? { kind: 'refused', reason: 'too-many' } : { kind: 'new' };
}

function pick({ map, hash, tickRate, ticks, falls, teleports, print, data }: JudgedRun): JudgedRun {
  return { map, hash, tickRate, ticks, falls, teleports, print, data };
}

export type Storing =
  | { readonly kind: 'stored'; /** What changed, from the root of the repository. Empty when it was there already. */ readonly paths: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: Refusal };

/**
 * Puts a judged run into the files of the board. Looks at the board again first, because it may have changed
 * since the run was judged. Can be done again on newer files when they could not be pushed.
 */
export async function storeRun(folder: BoardFolder, accepted: AcceptedRun, day: string): Promise<Storing> {
  const { user: { id, login }, issue, run } = accepted;
  const placement = await placeRun(folder, accepted, day);
  if (placement.kind === 'refused') return placement;
  if (placement.kind === 'there') return { kind: 'stored', paths: [] };
  const order = Math.max(0, ...(await folder.runs(run.hash)).map((other) => other.order)) + 1;
  const runPath = await folder.writeRun({ version: BOARD_VERSION, user: { id, login }, issue, order, day, ...pick(run) });
  const person = await folder.person(id);
  const stored = person?.day === day ? person.stored : 0;
  const personPath = await folder.writePerson(id, { version: BOARD_VERSION, day, stored: stored + 1 });
  const board = await folder.board(run.hash);
  if (board === null) throw new Error('The board is gone.');
  const boardPath = await folder.writeBoard({ ...board, lists: makeLists(await folder.runs(run.hash)) });
  return { kind: 'stored', paths: [runPath, personPath, boardPath] };
}
