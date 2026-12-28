import type { Command, KeyChord } from '../lib/editor-view/tool.types';

type TextBox = HTMLInputElement | HTMLTextAreaElement;
/** While someone types these mean the map, unless the text itself can still take them. */
const WHILE_TYPING: readonly string[] = ['save'];
const ONLY_WHEN_CLEAN: readonly string[] = ['undo', 'redo'];
/** Kinds of input that no letter goes into. */
const NOT_TYPED: readonly string[] = ['checkbox', 'radio', 'button'];

/** The field that letters go into now, or null. */
export function typingIn(target: EventTarget | null): TextBox | null {
  if (target instanceof HTMLTextAreaElement) return target;
  return target instanceof HTMLInputElement && !NOT_TYPED.includes(target.type) ? target : null;
}

/** Fields take what was typed when the keyboard leaves them. For a moment when nobody would do that by hand. */
export function finishTyping(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function fits({ code, key, command = false, shift }: KeyChord, event: KeyboardEvent): boolean {
  if ((event.ctrlKey || event.metaKey) !== command) return false;
  if (shift !== undefined && event.shiftKey !== shift) return false;
  return code === undefined ? event.key.toLowerCase() === key : event.code === code;
}

/** The command that a press of a key asks for, or null. */
export function commandFor(commands: readonly Command[], event: KeyboardEvent): Command | null {
  // With Alt the keys belong to the browser, and on a Mac they write other letters.
  if (event.altKey) return null;
  const box = typingIn(event.target);
  // Letters jump to an entry of a list that is open, and arrows go through it.
  if (box === null && event.target instanceof HTMLSelectElement && !event.ctrlKey && !event.metaKey) return null;
  return commands.find((command) => {
    if (command.isNative === true || command.keys?.some((chord) => fits(chord, event)) !== true) return false;
    if (event.repeat && command.repeats !== true) return false;
    if (box === null || WHILE_TYPING.includes(command.id)) return true;
    return ONLY_WHEN_CLEAN.includes(command.id) && box.value === box.defaultValue;
  }) ?? null;
}
