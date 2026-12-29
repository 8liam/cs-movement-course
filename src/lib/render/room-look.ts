import { DoubleSide, Matrix4, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { Texture } from 'three';
import { NO_MIST, SUN_DIRECTION } from './render.config';
import type { Uniforms } from './stage.types';
import { STATIC_FRAGMENT, STATIC_VERTEX } from './static.glsl';
import type { SunShadow } from './sun-shadow';
import { BOOSTER_FRAGMENT, BOOSTER_VERTEX, GATE_FRAGMENT, GATE_VERTEX, LABEL_FRAGMENT, LABEL_VERTEX, WATER_FRAGMENT, WATER_VERTEX } from './surfaces.glsl';

/** For what has no pit under it. */
export function noMist(): Uniforms {
  return { uMist: { value: new Vector2(NO_MIST.top, NO_MIST.bottom) }, uMistFall: { value: new Vector3() } };
}

/**
 * The materials of one room. They stay when the room is built again, so no shader has to be compiled for
 * that.
 */
export class RoomLook {
  readonly solid: ShaderMaterial;
  readonly glass: ShaderMaterial;
  readonly water: ShaderMaterial;
  readonly label: ShaderMaterial;
  readonly gate: ShaderMaterial;
  /** For platforms, which are drawn somewhere else in every frame. */
  readonly moving: ShaderMaterial;
  readonly movingGlass: ShaderMaterial;
  readonly booster: ShaderMaterial;
  private readonly mist = { value: new Vector2() };
  private readonly mistFall = { value: new Vector3() };
  private readonly sunMatrix = { value: new Matrix4() };
  private readonly sunDepth: { value: Texture | null } = { value: null };
  private readonly sunTexel = { value: new Vector2() };
  private readonly moverMatrix = { value: new Matrix4() };
  private readonly moverDepth: { value: Texture | null } = { value: null };
  private readonly moverTexel = { value: new Vector2() };
  private readonly atlas: { value: Texture | null } = { value: null };

  /** `shared` is the same for everything on the stage: fog, water and time. */
  constructor(shared: Uniforms) {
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
        uMoverMatrix: this.moverMatrix,
        uMoverDepth: this.moverDepth,
        uMoverTexel: this.moverTexel,
      },
    };
    this.solid = new ShaderMaterial(look);
    this.glass = new ShaderMaterial({ ...look, defines: { GLASS: '' }, transparent: true, depthWrite: false });
    this.moving = new ShaderMaterial({ ...look, defines: { MOVING: '' } });
    this.movingGlass = new ShaderMaterial({ ...look, defines: { MOVING: '', GLASS: '' }, transparent: true, depthWrite: false });
    this.booster = new ShaderMaterial({
      vertexShader: BOOSTER_VERTEX,
      fragmentShader: BOOSTER_FRAGMENT,
      uniforms: misty,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      // Behind the top of a platform that it lies on, or both would flicker.
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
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

  /** The shadows of the platforms, or null for a room where nothing moves. That one has nothing to do for them. */
  setMovingShadow(shadow: SunShadow | null): void {
    if (shadow !== null) {
      this.moverMatrix.value = shadow.matrix;
      this.moverTexel.value = shadow.texel;
    }
    this.moverDepth.value = shadow?.depth ?? null;
    for (const material of [this.solid, this.moving]) {
      if ('MOVERS' in material.defines === (shadow !== null)) continue;
      if (shadow === null) delete material.defines.MOVERS;
      else material.defines.MOVERS = '';
      material.needsUpdate = true;
    }
  }

  setMist({ top, bottom, fall = 0 }: { readonly top: number; readonly bottom: number; readonly fall?: number }): void {
    this.mist.value.set(top, bottom);
    // Rooms run along -Z.
    this.mistFall.value.set(0, -fall, 0);
  }

  setShadow({ matrix, depth, texel }: SunShadow): void {
    this.sunMatrix.value = matrix;
    this.sunDepth.value = depth;
    this.sunTexel.value = texel;
  }

  /** All pages of text share one material. Call this just before a mesh with this page is drawn. */
  useLabels(page: Texture | null): void {
    this.atlas.value = page;
    this.label.uniformsNeedUpdate = true;
  }

  dispose(): void {
    for (const material of [this.solid, this.glass, this.water, this.label, this.gate, this.moving, this.movingGlass, this.booster]) material.dispose();
  }
}
