import type { Point } from '../geometry/geometry.types';
import { add, scale, subtract } from '../geometry/vector';
import type { EditorCamera, Spot } from './camera';
import { COLOURS, PEN_FONT } from './view.config';
import type { Colour } from './view.config';

export function rgb([red, green, blue]: Colour, cover = 1): string {
  return `rgb(${red} ${green} ${blue} / ${cover})`;
}

export interface Stroke {
  readonly colour: Colour;
  readonly width?: number;
  readonly cover?: number;
  readonly dash?: readonly number[];
}

export interface TagStyle {
  readonly colour: Colour;
  /** Dark letters on white, or white letters on the colour. */
  readonly isSolid?: boolean;
}

export interface TagBox extends Spot {
  readonly width: number;
  readonly height: number;
}

/** Just in front of the camera. What is behind that is cut off. */
const NEAR = 2;
/** Pixels from one line of a note to the next. */
const NOTE_LINE = 18;
/** Pixels a line of a note may be wide. */
const NOTE_WIDTH = 340;

/** Draws over the picture: in places of the map, with lines and letters of the same size near and far. */
export class Pen {
  readonly camera: EditorCamera;
  private readonly context: CanvasRenderingContext2D;
  private tags: TagBox[] = [];

  constructor(canvas: HTMLCanvasElement, camera: EditorCamera) {
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('No 2D canvas.');
    this.context = context;
    this.camera = camera;
  }

  /** An empty sheet. `ratio` is how many real pixels one is. */
  begin(ratio: number): void {
    const { context, camera: { size: { width, height } } } = this;
    const { canvas } = context;
    const [wide, high] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== wide || canvas.height !== high) {
      canvas.width = wide;
      canvas.height = high;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.lineJoin = 'round';
    context.font = PEN_FONT;
    context.textBaseline = 'middle';
    this.tags = [];
  }

  /** A straight line through the map. */
  line(from: Point, to: Point, stroke: Stroke): void {
    this.lines([[from, to]], stroke);
  }

  /** Many of them at once, which is a lot quicker than one by one. */
  lines(segments: Iterable<readonly [Point, Point]>, stroke: Stroke): void {
    const { context } = this;
    context.beginPath();
    for (const [from, to] of segments) {
      const ends = this.cut(from, to);
      if (ends === null) continue;
      context.moveTo(ends[0].x, ends[0].y);
      context.lineTo(ends[1].x, ends[1].y);
    }
    this.ink(stroke);
  }

  /** Lines through places on the canvas. */
  path(spots: readonly Spot[], stroke: Stroke, isClosed: boolean): void {
    this.trace(spots, isClosed);
    this.ink(stroke);
  }

  private ink({ colour, width = 1.5, cover = 1, dash = [] }: Stroke): void {
    const { context } = this;
    context.strokeStyle = rgb(colour, cover);
    context.lineWidth = width;
    context.setLineDash([...dash]);
    context.stroke();
    context.setLineDash([]);
  }

  area(spots: readonly Spot[], colour: Colour, cover = 1): void {
    this.trace(spots, true);
    this.context.fillStyle = rgb(colour, cover);
    this.context.fill();
  }

  /** A square of the same size wherever it is. */
  dot({ x, y }: Spot, half: number, colour: Colour, isHot: boolean): void {
    const { context } = this;
    const size = half + (isHot ? 1.5 : 0);
    context.fillStyle = rgb(isHot ? colour : COLOURS.paper);
    context.strokeStyle = rgb(colour);
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(x - size, y - size, size * 2, size * 2, 2);
    context.fill();
    context.stroke();
  }

  /** One letter with a white rim, to be read on anything. */
  letter({ x, y }: Spot, text: string, colour: Colour): void {
    const { context } = this;
    context.textAlign = 'center';
    context.lineWidth = 4;
    context.strokeStyle = rgb(COLOURS.paper, 0.85);
    context.strokeText(text, x, y);
    context.fillStyle = rgb(colour);
    context.fillText(text, x, y);
  }

  /**
   * A few words in a small box, its middle at `spot`. One that would lie on another is left out, unless it
   * has to be there. Gives the box, or null when it was not drawn.
   */
  tag(spot: Spot, text: string, { colour, isSolid = false }: TagStyle, isNeeded = false): TagBox | null {
    const { context } = this;
    const [width, height] = [Math.ceil(context.measureText(text).width) + 12, 19];
    const box = { x: Math.round(spot.x - width / 2), y: Math.round(spot.y - height / 2), width, height };
    const isTaken = this.tags.some((other) =>
      box.x < other.x + other.width && other.x < box.x + width && box.y < other.y + other.height && other.y < box.y + height);
    if (isTaken && !isNeeded) return null;
    this.tags.push(box);
    context.fillStyle = isSolid ? rgb(colour, 0.92) : rgb(COLOURS.paper, 0.9);
    context.beginPath();
    context.roundRect(box.x, box.y, width, height, 5);
    context.fill();
    context.fillStyle = isSolid ? rgb(COLOURS.paper) : rgb(colour);
    context.textAlign = 'center';
    context.fillText(text, spot.x, box.y + height / 2 + 0.5);
    return box;
  }

  /** Lines of text right above a spot, all of it on the canvas. It lies over everything else. */
  note({ x, y }: Spot, text: string, colour: Colour): void {
    const { context, camera: { size } } = this;
    const lines = text.split('\n').flatMap((line) => this.wrap(line));
    const [width, height] = [Math.ceil(Math.max(...lines.map((line) => context.measureText(line).width))) + 16, lines.length * NOTE_LINE + 4];
    const left = Math.max(4, Math.min(size.width - width - 4, Math.round(x - width / 2)));
    const top = Math.max(4, Math.round(y - height));
    this.tags.push({ x: left, y: top, width, height });
    context.fillStyle = rgb(colour, 0.92);
    context.beginPath();
    context.roundRect(left, top, width, height, 5);
    context.fill();
    context.fillStyle = rgb(COLOURS.paper);
    context.textAlign = 'center';
    for (const [index, line] of lines.entries()) context.fillText(line, left + width / 2, top + 2.5 + NOTE_LINE * (index + 0.5));
  }

  private wrap(text: string): readonly string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const longer = line === '' ? word : `${line} ${word}`;
      if (line !== '' && this.context.measureText(longer).width > NOTE_WIDTH) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    return [...lines, line];
  }

  /** The part of a line through the map that is in front of the camera, on the canvas. */
  cut(from: Point, to: Point): readonly [Spot, Spot] | null {
    const { camera } = this;
    let [a, b] = [from, to];
    if (!camera.isFlat) {
      const [near, far] = [camera.depthOf(a) - NEAR, camera.depthOf(b) - NEAR];
      if (near < 0 && far < 0) return null;
      if (near < 0 || far < 0) {
        const crossing = add(a, scale(subtract(b, a), near / (near - far)));
        if (near < 0) a = crossing;
        else b = crossing;
      }
    }
    const [start, end] = [camera.project(a), camera.project(b)];
    return start === null || end === null ? null : [start, end];
  }

  private trace(spots: readonly Spot[], isClosed: boolean): void {
    const { context } = this;
    context.beginPath();
    for (const [index, { x, y }] of spots.entries()) {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    if (isClosed) context.closePath();
  }
}
