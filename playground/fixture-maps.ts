import { readMap, roomOf } from '../src/index';
import type { RoomDefinition } from '../src/index';

const FILES = import.meta.glob<string>('../fixtures/maps/*.json', { query: '?raw', import: 'default' });
const LOADERS = new Map(Object.entries(FILES).map(([path, load]) => [path.replace(/^.*\/|\.json$/g, ''), load]));

/** Reads one of the maps in `fixtures/maps`. What is wrong with it goes into the error, all at once. */
export async function loadFixture(id: string): Promise<RoomDefinition> {
  const load = LOADERS.get(id);
  if (load === undefined) throw new Error(`There is no map "${id}". There are ${[...LOADERS.keys()].join(', ')}.`);
  const reading = readMap(await load());
  if (!reading.ok) throw new Error([`Map "${id}" cannot be opened.`, ...reading.problems.map(({ message }) => message)].join('\n'));
  for (const { message } of reading.warnings) console.warn(`${id}: ${message}`);
  return roomOf(id, reading.map);
}
