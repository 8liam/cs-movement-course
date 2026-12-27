import type { MapFile, MapPart, MapSign, MapSpawn, MapZone, StageZone } from '../map-file/map-file.types';

/** What stands in one of the three lists of a map. */
export type Item = MapPart | MapZone | MapSign;

/** The id of an item, or one of the names `spawnKey` gives for a spawn. */
export type ThingKey = string;

/** Anything in a map that can be selected and moved. */
export type Thing =
  | { readonly kind: 'part'; readonly item: MapPart }
  /** `number` is the number of a stage, for people. The map begins with stage 1, which has no zone. */
  | { readonly kind: 'zone'; readonly item: MapZone; readonly number?: number }
  | { readonly kind: 'sign'; readonly item: MapSign }
  /** Where a player starts, or comes back to in a stage. */
  | { readonly kind: 'spawn'; readonly item: MapSpawn; readonly stage?: StageZone; readonly number?: number };

export type ThingKind = Thing['kind'];
export type Axis = 0 | 1 | 2;
/** One side of a box, along the box's own axes. */
export interface BoxFace {
  readonly axis: Axis;
  readonly side: 'min' | 'max';
}

/** A map after a change, and what is selected then. The selection stays when it is left out. */
export interface Edit {
  readonly map: MapFile;
  readonly selection?: Iterable<ThingKey>;
}

/** Why a change can not be made, for people. */
export interface Refusal {
  readonly message: string;
}

export type EditResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/** What a listener has to look at again. */
export interface EditorChange {
  readonly map: boolean;
  readonly selection: boolean;
  /** Hidden, locked, or the size of the grid. Nothing of it is in the file. */
  readonly setting: boolean;
}
