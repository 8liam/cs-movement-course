import type { BuiltRoom } from '../map/map.types';
import { Stage } from '../render/stage';
import type { Mode } from '../room/room.types';
import { chooseView } from './choose-view';
import { layTitle } from './lay-title';
import { COLOURS, LETTERING, LINE_WIDTH, MODE_NAMES, PICTURE, PRODUCT } from './picture.config';

export interface PictureText {
  readonly title: string;
  readonly mode: Mode;
  /** Who made the map. Left out when nobody says so. */
  readonly by?: string;
}

type Pen = CanvasRenderingContext2D;

function fontOf(size: number): string {
  return `${LETTERING.weight} ${size}px ${LETTERING.font}`;
}

function makePen(): Pen {
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE.width;
  canvas.height = PICTURE.height;
  const pen = canvas.getContext('2d', { alpha: false });
  if (pen === null) throw new Error('This browser gives no canvas to draw on.');
  return pen;
}

function drawWorld(pen: Pen, whole: BuiltRoom): void {
  const { width, scale } = PICTURE;
  const height = PICTURE.height - PICTURE.band;
  const { room, view } = chooseView(whole);
  const canvas = document.createElement('canvas');
  const stage = new Stage(canvas);
  try {
    stage.setMap({ rooms: [room] });
    stage.resize(width, height, scale);
    stage.render(view, 0);
    pen.imageSmoothingQuality = 'high';
    // Right after rendering, while the drawing is still there.
    pen.drawImage(canvas, 0, 0, width, height);
  } finally {
    stage.dispose();
  }
}

function widthOf(pen: Pen): (line: string, size: number) => number {
  return (line, size) => {
    pen.font = fontOf(size);
    return pen.measureText(line).width;
  };
}

/** White paper under the map: the title, what it is and by whom, and where it can be played. */
function drawWords(pen: Pen, { title, mode, by }: PictureText): void {
  const { width, height, band } = PICTURE;
  const { left, title: rules, titleUp, about, aboutUp, gap } = LETTERING;
  pen.fillStyle = COLOURS.paper;
  pen.fillRect(0, height - band, width, band);
  pen.fillStyle = COLOURS.line;
  pen.fillRect(0, height - band, width, LINE_WIDTH);

  const measure = widthOf(pen);
  const { size, lines } = layTitle(title, rules, measure);
  pen.font = fontOf(size);
  pen.fillStyle = COLOURS.ink;
  lines.forEach((line, index) => pen.fillText(line, left, height - titleUp - (lines.length - 1 - index) * size * rules.lineHeight));

  const free = rules.width - gap - measure(PRODUCT, about);
  const kind = `${MODE_NAMES[mode]} map${by === undefined ? '' : ` by ${by}`}`;
  const { lines: [line = ''] } = layTitle(kind, { sizes: [about], twoLines: 0, lines: 1, width: free }, measure);
  pen.font = fontOf(about);
  pen.fillStyle = COLOURS.soft;
  pen.fillText(line, left, height - aboutUp);
  pen.textAlign = 'right';
  pen.fillText(PRODUCT, left + rules.width, height - aboutUp);
}

function toJpeg({ canvas }: Pen, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error('This browser makes no JPEG.'));
      else resolve(blob);
    }, 'image/jpeg', quality);
  });
}

/** Draws a map with its name on it, for cards and shared links. Needs WebGL 2, and the font of the game on the page. */
export async function drawPicture(room: BuiltRoom, text: PictureText): Promise<Blob> {
  const pen = makePen();
  drawWorld(pen, room);
  drawWords(pen, text);
  for (const quality of PICTURE.qualities) {
    // The next one is only needed when this one is too large.
    // oxlint-disable-next-line no-await-in-loop
    const blob = await toJpeg(pen, quality);
    if (blob.size <= PICTURE.limit) return blob;
  }
  throw new Error('The picture stays too large.');
}
