import type { Box, Point } from '../../src/lib/geometry/geometry.types.ts';

/** A block of a VMF: its name, its keys and the blocks in it. */
export interface VmfNode {
  readonly name: string;
  readonly keys: ReadonlyMap<string, string>;
  /** Every key with its value, for the blocks that have one key many times. */
  readonly entries: readonly (readonly [key: string, value: string])[];
  readonly children: readonly VmfNode[];
}

/** One solid in the coordinates of the VMF. */
export interface VmfSolid {
  readonly id: string;
  readonly corners: readonly Point[];
  /** Six sides along the axes. */
  readonly isBox: boolean;
  /** In lower case. */
  readonly materials: readonly string[];
}

export interface ImportPlan {
  /** Of the map here. */
  readonly id: string;
  /** Name of the folder and of the file in it. */
  readonly source: string;
  readonly title: string;
  readonly author: string;
  /** The `targetname` of the place where a run begins, and where every fall goes back to. */
  readonly home: string;
  readonly start: Box;
  readonly finish: Box;
}
