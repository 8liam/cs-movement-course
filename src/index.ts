export { defineCourse } from './lib/course-config/course-config';
export type { CourseConfig } from './lib/course-config/course-config';
export type { Box, Convex, Face, Point } from './lib/geometry/geometry.types';
export { courseRooms } from './lib/hub/course-rooms';
export { UNIT_RANGE } from './lib/input/view-angles.config';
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
export { layRamp, leastRampLength, rampPieces } from './lib/room/ramp';
export type { Cursor, Ramp, RampPiece, RampShape, Side } from './lib/room/ramp.types';
export {
  FLOOR_THICKNESS,
  FREE_MOVEMENT,
  DEFAULT_TICK_RATE,
  HUB_ID,
  KSF_MOVEMENT,
  KZT_MOVEMENT,
  KZ_MOVEMENT,
  MODES,
  SKZ_MOVEMENT,
  STOCK_MOVEMENT,
  SURF_PRESPEED,
  TICK_RATES,
  WALL_THICKNESS,
} from './lib/room/room.config';
export { perSecond, tickRateOf } from './lib/room/tick-rate';
export { buildShell } from './lib/room/room-shell';
export type { ShellOptions } from './lib/room/room-shell';
export type {
  BuiltBooster,
  BuiltPlatform,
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
  TickRate,
  Zone,
  ZoneKind,
} from './lib/room/room.types';
export { Sandbox } from './lib/sandbox/sandbox';
export { LIBRARY_VERSION, PHYSICS_VERSION, RULES_VERSION } from './lib/sandbox/sandbox.config';
export type { JumpState, ResetReason, RunPhase, RunState, SandboxEvents, ScoreEvent } from './lib/sandbox/sandbox.types';
export { LiveRun } from './lib/replay/live-run';
export type { Hands, LiveEvents, LiveOptions } from './lib/replay/live-run';
export { checkBelongs, playReplay } from './lib/replay/play-replay';
export { judgeRun } from './lib/replay/judge-run';
export { FILE_ENDING, REPLAY_LIMITS, REPLAY_VERSION } from './lib/replay/replay.config';
export type { JudgeProblem, ReplayProblem } from './lib/replay/replay.config';
export type { JudgeOptions, Judgement, PlayOptions, PlayResult, RecorderState, Replay, RunAbout } from './lib/replay/replay.types';
export { decodeReplay, encodeReplay, fromReplayFile, toReplayFile } from './lib/replay/replay-codec';
export { ReplayError } from './lib/replay/replay-error';
export { ReplayPlayer } from './lib/replay/replay-player';
export type { ReplayHeader } from './lib/replay/replay-schema';
export { RunRecorder } from './lib/replay/run-recorder';
