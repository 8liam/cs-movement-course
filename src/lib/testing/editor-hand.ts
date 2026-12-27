import type { MapEditor } from '../editor/map-editor';
import { hitsAlong, pointOn } from '../editor/pick';
import type { Ray } from '../editor/pick';
import { EditorCamera } from '../editor-view/camera';
import type { CameraMode, Spot } from '../editor-view/camera';
import { closestHandle } from '../editor-view/select-tool';
import type { Dragging, Handle, HandleSource, Pointer, ToolContext } from '../editor-view/tool.types';
import { FLAT_START, HANDLE } from '../editor-view/view.config';
import { boundsOf } from '../geometry/convex';
import type { Point } from '../geometry/geometry.types';
import { EDITOR_CANVAS } from './testing.config';

/** A mouse on the editor without a page: the same camera and the same handles, on whole pixels. */
export class EditorHand {
  readonly camera = new EditorCamera();
  /** What a person would have been told. */
  readonly said: string[] = [];
  readonly context: ToolContext;

  constructor(editor: MapEditor) {
    const { camera } = this;
    camera.resize(EDITOR_CANVAS.width, EDITOR_CANVAS.height);
    this.context = {
      editor,
      camera,
      hitsAt: (spot) => hitsAlong(editor.map, this.sightAt(spot), () => false),
      nameAt: () => null,
      landingAt: () => ({ at: [0, 0, 0], normal: [0, 1, 0], yaw: 0 }),
      gridFor: ({ isFree }) => (isFree ? null : editor.grid),
      highlight: () => undefined,
      redraw: () => undefined,
      useTool: () => undefined,
      say: (message) => {
        this.said.push(message);
      },
    };
  }

  /** Shows all of these points. */
  look(mode: CameraMode, points: readonly Point[]): void {
    this.camera.setMode(mode, null);
    this.camera.focus(boundsOf(points), (_, wanted) => wanted);
  }

  /** Where a point of the map is, in whole pixels. */
  spot(point: Point): Spot {
    const spot = this.camera.project(point);
    if (spot === null) throw new Error('That is behind the camera.');
    return { x: Math.round(spot.x), y: Math.round(spot.y) };
  }

  pointer({ x, y }: Spot, more: Partial<Pick<Pointer, 'isFree' | 'isAdding'>> = {}): Pointer {
    return { x, y, ray: this.camera.rayAt({ x, y }), isFree: false, isAdding: false, ...more };
  }

  /** Presses on a handle, at a pixel where it is the one that a click gets. */
  grab(source: HandleSource, id: string): { readonly from: Spot; readonly dragging: Dragging } {
    const handles = source(this.context);
    const handle = handles.find((entry) => entry.id === id);
    if (handle === undefined) throw new Error(`There is no handle ${id}, only ${handles.map((entry) => entry.id).join(', ')}.`);
    const from = this.gripOf(handles, handle);
    return { from, dragging: handle.grab(this.pointer(from)) };
  }

  private gripOf(handles: readonly Handle[], handle: Handle): Spot {
    const step = Math.floor(HANDLE.reach / 3);
    for (let y = 0; y < EDITOR_CANVAS.height; y += step) {
      for (let x = 0; x < EDITOR_CANVAS.width; x += step) {
        if (handle.distance({ x, y }) <= HANDLE.reach && closestHandle(handles, { x, y })?.id === handle.id) return { x, y };
      }
    }
    throw new Error(`The handle ${handle.id} can not be reached.`);
  }

  private sightAt(spot: Spot): Ray {
    const ray = this.camera.rayAt(spot);
    return this.camera.isFlat ? { ...ray, from: pointOn(ray, -FLAT_START) } : ray;
  }
}
