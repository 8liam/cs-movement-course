import type { Box, Point } from '../geometry/geometry.types';
import { add, scale } from '../geometry/vector';
import { boundsOfAll, middleOf } from '../editor/bounds';
import type { Thing, ThingKey } from '../editor/editor.types';
import { snap } from '../editor/exact';
import type { MapEditor } from '../editor/map-editor';
import { platformClock } from '../editor/platform-clock';
import type { Landing } from '../editor/new-items';
import { hitsAlong, pointOn } from '../editor/pick';
import type { Hit, Ray } from '../editor/pick';
import { nameOf, thingsOf } from '../editor/things';
import { Stage } from '../render/stage';
import type { View } from '../render/stage.types';
import { mapTickRate } from '../map-file/lay-map';
import { perSecond } from '../room/tick-rate';
import { el } from '../../utils/dom';
import { clamp } from '../../utils/clamp';
import { EditorCamera } from './camera';
import type { CameraMode, Spot } from './camera';
import { OVERVIEW_PITCH, REACH } from './camera.config';
import { drawGhosts } from './ghost';
import { LiveMap } from './live-map';
import { Markers } from './markers';
import { Names } from './names';
import { outlineOf } from './outline';
import { Pen } from './pen';
import { EYE_HEIGHT } from './playtest.config';
import type { PlayFrom } from './playtest';
import { inSight } from './sight';
import { ToolBox } from './tool-box';
import type { ToolSet } from './tool-box';
import type { Dragging, Pointer, ToolContext } from './tool.types';
import { COLOURS, FLAT_START, LONGEST_FRAME, MOUSE_BUTTONS, NOTE_ABOVE, OUTLINE, VIEW_NOTES } from './view.config';
import { ViewControls } from './view-controls';

/** What the page around the picture shows of it. */
export interface ViewStatus {
  readonly hint: string;
  /** What the pointer is on, in the map. */
  readonly at: Point | null;
  readonly hovered: string | null;
  readonly mode: CameraMode;
  readonly areZonesOn: boolean;
}

export interface ViewportEvents {
  /** After every new picture. */
  readonly onFrame: (status: ViewStatus) => void;
  readonly onSay: (message: string) => void;
}

