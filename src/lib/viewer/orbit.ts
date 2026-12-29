import type { Point } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import { aimOf, boxesOf, cornersOf, lensOf, placeToSee } from '../overlook/overlook';
import type { View } from '../render/stage.types';
import { ORBIT } from './viewer.config';

/** The eight corners of the box around everything. With them alone the camera moves evenly. */
function outerCorners(room: BuiltRoom): readonly Point[] {
  const points = boxesOf(room).flatMap(cornersOf);
  if (points.length === 0) return [room.spawn.at];
  // Not spread into Math.min, because a map can have more corners than a call takes arguments.
  const least = (axis: 0 | 1 | 2): number => points.reduce((so, point) => Math.min(so, point[axis]), Infinity);
  const most = (axis: 0 | 1 | 2): number => points.reduce((so, point) => Math.max(so, point[axis]), -Infinity);
  return cornersOf({ min: { x: least(0), y: least(1), z: least(2) }, max: { x: most(0), y: most(1), z: most(2) } });
}

/** A slow flight around a map, always so far away that all of it is seen. */
export class Orbit {
  private readonly room: BuiltRoom;
  private readonly corners: readonly Point[];
  private yaw: number = ORBIT.yaw;

  /** The room should be an open one, or there is nothing to see but walls. */
  constructor(room: BuiltRoom) {
    this.room = room;
    this.corners = outerCorners(room);
  }

  /** Turns by a number of degrees, by itself or after a finger. */
  turn(degrees: number): void {
    this.yaw = (this.yaw + degrees) % 360;
  }

  view(aspect: number): View {
    const { yaw } = this;
    const { fov, pitch, margins } = ORBIT;
    const place = placeToSee(this.corners, aimOf(yaw, pitch), lensOf(fov, aspect), margins) ?? this.room.spawn.at;
    return { x: place[0], y: place[1], z: place[2], yaw, pitch, fov, submerged: false, room: this.room.definition.id, isClear: true };
  }
}
