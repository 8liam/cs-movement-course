import {
  Color,
  DoubleSide,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { IUniform, Object3D, Texture } from 'three';
import type { BuiltRoom, SandboxMap } from '../map/map.types';
import type { GhostSpot } from '../replay/ghost';
import { DEFAULT_TICK_RATE } from '../room/room.config';
import type { RoomId } from '../room/room.types';
import { GhostMarker } from './ghost-marker';
import { LiveRoom } from './live-room';
import { PortalPictures } from './portal-pictures';
import {
  CAMERA_FAR,
  CAMERA_FAR_CLEAR,
  CAMERA_NEAR,
  DRAW_ORDER,
  FLAT_DEPTH,
  FOG_DENSITY,
  FOV_ASPECT,
  GREY,
  MAX_PIXELS,
  MAX_PIXEL_RATIO,
  UNDERWATER_FOG_DENSITY,
  WATER,
} from './render.config';
import { noMist } from './room-look';
import { RoomView } from './room-view';
import type { ShadowTiming, StageMemory, Uniforms, View } from './stage.types';
import { PORTAL_FRAGMENT, PORTAL_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from './surfaces.glsl';

const RADIANS = Math.PI / 180;
/** Seconds after which the water starts over, to keep the shader's sines precise. */
const TIME_WRAP = 3600;

function sameIds(a: readonly RoomId[], b: readonly RoomId[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Everything on screen that is not HTML. Knows the rooms, not the game. Empty until `setMap`.
 *
 * To follow someone who drags a block, call `setRoom(room, 'later')` for each step and
 * `bakeShadows()` when they let go.
 */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(undefined, 1, CAMERA_NEAR, CAMERA_FAR);
  private readonly flatCamera = new OrthographicCamera(-1, 1, 1, -1, -FLAT_DEPTH, FLAT_DEPTH);
  private readonly submerged: IUniform<number> = { value: 0 };
  private readonly fogDensity: IUniform<number> = { value: FOG_DENSITY };
  private readonly fog: IUniform<Vector3> = { value: new Vector3() };
  private readonly time: IUniform<number> = { value: 0 };
  private readonly shared: Uniforms = {
    uSubmerged: this.submerged,
    uFogDensity: this.fogDensity,
    uFog: this.fog,
    uTime: this.time,
  };
  private readonly pictures: IUniform<Texture | null> = { value: null };
  private readonly portalMaterial = new ShaderMaterial({
    vertexShader: PORTAL_VERTEX,
    fragmentShader: PORTAL_FRAGMENT,
    uniforms: { ...this.shared, ...noMist(), uPictures: this.pictures },
  });
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  /** Rooms all stand at the origin, and only one is seen at a time. */
  private readonly views = new Map<RoomId, RoomView>();
  private portals = new PortalPictures([]);
  private live: LiveRoom | null = null;
  private readonly ghost = new GhostMarker(this.shared);
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene.matrixWorldAutoUpdate = false;
    // Behind the flat views. The sky covers it in the others.
    this.renderer.setClearColor(new Color(GREY.horizon, GREY.horizon, GREY.horizon).convertSRGBToLinear());
    this.camera.rotation.order = 'YXZ';
    this.flatCamera.rotation.order = 'YXZ';
    this.sky = this.buildSky();
    this.scene.add(this.sky, this.ghost.mesh);
    // After the listener of the renderer, which has to put itself together first.
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  /** Shows these rooms and no others. Portals are blank after it when the list of rooms changed: paint them again. */
  setMap({ rooms }: SandboxMap, shadows: ShadowTiming = 'now'): void {
    const ids = rooms.map(({ definition }) => definition.id);
    if (!sameIds(ids, this.portals.ids)) {
      this.portals.dispose();
      this.portals = new PortalPictures(ids);
      this.pictures.value = this.portals.texture;
    }
    for (const [id, view] of this.views) {
      if (ids.includes(id)) continue;
      view.dispose();
      this.views.delete(id);
    }
    for (const room of rooms) this.setRoom(room, shadows);
  }

  /** Shows a room that was built again and leaves the others alone. */
  setRoom(room: BuiltRoom, shadows: ShadowTiming = 'now'): void {
    this.viewOf(room.definition.id).set(room, this.portals, shadows);
  }

  /** Catches up on all shadows that were put off. */
  bakeShadows(): void {
    for (const view of this.views.values()) view.bakeShadow();
  }

  /** Puts pictures of the rooms into the portals that lead to them. */
  paintPortals(pictureOf: (id: RoomId) => HTMLCanvasElement): void {
    this.portals.paint(pictureOf);
  }

  /** Draws another player here from now on, or none. */
  showGhost(spot: Readonly<GhostSpot> | null): void {
    this.ghost.show(spot);
  }

  /** A map that is being edited, for `room: null`. */
  get liveRoom(): LiveRoom {
    if (this.live === null) {
      this.live = new LiveRoom(this.renderer, this.shared);
      this.scene.add(this.live.group);
    }
    return this.live;
  }

  /** Draws something more from now on, whatever room is shown. Whoever adds it moves it and frees it. */
  add(object: Object3D): void {
    this.scene.add(object);
  }

  /** The renderer uploads everything again when it is drawn, except the shadows, which were drawn once. */
  private readonly onRestored = (): void => {
    for (const view of this.views.values()) view.bakeAgain();
    this.live?.bakeAgain();
  };

  /** Frees everything on the graphics card. The stage can not be used after it. */
  dispose(): void {
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    for (const view of this.views.values()) view.dispose();
    this.views.clear();
    this.live?.dispose();
    this.portals.dispose();
    this.portalMaterial.dispose();
    this.ghost.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.renderer.dispose();
  }

  /** Draw calls of the last frame. */
  get drawCalls(): number {
    return this.renderer.info.render.calls;
  }

  get memory(): StageMemory {
    const { memory: { geometries, textures }, programs } = this.renderer.info;
    return { geometries, textures, programs: programs?.length ?? 0 };
  }

  resize(width: number, height: number, devicePixelRatio: number): void {
    const budget = Math.sqrt(MAX_PIXELS / Math.max(1, width * height));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, budget));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  render(view: View, seconds: number): void {
    const camera = this.aim(view);
    for (const [id, { group }] of this.views) group.visible = id === view.room;
    if (this.live !== null) this.live.group.visible = view.room === null;
    const shown = view.room === null ? this.live : this.views.get(view.room);
    shown?.placeMovers(view.ticks ?? 0, view.tickRate ?? DEFAULT_TICK_RATE);
    this.sky.visible = camera === this.camera;
    this.submerged.value = view.submerged ? 1 : 0;
    this.fogDensity.value = view.isClear === true ? 0 : view.submerged ? UNDERWATER_FOG_DENSITY : FOG_DENSITY;
    if (view.submerged) this.fog.value.set(...WATER.fog);
    else this.fog.value.setScalar(GREY.horizon);
    this.time.value = seconds % TIME_WRAP;
    this.renderer.render(this.scene, camera);
  }

  /** The camera of this view, in its place. */
  private aim(view: View): PerspectiveCamera | OrthographicCamera {
    const { camera, flatCamera } = this;
    const { flatHeight = null } = view;
    if (flatHeight !== null) {
      flatCamera.top = flatHeight / 2;
      flatCamera.bottom = -flatHeight / 2;
      flatCamera.right = (flatHeight / 2) * camera.aspect;
      flatCamera.left = -flatCamera.right;
      flatCamera.updateProjectionMatrix();
      return this.place(flatCamera, view);
    }
    const fov = (2 * Math.atan(Math.tan((view.fov * RADIANS) / 2) / FOV_ASPECT)) / RADIANS;
    const far = view.isClear === true ? CAMERA_FAR_CLEAR : CAMERA_FAR;
    if (camera.fov !== fov || camera.far !== far) {
      camera.fov = fov;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    return this.place(camera, view);
  }

  private place<Camera extends PerspectiveCamera | OrthographicCamera>(camera: Camera, { x, y, z, yaw, pitch }: View): Camera {
    camera.position.set(x, y, z);
    camera.rotation.set(pitch * RADIANS, yaw * RADIANS, 0);
    camera.updateMatrixWorld();
    return camera;
  }

  private viewOf(id: RoomId): RoomView {
    const known = this.views.get(id);
    if (known !== undefined) return known;
    const view = new RoomView({
      renderer: this.renderer,
      shared: this.shared,
      portalMaterial: this.portalMaterial,
    });
    this.views.set(id, view);
    this.scene.add(view.group);
    return view;
  }

  private buildSky(): Mesh<SphereGeometry, ShaderMaterial> {
    const material = new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: { ...this.shared, ...noMist() },
      side: DoubleSide,
      depthWrite: false,
    });
    const mesh = new Mesh(new SphereGeometry(1, 24, 16), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = DRAW_ORDER.sky;
    return mesh;
  }
}
