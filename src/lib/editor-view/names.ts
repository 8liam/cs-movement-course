import type { MapEditor } from '../editor/map-editor';
import type { Thing, ThingKey } from '../editor/editor.types';
import { keyOf, nameOf, thingsOf } from '../editor/things';
import { fallSpot, isOnCanvas, nameSpot } from './base-layers';
import type { Spot } from './camera';
import { markerColour } from './markers';
import { plain } from './numbers';
import type { Pen, TagBox } from './pen';
import { COLOURS, NAME_ABOVE, NAME_REACH, VIEW_NOTES, ZONE_NAMES } from './view.config';

/** The first stage is where a map starts, so the first one in the file is the second. */
const FIRST_STAGE = 2;

function markerName(thing: Thing, stages: readonly string[]): string {
  if (thing.kind !== 'zone') return nameOf(thing);
  const { id, type, name } = thing.item;
  return type === 'stage' ? VIEW_NOTES.stage(stages.indexOf(id) + FIRST_STAGE, name) : (name ?? ZONE_NAMES[type]);
}

/** Writes the names of zones, spawns and the fall height over the picture, and knows where they are. */
export class Names {
  private places: { readonly key: ThingKey; readonly box: TagBox }[] = [];

  draw(pen: Pen, { map, hidden, selection }: MapEditor): void {
    this.places = [];
    const { camera } = pen;
    const stages = map.zones.flatMap(({ type, id }) => (type === 'stage' ? [id] : []));
    const found = [...thingsOf(map).values()].flatMap((thing) => {
      if ((thing.kind !== 'zone' && thing.kind !== 'spawn') || hidden.has(keyOf(thing))) return [];
      const spot = camera.project(nameSpot(thing));
      if (spot === null || !isOnCanvas(spot, camera.size)) return [];
      const isSelected = selection.has(keyOf(thing));
      return camera.isFlat || spot.depth < NAME_REACH || isSelected ? [{ thing, spot, isSelected }] : [];
    });
    // The closest first: one that would lie on it is left out.
    for (const { thing, spot, isSelected } of found.toSorted((a, b) => a.spot.depth - b.spot.depth)) {
      const style = { colour: isSelected ? COLOURS.selected : markerColour(thing), isSolid: true };
      const box = pen.tag({ x: spot.x, y: spot.y - NAME_ABOVE }, markerName(thing, stages), style);
      if (box !== null) this.places.push({ key: keyOf(thing), box });
    }
    const fall = fallSpot(map);
    const spot = camera.mode === 'top' ? null : camera.project(fall);
    if (spot !== null && isOnCanvas(spot, camera.size)) pen.tag(spot, VIEW_NOTES.fall(plain(fall[1])), { colour: COLOURS.fall });
  }

  /** What is named at a pixel. */
  at({ x, y }: Spot): ThingKey | null {
    return this.places.find(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height)?.key ?? null;
  }
}
