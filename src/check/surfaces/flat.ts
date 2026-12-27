import type { Flat, Tile } from './surfaces.types';

/** Is the square of the hull around this spot over the polygon? Both are convex, so one gap along any side tells. */
export function isOver(corners: readonly Flat[], x: number, z: number, half: number): boolean {
  let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [cornerX, cornerZ] of corners) {
    minX = Math.min(minX, cornerX);
    maxX = Math.max(maxX, cornerX);
    minZ = Math.min(minZ, cornerZ);
    maxZ = Math.max(maxZ, cornerZ);
  }
  if (x + half <= minX || x - half >= maxX || z + half <= minZ || z - half >= maxZ) return false;
  let area = 0;
  for (const [index, [fromX, fromZ]] of corners.entries()) {
    const [toX, toZ] = corners[(index + 1) % corners.length] ?? [fromX, fromZ];
    area += fromX * toZ - toX * fromZ;
  }
  const side = Math.sign(area);
  for (const [index, [fromX, fromZ]] of corners.entries()) {
    const [toX, toZ] = corners[(index + 1) % corners.length] ?? [fromX, fromZ];
    const [alongX, alongZ] = [toX - fromX, toZ - fromZ];
    // The corner of the square that is furthest inside.
    const inside = side * (alongX * (z - fromZ) - alongZ * (x - fromX)) + half * (Math.abs(alongX) + Math.abs(alongZ));
    if (inside <= 0) return false;
  }
  return true;
}

/** Height of the plane at a spot. */
export function heightAt({ normal: [x, y, z], distance }: Tile, atX: number, atZ: number): number {
  return (distance - x * atX - z * atZ) / y;
}

/** Height of the feet of a hull that rests on the plane there: on a slope one corner touches first. */
export function feetOn(tile: Tile, x: number, z: number, half: number): number {
  const [normalX, normalY, normalZ] = tile.normal;
  return heightAt(tile, x, z) + (half * (Math.abs(normalX) + Math.abs(normalZ))) / normalY;
}
