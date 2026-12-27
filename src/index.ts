export { defineCourse } from './lib/course-config/course-config';
export type { CourseConfig } from './lib/course-config/course-config';
export type { Box, Convex, Face, Point } from './lib/geometry/geometry.types';
export { courseRooms } from './lib/hub/course-rooms';
export { buildMap, buildRoom } from './lib/map/map';
export type { BuiltPortal, BuiltRoom, BuiltStage, SandboxMap } from './lib/map/map.types';
export { emptyMap } from './lib/map-file/empty-map';
export { layMap, roomOf } from './lib/map-file/lay-map';
export { layPart, rampRidge } from './lib/map-file/lay-part';
export { LIMITS, MAP_VERSION, PRESETS, RISES, SURFACES } from './lib/map-file/map-file.config';
export { mapFileSchema } from './lib/map-file/map-file.schema';
export type {
  MapFile,
  MapPart,
  MapReading,
  MapSign,
  MapSpawn,
  MapZone,
  PartOf,
  PartType,
  Preset,
  Problem,
  RampPart,
  Rise,
  StageZone,
} from './lib/map-file/map-file.types';
export { hashInput, mapHash } from './lib/map-file/map-hash';
export { isMapId, readMap } from './lib/map-file/read-map';
export { warningsOf } from './lib/map-file/warnings';
export { writeMap } from './lib/map-file/write-map';
export { layRamp, rampPieces } from './lib/room/ramp';
export type { Cursor, Ramp, RampPiece, RampShape, Side } from './lib/room/ramp.types';
export {
  FLOOR_THICKNESS,
  FREE_MOVEMENT,
  HUB_ID,
  KZT_MOVEMENT,
  KZ_MOVEMENT,
  MODES,
  STOCK_MOVEMENT,
  SURF_PRESPEED,
  WALL_THICKNESS,
} from './lib/room/room.config';
export { buildShell } from './lib/room/room-shell';
export type { ShellOptions } from './lib/room/room-shell';
export type {
  BuiltSolid,
  BuiltVolume,
  Label,
  LabelAlign,
  LabelOptions,
  LabelTone,
  LaidParts,
  Mode,
  MovementSettings,
  Portal,
  Prestrafe,
  RoomBuilder,
  RoomDefinition,
  RoomGeometry,
  RoomId,
  Ruling,
  ScoreKind,
  Spawn,
  Stage,
  Surface,
  Zone,
  ZoneKind,
} from './lib/room/room.types';
export { Sandbox } from './lib/sandbox/sandbox';
export type { JumpState, ResetReason, RunPhase, RunState, SandboxEvents } from './lib/sandbox/sandbox.types';
