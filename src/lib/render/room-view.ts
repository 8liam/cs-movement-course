import { DoubleSide, Group, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { BufferGeometry, Texture, WebGLRenderer } from 'three';
import { average, subtract } from '../geometry/vector';
import type { BuiltRoom, BuiltStage } from '../map/map.types';
import { buildLabels } from './label-atlas';
import type { PortalPictures } from './portal-pictures';
import { DRAW_ORDER, NO_MIST, SUN_DIRECTION } from './render.config';
import { buildGlassGeometry, buildRoomGeometry, buildWaterGeometry } from './room-mesh';
import type { ShadowTiming, Uniforms } from './stage.types';
import { STATIC_FRAGMENT, STATIC_VERTEX } from './static.glsl';
import { bakeSunShadow } from './sun-shadow';
import type { SunShadow } from './sun-shadow';
import { GATE_FRAGMENT, GATE_VERTEX, LABEL_FRAGMENT, LABEL_VERTEX, WATER_FRAGMENT, WATER_VERTEX } from './surfaces.glsl';

/** For what has no pit under it. */
export function noMist(): Uniforms {
  return { uMist: { value: new Vector2(NO_MIST.top, NO_MIST.bottom) }, uMistFall: { value: new Vector3() } };
}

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
  private readonly mist = { value: new Vector2() };
  private readonly mistFall = { value: new Vector3() };
  private readonly sunMatrix = { value: new Matrix4() };
  private readonly sunDepth: { value: Texture | null } = { value: null };
  private readonly sunTexel = { value: new Vector2() };
  private readonly atlas: { value: Texture | null } = { value: null };
  private readonly solid: ShaderMaterial;
  private readonly glass: ShaderMaterial;
  private readonly water: ShaderMaterial;
  private readonly label: ShaderMaterial;
  private readonly gate: ShaderMaterial;
  private geometries: BufferGeometry[] = [];
  private textures: Texture[] = [];
  private shadow: SunShadow | null = null;
  /** The room and mesh whose shadows are still to be baked. */
  private unshaded: { readonly room: BuiltRoom; readonly geometry: BufferGeometry } | null = null;

  constructor({ renderer, shared, portalMaterial }: RoomViewOptions) {
    this.renderer = renderer;
    this.portalMaterial = portalMaterial;
    const misty: Uniforms = { ...shared, uMist: this.mist, uMistFall: this.mistFall };
    const look = {
      vertexShader: STATIC_VERTEX,
      fragmentShader: STATIC_FRAGMENT,
      uniforms: {
        ...misty,
        uSunMatrix: this.sunMatrix,
        uSunDepth: this.sunDepth,
        uSunTexel: this.sunTexel,
        uSunDirection: { value: new Vector3(...SUN_DIRECTION).normalize() },
      },
    };
    this.solid = new ShaderMaterial(look);
    this.glass = new ShaderMaterial({ ...look, defines: { GLASS: '' }, transparent: true, depthWrite: false });
    this.water = new ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      uniforms: misty,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      // Where a side of the water lies against a wall, the wall is in front.
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.label = new ShaderMaterial({
      vertexShader: LABEL_VERTEX,
      fragmentShader: LABEL_FRAGMENT,
      uniforms: { ...shared, ...noMist(), uAtlas: this.atlas },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.gate = new ShaderMaterial({
      vertexShader: GATE_VERTEX,
      fragmentShader: GATE_FRAGMENT,
      uniforms: { ...shared, ...noMist() },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
  }

  /** Draws this room from now on, and frees what was drawn before. */
  set(room: BuiltRoom, pictures: PortalPictures, shadows: ShadowTiming): void {
    // Before anything is taken away: without a canvas for them the old room stays.
    const labels = buildLabels(room.labels);
    this.clear();
    const { top, bottom, fall = 0 } = room.definition.mist;
    this.mist.value.set(top, bottom);
    // Rooms run along -Z.
    this.mistFall.value.set(0, -fall, 0);

    const solids = buildRoomGeometry(room);
    this.add(solids, this.solid, DRAW_ORDER.solid);
    this.add(buildGlassGeometry(room), this.glass, DRAW_ORDER.glass);
    if (room.water.length > 0) this.add(buildWaterGeometry(room), this.water, DRAW_ORDER.water);
    for (const { geometry, texture } of labels) this.addLabels(geometry, texture);
    this.add(pictures.geometryOf(room), this.portalMaterial, DRAW_ORDER.solid);
    for (const stage of room.stages) if (stage.isWarp === true) this.add(gateGeometry(stage), this.gate, DRAW_ORDER.gate);

    this.unshaded = { room, geometry: solids };
    // Without old shadows there is nothing to keep.
    if (shadows === 'now' || this.shadow === null) this.bakeShadow();
  }

  /** Does nothing when the shadows are those of the room as it is. */
  bakeShadow(): void {
    if (this.unshaded === null) return;
    const { room, geometry } = this.unshaded;
    this.unshaded = null;
    this.shadow?.dispose();
    this.shadow = bakeSunShadow(this.renderer, geometry, room.bounds);
    this.sunMatrix.value = this.shadow.matrix;
    this.sunDepth.value = this.shadow.depth;
    this.sunTexel.value = this.shadow.texel;
  }

  dispose(): void {
    this.clear();
    this.shadow?.dispose();
    this.shadow = null;
    for (const material of [this.solid, this.glass, this.water, this.label, this.gate]) material.dispose();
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

  /** All pages share one material, which gets the right texture just before each is drawn. */
  private addLabels(geometry: BufferGeometry, texture: Texture): void {
    this.textures.push(texture);
    const mesh = this.add(geometry, this.label, DRAW_ORDER.label);
    if (mesh === null) return;
    mesh.onBeforeRender = () => {
      this.atlas.value = texture;
      this.label.uniformsNeedUpdate = true;
    };
  }

  private clear(): void {
    this.group.clear();
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries = [];
    for (const texture of this.textures) texture.dispose();
    this.textures = [];
    this.atlas.value = null;
    this.unshaded = null;
  }
}
