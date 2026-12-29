import type { Hardness, StageMeasure, Stuck } from '../check/check.types';
import type { Point } from '../lib/geometry/geometry.types';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';

const HARD_WORDS = { easy: 'easy', medium: 'medium', hard: 'hard' } as const satisfies Record<Hardness, string>;

const spot = (point: Point): string => point.map(Math.round).join(', ');
const stageOf = (stage: number, stages: number): string => (stages === 1 ? 'The whole map' : `Stage ${stage + 1}`);

export const CHECK_WORDS = {
  begin: (id: string) => `${id}: looking for a run...`,
  proven: (time: string, seconds: string) => `  Found a run of ${time} s. It took ${seconds} s to find.`,
  open: (seconds: string) => `  No run was found in ${seconds} s.`,
  stuck: ({ stage, from, to }: Stuck, stages: number) =>
    from === null || to === null ? `  ${stageOf(stage, stages)}: it found no way on.` : `  ${stageOf(stage, stages)}: it got no further than from ${spot(from)} toward ${spot(to)}.`,
  notJoined: '  Each stage can be done by itself, but no run was found that does them in one go.',
  measuring: '  Measuring how hard it is. This takes minutes...',
  notMeasured: '  How hard it is can not be said for a map with moving platforms.',
  measured: ({ stage, hardness, worked, tries }: StageMeasure, stages: number) =>
    hardness === null ? `  ${stageOf(stage, stages)}: could not be measured.` : `  ${stageOf(stage, stages)}: ${HARD_WORDS[hardness]}. ${worked} of ${tries} tries with the errors of a person got through.`,
  refused: (message: string) => `  ${message}`,
  saved: (file: string) => `  The run is in ${file}. The game can open it.`,
  /** What an answer means. Printed once, at the end. */
  provenMeans: '\nA found run proves that a run within the limits of a hand exists.',
  openMeans: '\nNot found does not mean impossible. Try another --seed or a longer --patience.',
  noMap: (id: string, ids: readonly string[]) => `There is no map "${id}" in ${MAPS_FOLDER}/ that can be used.${ids.length === 0 ? '' : ` There is ${ids.join(', ')}.`}`,
} as const;
