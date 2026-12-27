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

function texels(units: number): number {
  const wanted = Math.ceil(units / SHADOW_UNITS_PER_TEXEL);
  return Math.max(SHADOW_MIN_SIZE, Math.min(SHADOW_MAX_SIZE, wanted));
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

/** Renders the shadows of a room once. Nothing in it moves, so they hold until it is built again. */
export function bakeSunShadow(renderer: WebGLRenderer, geometries: readonly BufferGeometry[], bounds: Box): SunShadow {
  const camera = sunCamera(bounds);
  const width = texels(camera.right - camera.left);
  const height = texels(camera.top - camera.bottom);
  const depth = new DepthTexture(width, height, UnsignedIntType);
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = LinearFilter;
  depth.magFilter = LinearFilter;
  const target = new WebGLRenderTarget(width, height, { depthTexture: depth });
  const material = new MeshBasicMaterial({ colorWrite: false });
  const casters = new Scene();
  for (const geometry of geometries) casters.add(new Mesh(geometry, material));
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(casters, camera);
  renderer.setRenderTarget(null);
  material.dispose();
  return {
    depth,
    matrix: CLIP_TO_TEXTURE.clone()
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse),
    texel: new Vector2(1 / width, 1 / height),
    // Takes the depth texture with it.
    dispose: () => target.dispose(),
  };
}
