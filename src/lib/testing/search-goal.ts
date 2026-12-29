import { Explorer } from '../../check/search/explore';
import type { Stop } from '../../check/search/explore.types';
import { Lab } from '../../check/search/lab';
import { layMap } from '../map-file/lay-map';
import type { MapFile } from '../map-file/map-file.types';
import { FIXTURE_TEXTS, mustRead } from './map-files';

export const labOf = (id: string, more: Partial<MapFile> = {}): Lab => new Lab(layMap({ ...mustRead(FIXTURE_TEXTS.get(id) ?? ''), ...more }, id));

/** Searches with a fixed number of tries, so that a slow computer finds the same. */
export function goalOf(lab: Lab, seed: number, steps: number): { readonly goal: Stop; readonly ground: ReturnType<Lab['groundOf']> } {
  const ground = lab.groundOf(0, seed);
  const explorer = new Explorer(ground);
  explorer.begin(ground.simulator.atStage(0, ground.surfaces.slopes, 0));
  for (let step = 0; step < steps && explorer.goals.length === 0; step++) explorer.step();
  const [goal] = explorer.goals;
  if (goal === undefined) throw new Error('No way was found.');
  return { goal, ground };
}
