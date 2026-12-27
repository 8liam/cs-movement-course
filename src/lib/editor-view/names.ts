import type { Point } from '../geometry/geometry.types';
import type { MapEditor } from '../editor/map-editor';
import type { Thing, ThingKey } from '../editor/editor.types';
import { keyOf, nameOf, thingsOf } from '../editor/things';
import { isCovered } from '../editor/pick';
import { fallSpot, isOnCanvas, nameSpot } from './base-layers';
import type { Spot } from './camera';
import { markerColour } from './markers';
import { plain } from './numbers';
import type { Pen, TagBox } from './pen';
import { COLOURS, MOST_NAMES, NAME_ABOVE, NAME_REACH, VIEW_NOTES, ZONE_NAMES } from './view.config';

function markerName(thing: Thing): string {
  return thing.kind === 'zone' && thing.number === undefined ? (thing.item.name ?? ZONE_NAMES[thing.item.type]) : nameOf(thing);
}

/** Writes the names of zones, spawns and the fall height over the picture, and knows where they are. */
export class Names {
  private places: { readonly key: ThingKey; readonly box: TagBox }[] = [];

  /** Without `isAll` only what is selected has its name. */
  draw(pen: Pen, { map, hidden, selection }: MapEditor, isAll: boolean): void {
    this.places = [];
    const { camera } = pen;
    /** A wall in front of it hides a name, as it hides what is named. */
    const isBehind = (point: Point): boolean => !camera.isFlat && isCovered(map, camera.position, point, (key) => hidden.has(key));
    const found = [...thingsOf(map).values()].flatMap((thing) => {
      if ((thing.kind !== 'zone' && thing.kind !== 'spawn') || hidden.has(keyOf(thing))) return [];
      const isSelected = selection.has(keyOf(thing));
      if (!isAll && !isSelected) return [];
      const spot = camera.project(nameSpot(thing));
      if (spot === null || !isOnCanvas(spot, camera.size)) return [];
      return camera.isFlat || spot.depth < NAME_REACH || isSelected ? [{ thing, spot, isSelected }] : [];
    });
    // What is selected and then the closest first: one that would lie on it is left out.
    const order = found.toSorted((a, b) => Number(b.isSelected) - Number(a.isSelected) || a.spot.depth - b.spot.depth);
    for (const { thing, spot, isSelected } of order.slice(0, MOST_NAMES)) {
      if (!isSelected && isBehind(nameSpot(thing))) continue;
      const style = { colour: isSelected ? COLOURS.selected : markerColour(thing), isSolid: true };
      const box = pen.tag({ x: spot.x, y: spot.y - NAME_ABOVE }, markerName(thing), style);
      if (box !== null) this.places.push({ key: keyOf(thing), box });
    }
    if (!isAll) return;
    const fall = fallSpot(map);
    const spot = camera.mode === 'top' ? null : camera.project(fall);
    if (spot !== null && isOnCanvas(spot, camera.size) && !isBehind(fall)) pen.tag(spot, VIEW_NOTES.fall(plain(fall[1])), { colour: COLOURS.fall });
  }

  /** What is named at a pixel. */
  at({ x, y }: Spot): ThingKey | null {
    return this.places.find(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height)?.key ?? null;
  }
}
