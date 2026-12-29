import {
  DepthTexture,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { BufferGeometry, WebGLRenderer } from 'three';
import { boxCorners } from '../geometry/convex';
import type { Box } from '../geometry/geometry.types';
import {
  SHADOW_MAX_SIZE,
  SHADOW_MIN_SIZE,
  SHADOW_UNITS_PER_TEXEL,
  SUN_DIRECTION,
} from './render.config';

export interface SunShadow {
  readonly depth: DepthTexture;
  /** World position to texture coordinates and depth, all 0 to 1. */
  readonly matrix: Matrix4;
  readonly texel: Vector2;
  /** Frees the memory on the graphics card. */
  readonly dispose: () => void;
}

const CLIP_TO_TEXTURE = new Matrix4().set(
  0.5, 0, 0, 0.5,
  0, 0.5, 0, 0.5,
  0, 0, 0.5, 0.5,
  0, 0, 0, 1,
);

function texels(units: number, most: number): number {
  const wanted = Math.ceil(units / SHADOW_UNITS_PER_TEXEL);
  return Math.max(SHADOW_MIN_SIZE, Math.min(most, wanted));
}

/** A camera on the sun that just fits a room, with the room's long side along its up. */
function sunCamera(bounds: Box): OrthographicCamera {
  const sun = new Vector3(...SUN_DIRECTION).normalize();
  const middle = new Vector3(...bounds.min).add(new Vector3(...bounds.max)).multiplyScalar(0.5);
  const camera = new OrthographicCamera();
  const isLongInZ = bounds.max[2] - bounds.min[2] > bounds.max[0] - bounds.min[0];
  camera.up.set(isLongInZ ? 0 : 1, 0, isLongInZ ? 1 : 0);
  camera.position.copy(middle).add(sun);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const corner of boxCorners(bounds)) {
    const seen = new Vector3(...corner).applyMatrix4(camera.matrixWorldInverse);
    low.min(seen);
    high.max(seen);
  }
  camera.left = low.x;
  camera.right = high.x;
  camera.bottom = low.y;
  camera.top = high.y;
  camera.near = -high.z;
  camera.far = -low.z;
  camera.updateProjectionMatrix();
  return camera;
}

/** What throws shadows inside of a box, to be rendered as often as it moves. */
export class SunCaster {
  readonly shadow: SunShadow;
  private readonly camera: OrthographicCamera;
  private readonly target: WebGLRenderTarget;
  private readonly material = new MeshBasicMaterial({ colorWrite: false });
  private readonly scene = new Scene();
  private readonly meshes: readonly Mesh[];

  constructor(bounds: Box, geometries: readonly BufferGeometry[], mostTexels: number = SHADOW_MAX_SIZE) {
    const camera = sunCamera(bounds);
    const width = texels(camera.right - camera.left, mostTexels);
    const height = texels(camera.top - camera.bottom, mostTexels);
    const depth = new DepthTexture(width, height, UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = LinearFilter;
    depth.magFilter = LinearFilter;
    this.camera = camera;
    this.target = new WebGLRenderTarget(width, height, { depthTexture: depth });
    this.meshes = geometries.map((geometry) => new Mesh(geometry, this.material));
    for (const mesh of this.meshes) this.scene.add(mesh);
    this.shadow = {
      depth,
      matrix: CLIP_TO_TEXTURE.clone()
        .multiply(camera.projectionMatrix)
        .multiply(camera.matrixWorldInverse),
      texel: new Vector2(1 / width, 1 / height),
      dispose: () => this.dispose(),
    };
  }

  move(index: number, x: number, y: number, z: number): void {
    this.meshes[index]?.position.set(x, y, z);
  }

  bake(renderer: WebGLRenderer): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
  }

  /** The geometries belong to whoever made them. The depth texture goes with the target. */
  dispose(): void {
    this.material.dispose();
    this.target.dispose();
  }
}

/** Renders the shadows of a room once. They hold until it is built again: what moves in it has shadows of its own. */
export function bakeSunShadow(renderer: WebGLRenderer, geometries: readonly BufferGeometry[], bounds: Box): SunShadow {
  const caster = new SunCaster(bounds, geometries);
  caster.bake(renderer);
  return caster.shadow;
}
