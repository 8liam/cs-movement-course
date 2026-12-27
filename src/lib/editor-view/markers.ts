import { BoxGeometry, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { Box } from '../geometry/geometry.types';
import { boundsOfAll, middleOf, thingBounds } from '../editor/bounds';
import type { MapEditor } from '../editor/map-editor';
import { thingsOf } from '../editor/things';
import type { Thing } from '../editor/editor.types';
import { KILL_ROOM } from '../map-file/map-file.config';
import type { MapFile } from '../map-file/map-file.types';
import { DRAW_ORDER } from '../render/render.config';
import { outlineOf } from './outline';
import { COLOURS, COVER, FALL_REACH } from './view.config';

type Paint = readonly [red: number, green: number, blue: number];

function colourOf([red, green, blue]: Paint): Color {
  return new Color().setRGB(red / 255, green / 255, blue / 255, 'srgb');
}

/** The height below which a player has fallen, also when the map leaves it to the game. */
export function fallHeight(map: MapFile): number {
  if (map.killY !== undefined) return map.killY;
  const box = boundsOfAll([...thingsOf(map).values()].filter(({ kind }) => kind === 'part'));
  return (box?.min[1] ?? map.spawn.at[1]) - KILL_ROOM;
}

export function markerColour(thing: Thing): Paint {
  if (thing.kind === 'zone') return COLOURS.zones[thing.item.type];
  if (thing.kind === 'spawn') return thing.stage === undefined ? COLOURS.spawn : COLOURS.zones.stage;
  return COLOURS.sign;
}

/** What the game does not show: zones, spawns and the height where a fall ends, as see-through boxes. */
export class Markers {
  readonly group = new Group();
  private readonly cube = new BoxGeometry(1, 1, 1);
  private readonly sheet = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly materials = new Map<string, MeshBasicMaterial>();
  private readonly inks = new Map<string, LineBasicMaterial>();
  private lines: BufferGeometry[] = [];

  /** Shows those of this map. */
  show({ map, hidden, selection }: MapEditor): void {
    this.clear();
    for (const [key, thing] of thingsOf(map)) {
      if (hidden.has(key) || (thing.kind !== 'zone' && thing.kind !== 'spawn')) continue;
      const cover = thing.kind === 'spawn' ? COVER.spawn : selection.has(key) ? COVER.zoneSelected : COVER.zone;
      const paint = markerColour(thing);
      this.addBox(thingBounds(thing), paint, cover);
      this.addLines(thing, paint);
    }
    this.addFall(map);
    this.group.updateMatrixWorld(true);
  }

  dispose(): void {
    this.clear();
    this.cube.dispose();
    this.sheet.dispose();
    for (const material of [...this.materials.values(), ...this.inks.values()]) material.dispose();
    this.group.removeFromParent();
  }

  private addBox(box: Box, paint: Paint, cover: number): void {
    const mesh = new Mesh(this.cube, this.material(paint, cover));
    mesh.position.set(...middleOf(box));
    // A little inside of what it lies on, or the two flicker.
    mesh.scale.set(box.max[0] - box.min[0] - 0.5, box.max[1] - box.min[1] - 0.5, box.max[2] - box.min[2] - 0.5);
    mesh.renderOrder = DRAW_ORDER.gate;
    this.group.add(mesh);
  }

  private addLines(thing: Thing, paint: Paint): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(outlineOf(thing).flat(2), 3));
    this.lines.push(geometry);
    const mesh = new LineSegments(geometry, this.ink(paint));
    mesh.renderOrder = DRAW_ORDER.gate;
    this.group.add(mesh);
  }

  private addFall(map: MapFile): void {
    const box = boundsOfAll(thingsOf(map).values());
    if (box === null) return;
    const mesh = new Mesh(this.sheet, this.material(COLOURS.fall, COVER.fall));
    const [x, , z] = middleOf(box);
    mesh.position.set(x, fallHeight(map), z);
    mesh.scale.set(box.max[0] - box.min[0] + FALL_REACH * 2, 1, box.max[2] - box.min[2] + FALL_REACH * 2);
    mesh.renderOrder = DRAW_ORDER.gate;
    this.group.add(mesh);
  }

  private clear(): void {
    this.group.clear();
    for (const geometry of this.lines) geometry.dispose();
    this.lines = [];
  }

  private material(paint: Paint, cover: number): MeshBasicMaterial {
    const name = `${paint.join(' ')} ${cover}`;
    const known = this.materials.get(name);
    if (known !== undefined) return known;
    const material = new MeshBasicMaterial({ color: colourOf(paint), opacity: cover, transparent: true, depthWrite: false, side: DoubleSide });
    this.materials.set(name, material);
    return material;
  }

  private ink(paint: Paint): LineBasicMaterial {
    const name = paint.join(' ');
    const known = this.inks.get(name);
    if (known !== undefined) return known;
    const material = new LineBasicMaterial({ color: colourOf(paint) });
    this.inks.set(name, material);
    return material;
  }
}
