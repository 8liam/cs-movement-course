import { Group, Mesh, PlaneGeometry } from 'three';
import type { BufferGeometry, ShaderMaterial, Texture, WebGLRenderer } from 'three';
import { average, subtract } from '../geometry/vector';
import type { BuiltRoom, BuiltStage } from '../map/map.types';
import { buildLabels } from './label-atlas';
import { boosterData } from './mover-mesh';
import { MoverView } from './mover-view';
import type { PortalPictures } from './portal-pictures';
import { DRAW_ORDER } from './render.config';
import { RoomLook } from './room-look';
import { buildGlassGeometry, buildRoomGeometry, buildWaterGeometry } from './room-mesh';
import type { ShadowTiming, Uniforms } from './stage.types';
import { bakeSunShadow } from './sun-shadow';
import type { SunShadow } from './sun-shadow';

export interface RoomViewOptions {
  readonly renderer: WebGLRenderer;
  /** The same for everything on the stage: fog, water and time. */
  readonly shared: Uniforms;
  readonly portalMaterial: ShaderMaterial;
}

/** One pane, across the thin way of the zone. */
function gateGeometry({ zone }: BuiltStage): PlaneGeometry {
  const [width, height, depth] = subtract(zone.max, zone.min);
  const geometry = new PlaneGeometry(Math.max(width, depth), height);
  if (width < depth) geometry.rotateY(Math.PI / 2);
  geometry.translate(...average([zone.min, zone.max]));
  return geometry;
}

/**
 * All that is drawn of one room. It keeps its materials when the room is built
 * again, so no shader has to be compiled for that. Meshes and textures are new.
 */
export class RoomView {
  readonly group = new Group();
  private readonly renderer: WebGLRenderer;
  private readonly portalMaterial: ShaderMaterial;
  private readonly look: RoomLook;
  private readonly movers: MoverView;
  private geometries: BufferGeometry[] = [];
  private textures: Texture[] = [];
  private shadow: SunShadow | null = null;
  /** What throws the shadows. */
  private caster: { readonly room: BuiltRoom; readonly geometry: BufferGeometry } | null = null;
  private isShadowOld = false;

  constructor({ renderer, shared, portalMaterial }: RoomViewOptions) {
    this.renderer = renderer;
    this.portalMaterial = portalMaterial;
    this.look = new RoomLook(shared);
    this.movers = new MoverView(renderer, this.look);
  }

  /** Draws this room from now on, and frees what was drawn before. */
  set(room: BuiltRoom, pictures: PortalPictures, shadows: ShadowTiming): void {
    const { look } = this;
    // Before anything is taken away: without a canvas for them the old room stays.
    const labels = buildLabels(room.labels);
    this.clear();
    look.setMist(room.definition.mist);

    const solids = buildRoomGeometry(room);
    this.add(solids, look.solid, DRAW_ORDER.solid);
    this.add(buildGlassGeometry(room), look.glass, DRAW_ORDER.glass);
    if (room.water.length > 0) this.add(buildWaterGeometry(room), look.water, DRAW_ORDER.water);
    for (const { geometry, texture } of labels) {
      this.textures.push(texture);
      const mesh = this.add(geometry, look.label, DRAW_ORDER.label);
      if (mesh !== null) mesh.onBeforeRender = () => look.useLabels(texture);
    }
    this.add(pictures.geometryOf(room), this.portalMaterial, DRAW_ORDER.solid);
    for (const stage of room.stages) if (stage.isWarp === true) this.add(gateGeometry(stage), look.gate, DRAW_ORDER.gate);

    this.movers.set(room.platforms, room.boosters.length === 0 ? [] : [boosterData(room.boosters, room.world)]);
    this.group.add(this.movers.group);

    this.caster = { room, geometry: solids };
    this.isShadowOld = true;
    // Without old shadows there is nothing to keep.
    if (shadows === 'now' || this.shadow === null) this.bakeShadow();
  }

  /** The graphics card forgot the shadows. */
  bakeAgain(): void {
    this.isShadowOld = true;
    this.bakeShadow();
    this.movers.bakeAgain();
  }

  /** Call it before the picture, with the ticks since the player spawned. */
  placeMovers(ticks: number, tickRate: number): void {
    this.movers.place(ticks, tickRate);
  }

  /** Does nothing when the shadows are those of the room as it is. */
  bakeShadow(): void {
    if (this.caster === null || !this.isShadowOld) return;
    const { room, geometry } = this.caster;
    this.isShadowOld = false;
    this.shadow?.dispose();
    this.shadow = bakeSunShadow(this.renderer, [geometry], room.bounds);
    this.look.setShadow(this.shadow);
    this.movers.bakeShadow();
  }

  dispose(): void {
    this.clear();
    this.movers.dispose();
    this.shadow?.dispose();
    this.shadow = null;
    this.look.dispose();
    this.group.removeFromParent();
  }

  private add(geometry: BufferGeometry | null, material: ShaderMaterial, order: number): Mesh | null {
    if (geometry === null) return null;
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    this.geometries.push(geometry);
    this.group.add(mesh);
    return mesh;
  }

  private clear(): void {
    this.group.clear();
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries = [];
    for (const texture of this.textures) texture.dispose();
    this.textures = [];
    this.look.useLabels(null);
    this.caster = null;
  }
}
