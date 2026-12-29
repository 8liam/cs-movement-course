import type { MapPart, MapZone } from '../map-file/map-file.types';

/** One of each type, some of them turned, with whole numbers. None is the same after a turn or a mirror. */
export const EVERY_PART: readonly MapPart[] = [
  { id: 'block-1', type: 'block', min: [16, 0, -64], max: [80, 32, 16] },
  { id: 'block-turned', type: 'block', min: [16, 0, -64], max: [80, 32, 16], yaw: 30 },
  { id: 'block-odd', type: 'block', min: [0, 0, 0], max: [5, 3, 10] },
  { id: 'wedge-1', type: 'wedge', min: [0, 0, 0], max: [64, 48, 128], rise: 'north', low: 16 },
  { id: 'wedge-east', type: 'wedge', min: [0, 0, 0], max: [64, 48, 128], rise: 'east', yaw: -20 },
  { id: 'stairs-1', type: 'stairs', min: [32, 0, 32], max: [96, 64, 160], rise: 'west', steps: 4 },
  { id: 'window-x', type: 'window', min: [0, 0, 0], max: [256, 128, 16], hole: { min: [32, 24], max: [96, 100] } },
  { id: 'window-z', type: 'window', min: [0, 0, 0], max: [16, 128, 256], hole: { min: [32, 0], max: [96, 100] } },
  { id: 'window-turned', type: 'window', min: [0, 0, 0], max: [16, 128, 256], hole: { min: [32, 0], max: [96, 100] }, yaw: 45 },
  { id: 'hull-1', type: 'hull', points: [[0, 0, 0], [64, 0, 0], [0, 0, 96], [16, 48, 32]] },
  { id: 'hull-turned', type: 'hull', points: [[0, 0, 0], [64, 0, 0], [0, 0, 96], [16, 48, 32]], yaw: 10 },
  { id: 'column-1', type: 'column', at: [100, 0, 40], radius: 32, height: 64, sides: 5 },
  { id: 'column-turned', type: 'column', at: [100, 0, 40], radius: 32, height: 64, sides: 5, yaw: 25 },
  { id: 'ramp-1', type: 'ramp', at: [10, 200, -30], yaw: 0, face: 'left', length: 400, fall: 0.3, width: 128, steepness: 1.25 },
  { id: 'ramp-bent', type: 'ramp', at: [10, 200, -30], yaw: 60, face: 'right', length: 600, fall: 0.3, fallAtEnd: 0.1, turn: 45, width: 128, steepness: 1.25, back: 16 },
  { id: 'ladder-1', type: 'ladder', min: [0, 0, 0], max: [32, 128, 8] },
  { id: 'platform-1', type: 'platform', min: [0, 0, 0], max: [96, 16, 64], travel: [32, 48, -256], seconds: 2, wait: 1, offset: 3 },
  { id: 'platform-turned', type: 'platform', min: [0, 0, 0], max: [96, 16, 64], yaw: 20, travel: [0, 128, 0], seconds: 1.5, surface: 'glass' },
  { id: 'booster-1', type: 'booster', min: [0, 0, 0], max: [96, 32, 64], yaw: 90, pitch: 30, speed: 700 },
  { id: 'booster-turned', type: 'booster', min: [0, 0, 0], max: [96, 32, 64], yaw: -35, speed: 1200 },
  { id: 'water-1', type: 'water', min: [0, -64, 0], max: [128, 0, 256] },
];

export const EVERY_ZONE: readonly MapZone[] = [
  { id: 'zone-start', type: 'start', min: [0, 0, 0], max: [128, 96, 64] },
  { id: 'zone-stage', type: 'stage', min: [0, 0, 200], max: [128, 96, 264], spawn: { at: [64, 0, 232], yaw: 90 } },
  { id: 'zone-finish', type: 'finish', min: [0, 0, 400], max: [128, 96, 464] },
  { id: 'zone-reset', type: 'reset', min: [-64, -96, 0], max: [128, -80, 464] },
];
