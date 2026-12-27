import type { Point } from '../geometry/geometry.types';
import { add, length as lengthOf, scale, subtract } from '../geometry/vector';
import { fitRamp, aheadAt, rampCursor, rampCut, rampNumber, rampWarning, rightAt, withRampNumber } from '../editor/ramp-numbers';
import type { RampKey } from '../editor/ramp-numbers.config';
import { plainReason } from '../editor/reason';
import { withThings } from '../editor/things';
import type { RampPart } from '../map-file/map-file.types';
import { distanceToLine, reachAlong, windAround } from './aim';
import type { Spot } from './camera';
import { awayFrom, drawArrow, gapBetween } from './handle-shapes';
import { plain } from './numbers';
import { BEND_DOT, LEAST_CHORD, RAMP_ARROWS, RAMP_HINTS, RAMP_LABELS, RAMP_SHARES } from './ramp-handles.config';
import type { Dragging, Handle, HandleSource, Pointer, ToolContext } from './tool.types';
import { COLOURS, HANDLE_RANK, LEAST_SLOPE } from './view.config';

const UP: Point = [0, 1, 0];

/** The number a hand asks for, or null while that can not be told. */
type Wanted = (pointer: Pointer) => number | null;

function noteFor(part: RampPart, key: RampKey, why: string | null): string {
  const unit = key === 'turn' || key === 'yaw' ? '°' : '';
  return [`${RAMP_LABELS[key]} ${plain(rampNumber(part, key))}${unit}`, why, rampWarning(part, key)].filter((line) => line !== null).join('\n');
}

function startPull({ editor, gridFor }: ToolContext, part: RampPart, key: RampKey, wanted: Wanted): Dragging {
  const drag = editor.startDrag(RAMP_LABELS[key]);
  let now = part;
  let why: string | null = null;
  return {
    move: (pointer) => {
      const asked = wanted(pointer);
      if (asked === null) return;
      const fitted = fitRamp(part, key, asked, gridFor(pointer));
      const next = fitted.value === rampNumber(part, key) ? part : withRampNumber(part, key, fitted.value);
      if (drag.update((map) => (next === part ? map : withThings(map, [{ kind: 'part', item: next }])))) {
        now = next;
        ({ why } = fitted);
      } else why = drag.problem === null ? null : plainReason(drag.problem, part);
    },
    end: drag.end,
    cancel: drag.cancel,
    note: () => noteFor(now, key, why),
  };
}

/** Along a line through `at`: `toNumber` says what so many units of it mean for the number. */
function pullAlong(start: Pointer, at: Point, way: Point, toNumber: (reach: number) => number): Wanted {
  const from = reachAlong(start.ray, at, way) ?? 0;
  return ({ ray }) => {
    const reach = reachAlong(ray, at, way);
    return reach === null ? null : toNumber(reach - from);
  };
}

/** An arrow from a point of the ramp, and what pulling it does. */
function arrow(context: ToolContext, part: RampPart, key: Exclude<RampKey, 'turn'>, at: Point, way: Point, wanted: (pointer: Pointer) => Wanted): Handle | null {
  const { from, to } = RAMP_ARROWS[key];
  const ends = awayFrom(context, at, way, from, to);
  if (ends === null) return null;
  const [tail, tip] = [context.camera.project(ends.tail), context.camera.project(ends.tip)];
  if (tail === null || tip === null) return null;
  return {
    id: `ramp-${key}`,
    name: RAMP_HINTS[key],
    label: RAMP_LABELS[key],
    cursor: 'grab',
    rank: HANDLE_RANK.corner,
    distance: (spot) => distanceToLine(spot, tail, tip),
    draw: (pen, isHot) => drawArrow(pen, tail, tip, COLOURS.shape, isHot),
    grab: (pointer) => startPull(context, part, key, wanted(pointer)),
  };
}

