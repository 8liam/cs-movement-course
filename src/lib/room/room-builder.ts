import { cos, sin } from '@unsurf/cs-movement';
import { boundsOf, boxCorners, convexFromPoints } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { LABEL_LIFT, LABEL_SIZE } from './room.config';
import type {
  BuiltBooster,
  BuiltPlatform,
  BuiltSolid,
  BuiltVolume,
  Label,
  LabelOptions,
  Portal,
  RoomBuilder,
  RoomDefinition,
  RoomGeometry,
  Stage,
  Surface,
  Zone,
  ZoneKind,
} from './room.types';

/** Accepts any two opposite corners. */
function toBox(a: Point, b: Point): Box {
  const box = boundsOf([a, b]);
  for (const axis of [0, 1, 2] as const) {
    if (box.max[axis] <= box.min[axis]) throw new Error(`Flat box at ${a.join(', ')}.`);
  }
  return box;
}

function boxVolume(min: Point, max: Point): BuiltVolume {
  return convexFromPoints(boxCorners(toBox(min, max)));
}

/** Runs the `build` of a definition and collects what it describes. */
export function layOutRoom(definition: RoomDefinition): RoomGeometry {
  const solids: BuiltSolid[] = [];
  const ladders: BuiltVolume[] = [];
  const water: BuiltVolume[] = [];
  const platforms: BuiltPlatform[] = [];
  const boosters: BuiltBooster[] = [];
  const zones: Zone[] = [];
  const stages: Stage[] = [];
  const portals: Portal[] = [];
  const labels: Label[] = [];

  const addLabel = (on: Label['on'], text: string, options: LabelOptions): void => {
    labels.push({
      text,
      on,
      at: options.at,
      yaw: options.yaw ?? 0,
      size: options.size ?? LABEL_SIZE,
      align: options.align ?? 'center',
      tone: options.tone ?? 'ink',
    });
  };

  const builder: RoomBuilder = {
    box: (min, max, surface: Surface = 'block') => {
      solids.push({ ...boxVolume(min, max), surface });
    },
    hull: (points, surface: Surface = 'block') => {
      solids.push({ ...convexFromPoints(points), surface });
    },
    slope: (points, ruling) => {
      solids.push({ ...convexFromPoints(points), surface: 'block', ruling });
    },
    ladder: (min, max) => {
      ladders.push(boxVolume(min, max));
    },
    water: (min, max) => {
      water.push(boxVolume(min, max));
    },
    add: (parts) => {
      solids.push(...parts.solids);
      ladders.push(...parts.ladders);
      water.push(...parts.water);
      platforms.push(...parts.platforms);
      boosters.push(...parts.boosters);
    },
    zone: (kind: ZoneKind, min, max) => {
      zones.push({ kind, ...toBox(min, max) });
    },
    stage: (stage) => {
      stages.push(stage);
    },
    portal: (portal) => {
      portals.push(portal);
    },
    floorText: (text, options) => {
      const [x, y, z] = options.at;
      addLabel('floor', text, { ...options, at: [x, y + LABEL_LIFT, z] });
    },
    wallText: (text, options) => {
      const [x, y, z] = options.at;
      const yaw = ((options.yaw ?? 0) * Math.PI) / 180;
      // Off the wall, back toward the reader.
      const at: Point = [x + sin(yaw) * LABEL_LIFT, y, z + cos(yaw) * LABEL_LIFT];
      addLabel('wall', text, { ...options, at });
    },
  };

  definition.build(builder);
  return { solids, ladders, water, platforms, boosters, zones, stages, portals, labels };
}
