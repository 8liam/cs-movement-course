import type { CourseSettings } from '../lib/course-config/course-config';
import { readConfig } from '../lib/course-config/read-config';
import { checkMaps } from '../lib/map-folder/check-maps';
import type { MapsCheck } from '../lib/map-folder/check-maps';
import type { MapFolder } from '../lib/map-folder/map-folder.types';
import type { FileNote } from '../lib/map-store/map-store.schema';
import { PLUGIN_TEXT } from './vite.config';

export interface Project extends MapsCheck, CourseSettings {}

/** Everything a project says about itself: its settings and its maps, and what is wrong with them. */
export async function readProject(root: string, folder: MapFolder): Promise<Project> {
  const [{ config, problems }, maps] = await Promise.all([readConfig(root), checkMaps(folder)]);
  return { ...config, maps: maps.maps, warnings: maps.warnings, problems: [...problems, ...maps.problems] };
}

/** The name of each file, with what there is to say under it. */
export function notesText(notes: readonly FileNote[], what: string): string {
  return notes.map(({ file, messages }) => [`${file} ${what}`, ...messages.map((message) => `  - ${message}`)].join('\n')).join('\n');
}

/** Why no site can be built from this, or null when it can. */
export function buildProblem({ maps, problems }: Project): string | null {
  if (problems.length > 0) return `${PLUGIN_TEXT.stop}\n${notesText(problems, PLUGIN_TEXT.problem)}`;
  return maps.length === 0 ? PLUGIN_TEXT.noMaps : null;
}
