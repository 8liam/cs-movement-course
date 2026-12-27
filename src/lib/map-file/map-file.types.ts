import type { z } from 'zod';
import type { PRESETS, RISES } from './map-file.config';
import type { mapFileSchema } from './map-file.schema';

type ReadonlyDeep<Value> = Value extends object ? { readonly [Key in keyof Value]: ReadonlyDeep<Value[Key]> } : Value;

/** One map, as it is written in a file. See docs/map-format.md. */
export type MapFile = ReadonlyDeep<z.infer<typeof mapFileSchema>>;

export type MapPart = MapFile['parts'][number];
export type PartType = MapPart['type'];
/** The parts of one type. */
export type PartOf<Type extends PartType> = Extract<MapPart, { readonly type: Type }>;
export type RampPart = PartOf<'ramp'>;

export type MapZone = MapFile['zones'][number];
export type StageZone = Extract<MapZone, { readonly type: 'stage' }>;
export type MapSign = MapFile['signs'][number];
export type MapSpawn = MapFile['spawn'];

export type Preset = (typeof PRESETS)[number];
export type Rise = (typeof RISES)[number];

/** Something wrong with a map, or worth a look, in words for whoever builds it. */
export interface Problem {
  /** The part, zone or sign it is about. Left out for the map as a whole. */
  readonly partId?: string;
  /** Where in the file, like `parts[3].width`. Empty for the file as a whole. */
  readonly path: string;
  readonly message: string;
}

export type MapReading =
  | { readonly ok: true; readonly map: MapFile; readonly warnings: readonly Problem[] }
  | { readonly ok: false; readonly problems: readonly Problem[] };
