/** The script of the page that draws. Node hands it the text of a map file, and nothing else reaches it. */
import '@fontsource/barlow-condensed/latin-600.css';
import { SIGN_FONT } from '../../src/client/client.config';
import { layMap } from '../../src/lib/map-file/lay-map';
import { readMap } from '../../src/lib/map-file/read-map';
import { drawPicture } from '../../src/lib/picture/draw-picture';

/** Gives a JPEG as text in base 64. The owner is who the folder of the map belongs to, or empty. */
async function draw(file: string, owner: string): Promise<string> {
  const reading = readMap(file);
  if (!reading.ok) throw new Error(reading.problems.map(({ message }) => message).join('\n'));
  const { title, mode, author } = reading.map;
  await document.fonts.load(SIGN_FONT);
  const by = owner === '' ? author : owner;
  const blob = await drawPicture(layMap(reading.map), { title, mode, ...(by === undefined ? {} : { by }) });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

Object.assign(window, { draw });
