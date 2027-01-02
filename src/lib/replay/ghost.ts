import type { BuiltRoom } from '../map/map.types';
import { GHOST_TICKS_PER_FRAME } from './ghost.config';
import { ReplayPlayer } from './replay-player';
import type { Replay } from './replay.types';
import { perSecond } from '../room/tick-rate';

/** Where to draw it: the middle of its feet, and how tall it is. */
export interface GhostSpot {
  x: number;
  y: number;
  z: number;
  height: number;
}

/**
 * Another run beside the player, in a sandbox of its own. It follows the clock
 * of the player, so both leave the start together and a new try starts it over.
 */
export class Ghost {
  readonly spot: GhostSpot = { x: 0, y: 0, z: 0, height: 0 };
  private readonly room: BuiltRoom;
  private readonly replay: Replay;
  /** Ticks before its clock starts. */
  private readonly lead: number;
  private player: ReplayPlayer;

  constructor(room: BuiltRoom, replay: Replay, firstTickRunning: number) {
    this.room = room;
    this.replay = replay;
    this.lead = firstTickRunning;
    this.player = new ReplayPlayer(room, replay);
  }

  /** Call once a frame, with the clock of the player in seconds. At 0 it gets ready. False while it is catching up. */
  follow(clock: number): boolean {
    const time = this.lead + Math.max(0, clock) * perSecond(this.replay.header.tickRate);
    const target = Math.ceil(time);
    if (target < this.player.ticks) this.player = new ReplayPlayer(this.room, this.replay);
    for (let count = 0; count < GHOST_TICKS_PER_FRAME && this.player.ticks < target; count++) {
      if (!this.player.step()) break;
    }
    const { player } = this.player.sandbox;
    // Past its finish it stays there.
    const between = this.player.isOver ? 1 : 1 - (target - time);
    const { prevPos, currPos, mins, maxs } = player;
    this.spot.x = prevPos.x + (currPos.x - prevPos.x) * between;
    this.spot.y = prevPos.y + (currPos.y - prevPos.y) * between;
    this.spot.z = prevPos.z + (currPos.z - prevPos.z) * between;
    this.spot.height = maxs.y - mins.y;
    return this.player.isOver || this.player.ticks === target;
  }
}
