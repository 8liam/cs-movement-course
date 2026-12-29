import { WATER_LEVEL } from '@unsurf/cs-movement';
import type { View } from '../render/stage.types';
import type { Sandbox } from '../sandbox/sandbox';

/** Between the last two ticks for position, but always the newest view angles. */
export function aimView(view: View, sandbox: Sandbox, alpha: number): void {
  const { player, settings, room } = sandbox;
  const { prevPos, currPos, prevEye, currEye } = player;
  view.x = prevPos.x + (currPos.x - prevPos.x) * alpha;
  view.y = prevPos.y + (currPos.y - prevPos.y) * alpha + prevEye + (currEye - prevEye) * alpha;
  view.z = prevPos.z + (currPos.z - prevPos.z) * alpha;
  view.yaw = player.yaw;
  view.pitch = player.pitch;
  view.fov = settings.fov;
  view.room = room.definition.id;
  view.ticks = Math.max(0, sandbox.ticksSinceSpawn - 1 + alpha);
  view.tickRate = settings.tickRate;
  view.submerged = player.waterLevel >= WATER_LEVEL.Waist && room.world.isPointInWater(view);
}

/** What a player sees before the first tick. */
export function startView(sandbox: Sandbox): View {
  const view: View = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0, submerged: false, room: sandbox.room.definition.id };
  aimView(view, sandbox, 1);
  return view;
}
