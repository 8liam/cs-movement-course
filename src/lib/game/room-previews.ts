import type { SandboxMap } from '../map/map.types';
import type { Stage } from '../render/stage';
import type { RoomId } from '../room/room.types';
import { Sandbox } from '../sandbox/sandbox';
import { startView } from './aim-view';
import { PREVIEW_SIZE } from './room-previews.config';

function pictureCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PREVIEW_SIZE.width;
  canvas.height = PREVIEW_SIZE.height;
  return canvas;
}

/** The pictures in the menu and in the portals: each room as a player sees it at its start. */
export class RoomPreviews {
  private readonly stage: Stage;
  private readonly source: HTMLCanvasElement;
  /** Goes from room to room to look around. Never ticks. */
  private readonly sandbox: Sandbox;
  private readonly pictures: ReadonlyMap<RoomId, HTMLCanvasElement>;

  /** `source` is the canvas the stage draws on. The pictures are copied from there. */
  constructor(map: SandboxMap, stage: Stage, source: HTMLCanvasElement) {
    this.stage = stage;
    this.source = source;
    this.sandbox = new Sandbox(map);
    this.pictures = new Map(map.rooms.map(({ definition }) => [definition.id, pictureCanvas()]));
  }

  canvasOf(id: RoomId): HTMLCanvasElement {
    const picture = this.pictures.get(id);
    if (picture === undefined) throw new Error(`No picture of "${id}".`);
    return picture;
  }

  /** Sizes the stage for the pictures. Small, as copying a full screen is slow in Firefox. */
  fitStage(): void {
    this.stage.resize(PREVIEW_SIZE.width, PREVIEW_SIZE.height, 1);
  }

  /** Call after `fitStage`. */
  drawAll(seconds: number, fov: number): void {
    const { stage, sandbox } = this;
    sandbox.settings.fov = fov;
    for (const id of this.pictures.keys()) this.draw(id, seconds);
    stage.paintPortals((id) => this.canvasOf(id));
    // Rooms with portals were drawn before there was anything in them.
    for (const { definition, portals } of sandbox.map.rooms) if (portals.length > 0) this.draw(definition.id, seconds);
  }

  private draw(id: RoomId, seconds: number): void {
    const { stage, sandbox, source } = this;
    sandbox.enterRoom(id);
    stage.render(startView(sandbox), seconds);
    // Has to happen right after rendering, while the drawing is still there.
    this.canvasOf(id).getContext('2d', { alpha: false })?.drawImage(source, 0, 0, PREVIEW_SIZE.width, PREVIEW_SIZE.height);
  }
}