/** The map as a picture to work in: draws it, and gives the mouse to the camera and the tools. */
export class Viewport {
  readonly root: HTMLElement;
  readonly camera = new EditorCamera();
  readonly tools: ToolBox;
  readonly context: ToolContext;
  /** Milliseconds of script in the last frame. */
  workMs = 0;
  private readonly editor: MapEditor;
  private readonly events: ViewportEvents;
  private readonly stage: Stage;
  private readonly live: LiveMap;
  private readonly markers = new Markers();
  private readonly names = new Names();
  private readonly pen: Pen;
  private readonly controls: ViewControls;
  private readonly sizes: ResizeObserver;
  private readonly listeners = new AbortController();
  private readonly view: View = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0, submerged: false, room: null };
  private readonly canvas = el('canvas', 'editor-picture');
  private readonly sheet = el('canvas', 'editor-sheet');
  private dragging: Dragging | null = null;
  private pointer: Pointer | null = null;
  private highlighted: ThingKey | null = null;
  private ghosts: readonly Thing[] = [];
  private isMapOld = true;
  private isLent = false;
  private areZonesOn = true;
  private request = 0;
  private lastFrame = 0;

  constructor(editor: MapEditor, tools: ToolSet, events: ViewportEvents) {
    this.editor = editor;
    this.events = events;
    this.root = el('div', 'editor-view', this.canvas, this.sheet);
    this.stage = new Stage(this.canvas);
    this.stage.add(this.markers.group);
    this.live = new LiveMap(this.stage.liveRoom);
    this.pen = new Pen(this.sheet, this.camera);
    this.controls = new ViewControls(this.camera, this.root, (spot) => this.solidAt(spot)?.distance ?? null);
    this.context = {
      editor,
      camera: this.camera,
      hitsAt: (spot) => hitsAlong(editor.map, this.rayFrom(spot), (key) => editor.hidden.has(key) || editor.locked.has(key))
        .filter(({ key, thing }) => thing.kind !== 'zone' || this.showsZones || editor.selection.has(key)),
      nameAt: (spot) => this.names.at(spot),
      landingAt: (spot) => this.landingAt(spot),
      gridFor: ({ isFree }) => (isFree ? null : editor.grid),
      highlight: (key) => {
        if (key === this.highlighted) return;
        this.highlighted = key;
        this.redraw();
      },
      redraw: () => this.redraw(),
      say: events.onSay,
      useTool: (id) => {
        this.tools.use(id);
        this.isMapOld = true;
      },
    };
    this.tools = new ToolBox(this.context, tools);
    const { spawn: { at, yaw } } = editor.map;
    this.camera.startAt(at, yaw, (eyes, wanted) => inSight(editor.map, eyes, wanted, () => false));
    this.sizes = new ResizeObserver(() => this.fit());
    this.sizes.observe(this.root);
    editor.subscribe(() => {
      this.isMapOld = true;
      this.redraw();
    });
    this.listen();
  }

  dispose(): void {
    this.listeners.abort();
    this.sizes.disconnect();
    cancelAnimationFrame(this.request);
    this.isLent = true;
    this.markers.dispose();
    this.stage.dispose();
    this.root.remove();
  }

  // -- For the page around it -------------------------------------------------

  setMode(mode: CameraMode): void {
    this.camera.setMode(mode, this.inFront());
    this.redraw();
  }

  /** Are zones and names in the picture? What is selected always is. */
  get showsZones(): boolean {
    return this.areZonesOn || this.tools.current.needsZones === true;
  }

  switchZones(): void {
    this.areZonesOn = !this.areZonesOn;
    this.isMapOld = true;
    this.redraw();
  }

  /** Where someone starts to play who wants to play from here. From above that is under the middle of the picture. */
  playSpot(): PlayFrom {
    const { mode, state: { at, yaw, pitch, flatAt } } = this.camera;
    if (mode === 'free') return { at, yaw, pitch };
    const top = boundsOfAll(thingsOf(this.editor.map).values())?.max[1] ?? flatAt[1];
    return { at: mode === 'top' ? [flatAt[0], top + EYE_HEIGHT, flatAt[2]] : flatAt, yaw, pitch: 0 };
  }

  /** Looks at what is selected, or at everything. */
  focus(): void {
    const { map, selection, hidden } = this.editor;
    const isAll = selection.size === 0;
    const box = boundsOfAll(isAll ? thingsOf(map).values() : this.editor.selected());
    if (box !== null) {
      if (isAll) this.camera.lookDown(OVERVIEW_PITCH);
      this.camera.focus(box, (middle, wanted) =>
        isAll ? wanted : inSight(map, middle, wanted, (key) => selection.has(key) || hidden.has(key)));
    }
    this.redraw();
  }

  /** Looks at a place in the map from above, whatever is selected. */
  lookAt(box: Box, pitch: number): void {
    const { map, hidden } = this.editor;
    this.camera.lookDown(pitch);
    this.camera.focus(box, (middle, wanted) => inSight(map, middle, wanted, (key) => hidden.has(key)));
    this.redraw();
  }

  /** Moves the camera so that what is selected is in the picture, without turning it. */
  reveal(): void {
    const { map, selection, hidden } = this.editor;
    const box = boundsOfAll(this.editor.selected());
    if (box === null) return;
    this.camera.reveal(box, (middle, wanted) => inSight(map, middle, wanted, (key) => selection.has(key) || hidden.has(key)));
    this.redraw();
  }

  /** Where a new thing goes: under the pointer, or in front of the camera when it is not over the picture. */
  landing(): Landing {
    return this.landingAt(this.pointer ?? this.middle);
  }

  get isFromAbove(): boolean {
    return this.camera.mode === 'top';
  }

  landingInFront(): Landing {
    return this.landingAt(this.middle);
  }

  /** For a place on the page, like where something was dropped. Null outside of the picture. */
  spotAt(clientX: number, clientY: number): Spot | null {
    const { left, top, width, height } = this.root.getBoundingClientRect();
    const spot = { x: clientX - left, y: clientY - top };
    return spot.x < 0 || spot.y < 0 || spot.x > width || spot.y > height ? null : spot;
  }

  /** Shows something that is on its way into the map, or nothing. */
  showGhosts(things: readonly Thing[]): void {
    if (this.ghosts.length === 0 && things.length === 0) return;
    this.ghosts = things;
    this.redraw();
  }

  /** A key that no command has. True when it did something here. */
  key(event: KeyboardEvent): boolean {
    if (event.code === 'Escape' && this.dragging !== null) {
      this.stopDragging('cancel');
      return true;
    }
    if (this.controls.press(event.code)) {
      this.redraw();
      return true;
    }
    return this.tools.current.key?.(event) ?? false;
  }

  /** Is the hand busy, so that a key would mean something else now? */
  get isBusy(): boolean {
    return this.dragging !== null || this.controls.active !== null;
  }

  /** Gives the picture to the game, until `takeBack`. */
  lend(): { readonly stage: Stage; readonly canvas: HTMLCanvasElement } {
    this.stopDragging('cancel');
    this.controls.letGo();
    this.isLent = true;
    this.markers.group.visible = false;
    this.sheet.hidden = true;
    cancelAnimationFrame(this.request);
    this.request = 0;
    return { stage: this.stage, canvas: this.canvas };
  }

  takeBack(): void {
    this.isLent = false;
    this.markers.group.visible = true;
    this.sheet.hidden = false;
    this.fit();
  }

  redraw(): void {
    if (this.request === 0 && !this.isLent) this.request = requestAnimationFrame((now) => this.frame(now));
  }

  // -- The mouse ------------------------------------------------------------

  private listen(): void {
    const { signal } = this.listeners;
    const { root } = this;
    root.addEventListener('pointerdown', (event) => this.onDown(event), { signal });
    root.addEventListener('pointermove', (event) => this.onMove(event), { signal });
    root.addEventListener('pointerup', (event) => this.onUp(event), { signal });
    root.addEventListener('pointercancel', () => this.drop(), { signal });
    root.addEventListener('pointerleave', () => {
      if (this.isBusy) return;
      this.pointer = null;
      this.tools.current.hover?.(null);
      this.redraw();
    }, { signal });
    root.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    root.addEventListener('wheel', (event) => {
      if (this.isLent) return;
      event.preventDefault();
      this.controls.wheel(event, this.toPointer(event));
      this.redraw();
    }, { passive: false, signal });
    window.addEventListener('keyup', ({ code }) => {
      this.controls.release(code);
    }, { signal });
    window.addEventListener('blur', () => this.drop(), { signal });
    // The graphics of the computer started again, and the picture is empty until it is drawn once more.
    this.canvas.addEventListener('webglcontextrestored', () => this.redraw(), { signal });
  }

  private onDown(event: PointerEvent): void {
    if (this.isLent || this.isBusy) return;
    const pointer = this.toPointer(event);
    this.pointer = pointer;
    this.root.setPointerCapture(event.pointerId);
    if (event.button === MOUSE_BUTTONS.left) this.dragging = this.tools.current.press(pointer);
    else this.controls.take(pointer, event.button === MOUSE_BUTTONS.middle);
    this.showCursor(this.controls.active === null ? this.root.style.cursor : 'grabbing');
    this.redraw();
  }

  private onMove(event: PointerEvent): void {
    if (this.isLent) return;
    if (this.controls.active !== null) this.controls.move(event);
    else {
      this.pointer = this.toPointer(event);
      if (this.dragging !== null) this.dragging.move(this.pointer);
      else this.showCursor(this.tools.current.hover?.(this.pointer) ?? 'default');
    }
    this.redraw();
  }

  private onUp({ button }: PointerEvent): void {
    if (this.controls.active !== null && button !== MOUSE_BUTTONS.left) {
      this.controls.letGo();
      this.showCursor('default');
    } else if (button === MOUSE_BUTTONS.left) this.stopDragging('end');
    this.redraw();
  }

  /** The page lost the mouse. */
  private drop(): void {
    this.stopDragging('cancel');
    this.controls.letGo();
    this.redraw();
  }

  private stopDragging(how: 'end' | 'cancel'): void {
    const { dragging } = this;
    this.dragging = null;
    dragging?.[how]();
    this.redraw();
  }

  private showCursor(cursor: string): void {
    if (this.root.style.cursor !== cursor) this.root.style.cursor = cursor;
  }

  private toPointer({ clientX, clientY, altKey, shiftKey, ctrlKey, metaKey }: MouseEvent): Pointer {
    const { left, top } = this.root.getBoundingClientRect();
    const spot = { x: clientX - left, y: clientY - top };
    return { ...spot, ray: this.camera.rayAt(spot), isFree: altKey, isAdding: shiftKey || ctrlKey || metaKey };
  }

  // -- What is where ----------------------------------------------------------

  private get middle(): Spot {
    const { width, height } = this.camera.size;
    return { x: width / 2, y: height / 2 };
  }

  /** From outside of the map for the flat views, which see everything along the line. */
  private rayFrom(spot: Spot): Ray {
    const ray = this.camera.rayAt(spot);
    return this.camera.isFlat ? { ...ray, from: pointOn(ray, -FLAT_START) } : ray;
  }

  /** The closest part, also a locked one. */
  private solidAt(spot: Spot): Hit | null {
    const { map, hidden } = this.editor;
    return hitsAlong(map, this.rayFrom(spot), (key) => hidden.has(key)).find(({ thing }) => thing.kind === 'part') ?? null;
  }

  private landingAt(spot: Spot): Landing {
    const { camera, editor } = this;
    const { yaw } = camera;
    const isUpright = camera.mode === 'front' || camera.mode === 'side';
    const hit = isUpright ? null : this.solidAt(spot);
    const ray = this.rayFrom(spot);
    if (hit !== null && (camera.isFlat || hit.distance <= REACH.most)) {
      const { thing, normal, distance } = hit;
      const isTop = thing.kind === 'part' && thing.item.type === 'block' && thing.item.yaw === undefined && normal[1] === 1;
      const top: Box | null = isTop ? { min: thing.item.min, max: thing.item.max } : null;
      return { at: pointOn(ray, distance), normal, yaw, ...(top === null ? {} : { top }) };
    }
    const [x, y, z] = camera.isFlat ? camera.rayAt(spot).from : pointOn(ray, REACH.usual);
    return { at: [x, snap(y, editor.grid), z], normal: [0, 1, 0], yaw, isInAir: true };
  }

  /** What the camera looks at, for the flat views to begin with. */
  private inFront(): Point {
    const { editor, camera } = this;
    const box = boundsOfAll(editor.selected());
    if (box !== null) return middleOf(box);
    const all = boundsOfAll(thingsOf(editor.map).values());
    const { ahead } = camera.axes();
    // Over nothing, it is the place on the line of sight that is closest to the middle of the map.
    const distance = this.solidAt(this.middle)?.distance ?? (all === null ? REACH.usual : camera.depthOf(middleOf(all)));
    const [x, y, z] = add(camera.position, scale(ahead, distance));
    if (all === null) return [x, y, z];
    const { min, max } = all;
    return [clamp(x, min[0], max[0]), clamp(y, min[1], max[1]), clamp(z, min[2], max[2])];
  }

  // -- Pictures ---------------------------------------------------------------

  private fit(): void {
    const { clientWidth: width, clientHeight: height } = this.root;
    if (this.isLent || width === 0 || height === 0) return;
    this.camera.resize(width, height);
    this.stage.resize(width, height, devicePixelRatio);
    cancelAnimationFrame(this.request);
    // A canvas that changes its size is empty, so there is a new picture before anyone sees it.
    this.frame(performance.now());
  }

  private frame(now: number): void {
    const start = performance.now();
    this.request = 0;
    const elapsed = Math.min(Math.max(0, now - this.lastFrame) / 1000, LONGEST_FRAME);
    const isFlying = this.controls.fly(elapsed);
    this.lastFrame = now;
    const { editor, camera } = this;
    const clock = platformClock(editor);
    clock.advance(elapsed);
    if (this.isMapOld) {
      this.isMapOld = false;
      this.live.show(editor);
      this.markers.show(editor, this.showsZones);
    }
    camera.toView(this.view);
    this.view.tickRate = perSecond(mapTickRate(editor.map));
    this.view.ticks = clock.seconds * this.view.tickRate;
    this.stage.render(this.view, clock.seconds);
    this.drawSheet();
    this.workMs = performance.now() - start;
    this.events.onFrame(this.status());
    if (isFlying || clock.isPlaying) this.redraw();
  }

  private drawSheet(): void {
    const { pen, editor, context, highlighted, pointer } = this;
    const tool = this.tools.current;
    pen.begin(devicePixelRatio);
    for (const layer of this.tools.layers) layer.draw(pen, context);
    const hovered = highlighted === null ? undefined : thingsOf(editor.map).get(highlighted);
    if (hovered !== undefined && !editor.selection.has(highlighted ?? '')) {
      pen.lines(outlineOf(hovered), { colour: COLOURS.hover, width: OUTLINE.hover });
    }
    this.names.draw(pen, editor, this.showsZones);
    tool.draw?.(pen);
    if (this.ghosts.length > 0) drawGhosts(pen, this.ghosts);
    const note = this.dragging?.note?.() ?? '';
    if (note !== '' && pointer !== null) pen.note({ x: pointer.x, y: pointer.y - NOTE_ABOVE }, note, COLOURS.ink);
  }

  private status(): ViewStatus {
    const { camera, controls, pointer, highlighted, editor } = this;
    const hovered = highlighted === null ? undefined : thingsOf(editor.map).get(highlighted);
    const hint = { look: `${VIEW_NOTES.speed(Math.round(camera.speed))}. ${VIEW_NOTES.look}`, pan: VIEW_NOTES.pan, none: this.tools.current.hint() }[controls.active ?? 'none'];
    return { hint, at: pointer === null ? null : this.placeAt(pointer), hovered: hovered === undefined ? null : nameOf(hovered), mode: camera.mode, areZonesOn: this.areZonesOn };
  }

  private placeAt(spot: Spot): Point | null {
    if (this.camera.isFlat) return this.camera.rayAt(spot).from;
    const hit = this.solidAt(spot);
    return hit === null ? null : pointOn(this.rayFrom(spot), hit.distance);
  }
}
