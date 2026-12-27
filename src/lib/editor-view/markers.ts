import { BoxGeometry, BufferGeometry, Color, CustomBlending, DoubleSide, Float32BufferAttribute, FrontSide, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MinEquation, PlaneGeometry } from 'three';
import type { MeshBasicMaterialParameters, Side } from 'three';
import type { Box } from '../geometry/geometry.types';
import { boundsOfAll, middleOf, thingBounds } from '../editor/bounds';
import type { MapEditor } from '../editor/map-editor';
import { thingsOf } from '../editor/things';
import type { Thing } from '../editor/editor.types';
import { KILL_ROOM } from '../map-file/map-file.config';
import type { MapFile } from '../map-file/map-file.types';
import { DRAW_ORDER } from '../render/render.config';
import { outlineOf } from './outline';
import { COLOURS, COVER, FALL_REACH, TINT } from './view.config';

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

  /** Shows those of this map. Without `isAll` the zones are left out that are not selected. */
  show({ map, hidden, selection }: MapEditor, isAll: boolean): void {
    this.clear();
    for (const [key, thing] of thingsOf(map)) {
      if (hidden.has(key) || (thing.kind !== 'zone' && thing.kind !== 'spawn')) continue;
      const isSelected = selection.has(key);
      if (thing.kind === 'zone' && !isAll && !isSelected) continue;
      const paint = markerColour(thing);
      this.addBox(thingBounds(thing), thing.kind === 'spawn' ? this.pane(paint) : this.dye(paint, isSelected ? TINT.selected : TINT.zone));
      this.addLines(thing, paint);
    }
    if (isAll) this.addFall(map);
    this.group.updateMatrixWorld(true);
  }

  dispose(): void {
    this.clear();
    this.cube.dispose();
    this.sheet.dispose();
    for (const material of [...this.materials.values(), ...this.inks.values()]) material.dispose();
    this.group.removeFromParent();
  }

  private addBox(box: Box, material: MeshBasicMaterial): void {
    const mesh = new Mesh(this.cube, material);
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
    const mesh = new Mesh(this.sheet, this.dye(COLOURS.fall, TINT.fall, DoubleSide));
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

  /**
   * Coloured glass that takes out of the picture what is brighter than it, and nothing else. So the lines and
   * shades behind it stay, and ten zones behind each other look like one. From inside there is nothing of it:
   * the sides that look away are not drawn.
   */
  private dye(paint: Paint, strength: number, side: Side = FrontSide): MeshBasicMaterial {
    return this.material(`dye ${paint.join(' ')} ${strength}`, () => {
      const [red, green, blue] = paint.map((value) => 255 - (255 - value) * strength);
      return { color: colourOf([red ?? 255, green ?? 255, blue ?? 255]), blending: CustomBlending, blendEquation: MinEquation, side };
    });
  }

  private pane(paint: Paint): MeshBasicMaterial {
    return this.material(`pane ${paint.join(' ')}`, () => ({ color: colourOf(paint), opacity: COVER.spawn }));
  }

  private material(name: string, make: () => MeshBasicMaterialParameters): MeshBasicMaterial {
    const known = this.materials.get(name);
    if (known !== undefined) return known;
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, ...make() });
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
