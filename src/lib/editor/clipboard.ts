import { z } from 'zod';
import { mapFileSchema } from '../map-file/map-file.schema';
import type { Items } from './commands';
import { countItems } from './commands';
import { CLIPBOARD_FORMAT, CLIPBOARD_VERSION, EDITOR_TEXT } from './editor.config';

const { parts, zones, signs } = mapFileSchema.shape;
const clipboardSchema = z.strictObject({
  format: z.literal(CLIPBOARD_FORMAT),
  version: z.literal(CLIPBOARD_VERSION),
  parts,
  zones,
  signs,
});

/** Things as text, so that they can go into another map, another tab or a message. */
export function writeClipboard(items: Items): string {
  return JSON.stringify({ format: CLIPBOARD_FORMAT, version: CLIPBOARD_VERSION, ...items });
}

export type ClipboardReading = { readonly ok: true; readonly items: Items } | { readonly ok: false; readonly message: string };

/** The text can come from anywhere, so everything in it is checked. */
export function readClipboard(text: string): ClipboardReading {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, message: EDITOR_TEXT.notCopied };
  }
  const result = clipboardSchema.safeParse(raw);
  if (!result.success) return { ok: false, message: EDITOR_TEXT.notCopied };
  const items: Items = { parts: result.data.parts, zones: result.data.zones, signs: result.data.signs };
  return countItems(items) === 0 ? { ok: false, message: EDITOR_TEXT.nothingCopied } : { ok: true, items };
}
