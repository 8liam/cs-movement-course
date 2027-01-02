import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { canMeasure } from '../check/can-measure';
import type { CheckAnswer, CheckProgress, Checker } from '../check/check.types';
import { createNodeChecker } from '../check/node-checker';
import { isNotJoined } from '../check/not-joined';
import { checkMaps } from '../lib/map-folder/check-maps';
import type { GoodMap } from '../lib/map-folder/check-maps';
import { openMapFolder } from '../lib/map-folder/map-folder';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';
import { decodeReplay, encodeReplay, toReplayFile } from '../lib/replay/replay-codec';
import { FILE_ENDING } from '../lib/replay/replay.config';
import { perSecond } from '../lib/room/tick-rate';
import { seconds as timeText } from '../utils/format';
import { notesText } from '../vite/project';
import { PLUGIN_TEXT } from '../vite/vite.config';
import { PlainError } from './arguments';
import type { Wish } from './arguments';
import { CHECK_DEFAULTS, CHECK_TASK, CLI_TEXT, EXIT } from './cli.config';
import { CHECK_WORDS } from './run-check.config';
import { mapTickRate } from '../lib/map-file/lay-map';

type CheckWish = Extract<Wish, { do: 'check' }>;

export interface CheckSurroundings {
  readonly root: string;
  readonly say: (text: string) => void;
  readonly check?: Checker;
}

/** The maps that were asked for. What is wrong with others is only said when all were asked for. */
async function mapsFor(root: string, { map: id }: CheckWish, say: CheckSurroundings['say']): Promise<{ readonly maps: readonly GoodMap[]; readonly isWhole: boolean }> {
  if (!existsSync(join(root, MAPS_FOLDER))) throw new PlainError(CLI_TEXT.noProject(CHECK_TASK), EXIT.failed);
  const { maps, problems } = await checkMaps(openMapFolder(root));
  const wrong = id === undefined ? problems : problems.filter(({ file }) => file === `${MAPS_FOLDER}/${id}.json`);
  if (wrong.length > 0) say(notesText(wrong, PLUGIN_TEXT.problem));
  if (id === undefined) return { maps, isWhole: wrong.length === 0 };
  const found = maps.filter((map) => map.id === id);
  if (found.length === 0 && wrong.length === 0) throw new PlainError(CHECK_WORDS.noMap(id, maps.map((map) => map.id)), EXIT.failed);
  return { maps: found, isWhole: wrong.length === 0 };
}

/** The file that the game would write for this run, under the name of its map. */
async function save(root: string, id: string, encoded: string): Promise<string> {
  const { header, ...tracks } = await decodeReplay(encoded);
  const file = `${id}${FILE_ENDING}`;
  await writeFile(join(root, file), toReplayFile(await encodeReplay({ header: { ...header, map: id }, ...tracks })));
  return file;
}

/** Looks for a run through maps of a project and says what came out. Gives the exit code. */
export async function runCheck(wish: CheckWish, { root, say, check = createNodeChecker() }: CheckSurroundings): Promise<number> {
  const { seed, patience, measures, threads = Math.min(CHECK_DEFAULTS.mostThreads, Math.max(1, availableParallelism() - 1)) } = wish;
  const { maps, isWhole } = await mapsFor(root, wish, say);
  const kinds = new Set<CheckAnswer['kind']>();
  for (const { id, map } of maps) {
    say(CHECK_WORDS.begin(id));
    const stages = map.zones.filter(({ type }) => type === 'stage').length + 1;
    const begun = performance.now();
    const onProgress = (progress: CheckProgress): void => {
      if (progress.kind !== 'proven') return;
      say(CHECK_WORDS.proven(timeText(progress.proof.ticks / perSecond(mapTickRate(map))), ((performance.now() - begun) / 1000).toFixed(1)));
      if (measures) say(canMeasure(map) ? CHECK_WORDS.measuring : CHECK_WORDS.notMeasured);
    };
    // Each check has all threads.
    // oxlint-disable-next-line no-await-in-loop
    const answer = await check({ map, seed, patience, measures, threads }, { onProgress });
    kinds.add(answer.kind);
    if (answer.kind === 'refused') say(CHECK_WORDS.refused(answer.message));
    if (answer.kind === 'open') {
      say(CHECK_WORDS.open(answer.seconds.toFixed(1)));
      for (const line of isNotJoined(answer.stuck, stages) ? [CHECK_WORDS.notJoined] : answer.stuck.map((stuck) => CHECK_WORDS.stuck(stuck, stages))) say(line);
    }
    if (answer.kind !== 'proven') continue;
    for (const measure of answer.measures) say(CHECK_WORDS.measured(measure, stages));
    // oxlint-disable-next-line no-await-in-loop
    if (wish.save) say(CHECK_WORDS.saved(await save(root, id, answer.proof.replay)));
  }
  if (kinds.has('proven')) say(CHECK_WORDS.provenMeans);
  if (kinds.has('open')) say(CHECK_WORDS.openMeans);
  return isWhole && !kinds.has('refused') ? EXIT.ok : EXIT.failed;
}
