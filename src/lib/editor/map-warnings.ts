import type { MapFile, MapZone, Problem } from '../map-file/map-file.types';
import { WARNING_TEXT } from '../map-file/problems.config';
import { isListKey, subjectOf } from '../map-file/subject';
import { warningsOf } from '../map-file/warnings';
import type { ThingKey } from './editor.types';
import { laidRoom } from './laid-room';
import type { MapEditor } from './map-editor';
import { RestLook } from './rest-look';
import { spawnKey, thingsOf } from './things';

/** Something worth a look. */
export interface MapWarning {
  /** What it is about, or null for the map as a whole. */
  readonly key: ThingKey | null;
  /** In plain words, without the name of the thing in front. */
  readonly text: string;
  /** The kind of zone that is missing, for a warning about that. */
  readonly missing: Extract<MapZone['type'], 'start' | 'finish'> | null;
}

const PLACE = /^(?<list>[a-z]+)(?:\[(?<index>\d+)\](?:\.(?<rest>[a-z]+))?)?/i;
const MISSING = { [WARNING_TEXT.noStart]: 'start', [WARNING_TEXT.noFinish]: 'finish' } as const;

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A path like `zones[3].spawn` as the thing in the map that it names. */
function toWarning(map: MapFile, { path, message }: Problem): MapWarning {
  const { list = '', index = '', rest = '' } = PLACE.exec(path)?.groups ?? {};
  const missing = Object.entries(MISSING).find(([text]) => text === message)?.[1] ?? null;
  const plain = (subject: string): string => capital(message.startsWith(`${subject}: `) ? message.slice(subject.length + 2) : message);
  if (list === 'spawn') return { key: spawnKey(), text: plain('Map'), missing };
  const item = isListKey(list) && index !== '' ? map[list][Number(index)] : undefined;
  if (!isListKey(list) || item === undefined) return { key: null, text: plain('Map'), missing };
  return { key: list === 'zones' && rest === 'spawn' ? spawnKey(item.id) : item.id, text: plain(subjectOf(list, Number(index), item)), missing };
}

/** Everything in a map that is worth a look. It is slow where the map is large. */
export function findWarnings(map: MapFile): readonly MapWarning[] {
  return warningsOf(map, laidRoom(map)).map((problem) => toWarning(map, problem));
}

/** Looks at the map again a moment after it changed, and never while something is dragged. */
export class MapWarnings {
  private readonly listeners = new Set<() => void>();
  private found: readonly MapWarning[] = [];

  constructor(editor: MapEditor) {
    new RestLook(editor, (map) => this.look(map)).look();
  }

  /** Those of a moment ago. What they are about may be gone by now. */
  get list(): readonly MapWarning[] {
    return this.found;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private look(map: MapFile): void {
    this.found = findWarnings(map);
    for (const listener of this.listeners) listener();
  }
}

const WATCHES = new WeakMap<MapEditor, MapWarnings>();

/** One for each open map, for the list and for the picture. */
export function warningsFor(editor: MapEditor): MapWarnings {
  const known = WATCHES.get(editor);
  if (known !== undefined) return known;
  const watch = new MapWarnings(editor);
  WATCHES.set(editor, watch);
  return watch;
}

/** The things in the map now that a warning is about, each once. */
export function warnedKeys(editor: MapEditor): ReadonlySet<ThingKey> {
  const things = thingsOf(editor.map);
  return new Set(warningsFor(editor).list.flatMap(({ key }) => (key !== null && things.has(key) ? [key] : [])));
}
