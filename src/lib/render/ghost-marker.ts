import { HULL_HALF_WIDTH } from '@unsurf/cs-movement';
import { BoxGeometry, Mesh, ShaderMaterial } from 'three';
import type { GhostSpot } from '../replay/ghost';
import { DRAW_ORDER } from './render.config';
import { noMist } from './room-look';
import type { Uniforms } from './stage.types';
import { GATE_VERTEX, GHOST_FRAGMENT } from './surfaces.glsl';

/** A see-through box of the player's size. From inside nothing of it is seen, and it throws no shadow. */
export class GhostMarker {
  readonly mesh: Mesh<BoxGeometry, ShaderMaterial>;

  constructor(shared: Uniforms) {
    const geometry = new BoxGeometry(HULL_HALF_WIDTH * 2, 1, HULL_HALF_WIDTH * 2);
    // Its origin is between the feet, like that of a player.
    geometry.translate(0, 0.5, 0);
    const material = new ShaderMaterial({
      vertexShader: GATE_VERTEX,
      fragmentShader: GHOST_FRAGMENT,
      uniforms: { ...shared, ...noMist() },
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = DRAW_ORDER.gate;
    this.mesh.visible = false;
  }

  /** Null hides it. */
  show(spot: Readonly<GhostSpot> | null): void {
    this.mesh.visible = spot !== null;
    if (spot === null) return;
    this.mesh.position.set(spot.x, spot.y, spot.z);
    this.mesh.scale.set(1, spot.height, 1);
    this.mesh.updateMatrixWorld();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
