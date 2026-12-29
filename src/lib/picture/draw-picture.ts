import type { BuiltRoom } from '../map/map.types';
import { Stage } from '../render/stage';
import type { Mode } from '../room/room.types';
import { chooseView } from './choose-view';
import { layTitle } from './lay-title';
import { COLOURS, LETTERING, MODE_NAMES, PICTURE, PRODUCT } from './picture.config';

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
  const { width, height, scale } = PICTURE;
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

function drawGlass(pen: Pen): void {
  const { width, height } = PICTURE;
  const tint = pen.createLinearGradient(0, 0, width, height);
  COLOURS.tint.forEach((colour, index) => tint.addColorStop(index, colour));
  pen.globalCompositeOperation = 'multiply';
  pen.fillStyle = tint;
  pen.fillRect(0, 0, width, height);
  pen.globalCompositeOperation = 'source-over';
  const glass = pen.createLinearGradient(0, 0, 0, height);
  const [clear, dense, solid] = COLOURS.glass;
  const [from, to] = COLOURS.glassAt;
  glass.addColorStop(from, clear);
  glass.addColorStop(to, dense);
  glass.addColorStop(1, solid);
  pen.fillStyle = glass;
  pen.fillRect(0, 0, width, height);
}

/** The mode in a box, and who made the map. Gives the room that it took. */
function drawAbout(pen: Pen, { mode, by }: PictureText, middle: number): void {
  const { left, about, chip, title } = LETTERING;
  pen.font = fontOf(about.size);
  pen.textBaseline = 'middle';
  const name = MODE_NAMES[mode];
  const width = pen.measureText(name).width + chip.padding * 2;
  const top = middle - chip.height / 2;
  const blue = pen.createLinearGradient(0, top, 0, top + chip.height);
  COLOURS.chip.forEach((colour, index) => blue.addColorStop(index, colour));
  pen.fillStyle = blue;
  pen.beginPath();
  pen.roundRect(left, top, width, chip.height, chip.radius);
  pen.fill();
  pen.fillStyle = COLOURS.chipText;
  pen.fillText(name, left + chip.padding, middle);
  if (by === undefined) return;
  pen.fillStyle = COLOURS.soft;
  const start = left + width + chip.gap;
  pen.font = fontOf(LETTERING.name.size);
  const productWidth = pen.measureText(PRODUCT).width;
  const free = left + title.width - productWidth - chip.gap * 2 - start;
  const { lines: [line = ''] } = layTitle(`by ${by}`, { sizes: [about.size], twoLines: 0, lines: 1, width: free }, (text, size) => {
    pen.font = fontOf(size);
    return pen.measureText(text).width;
  });
  pen.font = fontOf(about.size);
  pen.fillText(line, start, middle);
}

function drawText(pen: Pen, text: PictureText): void {
  const { bottom, left, title: rules, about, chip, name } = LETTERING;
  const { size, lines } = layTitle(text.title, rules, (line, wanted) => {
    pen.font = fontOf(wanted);
    return pen.measureText(line).width;
  });
  const middle = PICTURE.height - bottom - chip.height / 2;
  drawAbout(pen, text, middle);
  pen.fillStyle = COLOURS.soft;
  pen.textAlign = 'right';
  pen.font = fontOf(name.size);
  pen.fillText(PRODUCT, left + rules.width, middle);
  pen.textAlign = 'left';
  pen.textBaseline = 'alphabetic';
  pen.fillStyle = COLOURS.ink;
  pen.font = fontOf(size);
  const last = middle - chip.height / 2 - about.gap;
  lines.forEach((line, index) => pen.fillText(line, left, last - (lines.length - 1 - index) * size * rules.lineHeight));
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
  drawGlass(pen);
  drawText(pen, text);
  for (const quality of PICTURE.qualities) {
    // The next one is only needed when this one is too large.
    // oxlint-disable-next-line no-await-in-loop
    const blob = await toJpeg(pen, quality);
    if (blob.size <= PICTURE.limit) return blob;
  }
  throw new Error('The picture stays too large.');
}
