import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { MapFile } from '../map-file/map-file.types';
import { writeMap } from '../map-file/write-map';
import { MAPS_FOLDER } from '../map-folder/map-folder.config';
import { syncBoards } from '../../board/sync-boards';

export { hopping, runText, stepping } from './scripted-run';
export type { Act } from './scripted-run';

/** The body of an issue as the form writes it. */
export function issueBody(map: string, run: string): string {
  return `### Map\n\n${map}\n\n### Run\n\n\`\`\`text\n${run}\n\`\`\``;
}

export interface TestRepository {
  readonly root: string;
  /** The name has the owner in it, as in `mapper/hops`. */
  putMap(name: string, map: MapFile): Promise<void>;
  remove(): Promise<void>;
}

/** A board repository in a folder of its own, with a board for each map. */
export async function makeRepository(maps: Readonly<Record<string, MapFile>>): Promise<TestRepository> {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'course-board-')));
  await mkdir(join(root, MAPS_FOLDER));
  const putMap = async (name: string, map: MapFile): Promise<void> => {
    const file = join(root, MAPS_FOLDER, `${name}.json`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, writeMap(map));
  };
  for (const [name, map] of Object.entries(maps)) await putMap(name, map);
  await syncBoards(root);
  return { root, putMap, remove: () => rm(root, { recursive: true, force: true }) };
}
