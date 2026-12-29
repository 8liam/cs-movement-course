import { FOV_ASPECT } from '../render/render.config';
import { EYE_FOV, LEAST_WIDTH_FOV, MOST_HEIGHT_FOV } from './viewer.config';

const RADIANS = Math.PI / 180;

/** The field of view of the game, and wider on a tall screen, where little would be left of it from side to side. */
export function fovFor(aspect: number): number {
  const heightOf = (fov: number): number => Math.tan((fov * RADIANS) / 2) / FOV_ASPECT;
  const wanted = Math.tan((LEAST_WIDTH_FOV * RADIANS) / 2) / aspect;
  const high = Math.max(heightOf(EYE_FOV), Math.min(wanted, Math.tan((MOST_HEIGHT_FOV * RADIANS) / 2)));
  return (2 * Math.atan(high * FOV_ASPECT)) / RADIANS;
}