/** The end is pulled away from the start, because that is where it goes when a bend gets longer. */
function lengthHandle(context: ToolContext, part: RampPart, end: Point, ahead: Point): Handle | null {
  const chord = subtract(end, part.at);
  const share = lengthOf(chord) / part.length;
  const isRound = Math.hypot(chord[0], chord[2]) / part.length < LEAST_CHORD;
  const way = isRound ? ahead : scale(chord, 1 / lengthOf(chord));
  return arrow(context, part, 'length', end, way, (start) => pullAlong(start, end, way, (reach) => part.length + reach / (isRound ? 1 : share)));
}

/** From its start, the end of an arc is seen at half of its bend. So the hand goes around the start. */
function bendHandle(context: ToolContext, part: RampPart, end: Point, right: Point): Handle | null {
  const { camera } = context;
  const spot = camera.project(end);
  if (spot === null || Math.abs(camera.axes().ahead[1]) < LEAST_SLOPE) return null;
  const pivot: Point = [part.at[0], end[1], part.at[2]];
  const wings = [right, scale(right, -1)].map((way): readonly [Spot, Spot] | null => {
    const ends = awayFrom(context, end, way, BEND_DOT + 4, BEND_DOT + 22);
    const [tail, tip] = ends === null ? [null, null] : [camera.project(ends.tail), camera.project(ends.tip)];
    return tail === null || tip === null ? null : [tail, tip];
  });
  return {
    id: 'ramp-turn',
    name: RAMP_HINTS.turn,
    label: RAMP_LABELS.turn,
    cursor: 'grab',
    rank: HANDLE_RANK.corner + 0.5,
    distance: (pointer) => Math.min(gapBetween(pointer, spot), ...wings.map((wing) => (wing === null ? Infinity : distanceToLine(pointer, ...wing)))),
    draw: (pen, isHot) => {
      for (const wing of wings) if (wing !== null) drawArrow(pen, ...wing, COLOURS.shape, isHot);
      pen.dot(spot, BEND_DOT, COLOURS.shape, isHot);
    },
    grab: (pointer) => {
      const wind = windAround(pointer.ray, pivot);
      return startPull(context, part, 'turn', ({ ray }) => {
        const way = wind(ray);
        return way === null ? null : rampNumber(part, 'turn') + way * 2;
      });
    },
  };
}

/** Pulls the end of the ridge up and down. */
function fallHandle(context: ToolContext, part: RampPart, end: Point): Handle | null {
  const share = part.fallAtEnd === undefined ? 1 : 2;
  return arrow(context, part, 'fall', end, UP, (start) => pullAlong(start, end, UP, (reach) => part.fall - (reach * share) / part.length));
}

/** A lever on the end. The end itself sinks as well when it is tilted, so the tip goes as far as the hand. */
function endFallHandle(context: ToolContext, part: RampPart, end: Point, ahead: Point): Handle | null {
  const fall = rampNumber(part, 'fallAtEnd');
  const steep = Math.hypot(1, fall);
  const way = scale(subtract(ahead, [0, fall, 0]), 1 / steep);
  const ends = awayFrom(context, end, way, RAMP_ARROWS.fallAtEnd.from, RAMP_ARROWS.fallAtEnd.to);
  const [near, tip] = ends === null ? [null, null] : [context.camera.project(ends.tail), context.camera.project(ends.tip)];
  // From above nobody sees how far it tilts.
  if (ends === null || near === null || tip === null || awayFrom(context, end, UP, 0, 1) === null) return null;
  const lever = lengthOf(subtract(ends.tip, end)) / steep;
  return {
    id: 'ramp-fallAtEnd',
    name: RAMP_HINTS.fallAtEnd,
    label: RAMP_LABELS.fallAtEnd,
    cursor: 'ns-resize',
    rank: HANDLE_RANK.corner,
    distance: (spot) => gapBetween(spot, tip),
    draw: (pen, isHot) => {
      pen.path([near, tip], { colour: COLOURS.paper, width: 4, cover: 0.8 }, false);
      pen.path([near, tip], { colour: COLOURS.shape, width: 2, dash: [5, 4] }, false);
      pen.dot(tip, BEND_DOT - 1, COLOURS.shape, isHot);
    },
    grab: (pointer) => startPull(context, part, 'fallAtEnd', pullAlong(pointer, ends.tip, UP, (reach) => fall - reach / (part.length / 2 + lever))),
  };
}

