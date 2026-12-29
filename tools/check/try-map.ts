import type { CheckAnswer, CheckProgress } from '../../src/check/check.types';
import { createNodeChecker } from '../../src/check/node-checker';
import { layMap } from '../../src/lib/map-file/lay-map';
import { mapHash } from '../../src/lib/map-file/map-hash';
import { judgeRun } from '../../src/lib/replay/judge-run';
import { decodeReplay, encodeReplay, toReplayFile } from '../../src/lib/replay/replay-codec';
import type { TickRate } from '../../src/lib/room/room.types';
import { tickRateOf } from '../../src/lib/room/tick-rate';
import { FIXTURE_TEXTS, mustRead } from '../../src/lib/testing/map-files';

export const MAPS: readonly string[] = [...FIXTURE_TEXTS.keys()];

export interface TryOptions {
  readonly thread: URL;
  readonly name: string;
  readonly seed: number;
  readonly patience: number;
  readonly threads: number;
  readonly measures: boolean;
}

export interface Tried {
  readonly answer: CheckAnswer;
  /** Of the map. */
  readonly tickRate: TickRate;
  /** Seconds until every stage had a way, until there was a proof, and until all was done. */
  readonly joinedAfter: number | null;
  readonly provenAfter: number | null;
  readonly seconds: number;
  /** The run as a file of the game, under the name of its map. */
  readonly file: string | null;
}

/** Checks one of the fixtures, and judges what came out once more, outside of the engine. */
export async function tryMap({ thread, name, ...request }: TryOptions): Promise<Tried> {
  const text = FIXTURE_TEXTS.get(name);
  if (text === undefined) throw new Error(`There is no map "${name}" in fixtures/maps.`);
  const map = mustRead(text);
  const tickRate = tickRateOf(map);
  const begun = performance.now();
  const since = (): number => (performance.now() - begun) / 1000;
  let joinedAfter: number | null = null;
  let provenAfter: number | null = null;
  const onProgress = ({ kind }: CheckProgress): void => {
    if (kind === 'joining') joinedAfter = since();
    if (kind === 'proven') provenAfter = since();
  };
  const answer = await createNodeChecker(thread)({ map, ...request }, { onProgress });
  const seconds = since();
  if (answer.kind !== 'proven') return { answer, tickRate, joinedAfter, provenAfter, seconds, file: null };
  const room = layMap(map, name);
  const replay = await decodeReplay(answer.proof.replay);
  const judgement = judgeRun(room, replay, { hash: mapHash(room) });
  if (!judgement.ok || judgement.ticks !== answer.proof.ticks) throw new Error(`${name}: the proof does not hold.`);
  return { answer, tickRate, joinedAfter, provenAfter, seconds, file: toReplayFile(await encodeReplay({ ...replay, header: { ...replay.header, map: name } })) };
}
