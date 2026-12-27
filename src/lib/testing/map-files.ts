import { readMap } from '../map-file/read-map';
import type { MapFile, MapPart, MapSign, MapZone } from '../map-file/map-file.types';

const FILES = import.meta.glob<string>('../../../fixtures/maps/*.json', { query: '?raw', import: 'default', eager: true });

/** The text of every map in `fixtures/maps`, by its id. */
export const FIXTURE_TEXTS: ReadonlyMap<string, string> = new Map(
  Object.entries(FILES).map(([path, text]) => [path.replace(/^.*\/|\.json$/g, ''), text]),
);

export function mustRead(text: string): MapFile {
  const reading = readMap(text);
  if (!reading.ok) throw new Error(reading.problems.map(({ message }) => message).join('\n'));
  return reading.map;
}

const FLOOR: MapPart = { id: 'floor', type: 'block', min: [-256, -16, -256], max: [256, 0, 256] };
const START: MapZone = { id: 'start', type: 'start', min: [-256, 0, -64], max: [256, 96, 256] };
const FINISH: MapZone = { id: 'finish', type: 'finish', min: [-256, 0, -256], max: [256, 96, -128] };

/** A small map with nothing wrong with it, and more in it. */
export function mapWith(more: Partial<Omit<MapFile, 'parts' | 'zones' | 'signs'>> & {
  readonly parts?: readonly MapPart[];
  readonly zones?: readonly MapZone[];
  readonly signs?: readonly MapSign[];
} = {}): MapFile {
  const { parts = [], zones = [], signs = [], ...top } = more;
  return {
    version: 1,
    title: 'Test',
    mode: 'bhop',
    movement: 'bhop',
    spawn: { at: [0, 0, 0], yaw: 0 },
    ...top,
    parts: [FLOOR, ...parts],
    zones: [START, ...zones, FINISH],
    signs,
  };
}