/** The foot of the ridden side goes along that side for the width, and up and down for the steepness. */
function footHandles(context: ToolContext, part: RampPart): readonly (Handle | null)[] {
  const { width, steepness } = part;
  const out = part.face === 'right' ? 1 : -1;
  const footAt = (share: number, reach: number): Point => {
    const { at, yaw } = rampCursor(part, rampCut(part, share));
    return add(at, add(scale(rightAt(yaw), reach), [0, -width * steepness, 0]));
  };
  const outAt = (share: number): Point => scale(rightAt(rampCursor(part, rampCut(part, share)).yaw), out);
  const slope = Math.hypot(1, steepness);
  const along = scale(subtract(outAt(RAMP_SHARES.width), [0, steepness, 0]), 1 / slope);
  const [foot, steep] = [footAt(RAMP_SHARES.width, out * width), footAt(RAMP_SHARES.steepness, out * width)];
  const back = rampNumber(part, 'back');
  const behind = footAt(RAMP_SHARES.back, -out * back);
  const backWay = scale(outAt(RAMP_SHARES.back), -1);
  const down: Point = [0, -1, 0];
  return [
    arrow(context, part, 'width', foot, along, (start) => pullAlong(start, foot, along, (reach) => width + reach / slope)),
    arrow(context, part, 'steepness', steep, down, (start) => pullAlong(start, steep, down, (reach) => steepness + reach / width)),
    arrow(context, part, 'back', behind, backWay, (start) => pullAlong(start, behind, backWay, (reach) => back + reach)),
  ];
}

/** An arrow at the start that points the way the ramp runs. It turns around the start, which stays. */
function wayHandle(context: ToolContext, part: RampPart): Handle | null {
  const { at } = part;
  if (Math.abs(context.camera.axes().ahead[1]) < LEAST_SLOPE) return null;
  const yaw = rampNumber(part, 'yaw');
  const { to } = RAMP_ARROWS.yaw;
  const ends = awayFrom(context, at, scale(aheadAt(yaw), -1), 0, to);
  const [start, tail] = ends === null ? [null, null] : [context.camera.project(at), context.camera.project(ends.tip)];
  if (start === null || tail === null) return null;
  return {
    id: 'ramp-yaw',
    name: RAMP_HINTS.yaw,
    label: RAMP_LABELS.yaw,
    cursor: 'grab',
    rank: HANDLE_RANK.corner,
    distance: (spot) => distanceToLine(spot, start, tail),
    draw: (pen, isHot) => {
      drawArrow(pen, tail, start, COLOURS.shape, isHot);
      pen.dot(tail, BEND_DOT - 1, COLOURS.shape, isHot);
    },
    grab: (pointer) => {
      const wind = windAround(pointer.ray, at);
      return startPull(context, part, 'yaw', ({ ray }) => {
        const way = wind(ray);
        return way === null ? null : yaw + way;
      });
    },
  };
}

/** Every number of one ramp that can be seen, to be pulled. */
export const rampHandles: HandleSource = (context) => {
  const { editor } = context;
  const [thing, another] = editor.movable();
  if (another !== undefined || editor.selection.size > 1 || thing?.kind !== 'part' || thing.item.type !== 'ramp') return [];
  const { item: part } = thing;
  const end = rampCursor(part, 1);
  const [ahead, right] = [aheadAt(end.yaw), rightAt(end.yaw)];
  return [
    lengthHandle(context, part, end.at, ahead),
    bendHandle(context, part, end.at, right),
    fallHandle(context, part, end.at),
    endFallHandle(context, part, end.at, ahead),
    ...footHandles(context, part),
    wayHandle(context, part),
  ].filter((handle) => handle !== null);
};
