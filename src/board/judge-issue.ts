import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import { readMap } from '../lib/map-file/read-map';
import { MAP_EXTENSION } from '../lib/map-folder/map-folder.config';
import type { BuiltRoom } from '../lib/map/map.types';
import { judgeRun } from '../lib/replay/judge-run';
import { decodeReplay } from '../lib/replay/replay-codec';
import { ReplayError } from '../lib/replay/replay-error';
import type { Replay } from '../lib/replay/replay.types';
import { RESULT_VERSION } from './board.config';
import type { Refusal } from './board.config';
import type { JudgedRun } from './board-file';
import { BoardFolder } from './board-folder';
import { nameOf } from './board-map';
import type { BoardMap } from './board-map';
import { openBoardMaps } from './board-maps';
import { readIssueBody } from './issue-body';
import type { IssueEvent } from './issue-event';
import type { RunResult } from './result';
import { printOf } from './run-print';
import { placeRun } from './store-run';

type Judged = { readonly ok: true; readonly run: JudgedRun } | { readonly ok: false; readonly reason: Refusal };

/** The map, when the repository has one with exactly this name. */
async function findRoom(root: string, wanted: BoardMap): Promise<BuiltRoom | null> {
  // The names of a folder and a file that are there make the path, and the text of a stranger is only compared with them.
  const maps = (await openBoardMaps(root)).owners.find(({ owner }) => owner === wanted.owner);
  const file = (await maps?.folder.files())?.find((name) => name === wanted.id + MAP_EXTENSION);
  if (maps === undefined || file === undefined) return null;
  const id = file.slice(0, -MAP_EXTENSION.length);
  const loaded = await maps.folder.load(id);
  if (!loaded.ok) return null;
  const name = nameOf({ owner: maps.owner, id });
  const reading = readMap(loaded.value.text);
  if (!reading.ok) throw new Error(`The map ${name} can not be read.`);
  return layMap(reading.map, name);
}

async function decode(text: string): Promise<Replay | Refusal> {
  try {
    return await decodeReplay(text);
  } catch (error) {
    if (error instanceof ReplayError) return error.problem;
    throw error;
  }
}

/** Decodes a run and plays it in this map. The time is what playing it gives, whatever anybody claims. */
export async function judgeText(room: BuiltRoom, data: string): Promise<Judged> {
  const replay = await decode(data);
  if (typeof replay === 'string') return { ok: false, reason: replay };
  const hash = mapHash(room);
  const judgement = judgeRun(room, replay, { hash });
  if (!judgement.ok) return { ok: false, reason: judgement.reason };
  const { ticks, tickRate, teleports, falls } = judgement;
  return { ok: true, run: { map: room.definition.id, hash, tickRate, ticks, falls, teleports, print: printOf(replay), data } };
}

/**
 * Everything between an issue and its result, cheapest first. `root` is a checkout of the board repository, and
 * nothing in it is changed.
 */
export async function judgeIssue(root: string, { issue: { number, body, user } }: IssueEvent, day: string): Promise<RunResult> {
  const about = { version: RESULT_VERSION, issue: number, user } as const;
  const refuse = (reason: Refusal): RunResult => ({ ...about, kind: 'refused', reason });
  const reading = readIssueBody(body);
  if (!reading.ok) return refuse(reading.reason);
  const room = await findRoom(root, reading.map);
  if (room === null) return refuse('no-map');
  const judged = await judgeText(room, reading.run);
  if (!judged.ok) return refuse(judged.reason);
  const { run } = judged;
  const placement = await placeRun(new BoardFolder(root), { user, issue: number, run }, day);
  return placement.kind === 'refused' ? refuse(placement.reason) : { ...about, kind: 'accepted', run };
}
