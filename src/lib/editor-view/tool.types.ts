import type { ThingKey } from '../editor/editor.types';
import type { MapEditor } from '../editor/map-editor';
import type { Landing } from '../editor/new-items';
import type { Hit, Ray } from '../editor/pick';
import type { EditorCamera, Spot } from './camera';
import type { Pen } from './pen';

/** The mouse over the map. */
export interface Pointer extends Spot {
  /** The line of sight through it. */
  readonly ray: Ray;
  /** Alt is down: nothing snaps. */
  readonly isFree: boolean;
  /** Shift is down: adds to what is there. */
  readonly isAdding: boolean;
}

/** What a tool, a handle or a layer can work with. The map itself is changed through `editor` only. */
export interface ToolContext {
  readonly editor: MapEditor;
  readonly camera: EditorCamera;
  /** Everything that can be clicked under a pixel, the closest first. Hidden and locked things are not in it. */
  readonly hitsAt: (spot: Spot) => readonly Hit[];
  /** The zone or spawn whose name is written at a pixel. */
  readonly nameAt: (spot: Spot) => ThingKey | null;
  /** Where a new thing goes: on the surface under a pixel, or in front of the camera when there is none. */
  readonly landingAt: (spot: Spot) => Landing;
  /** The size of the grid, or null while nothing snaps. */
  readonly gridFor: (pointer: Pointer) => number | null;
  /** Draws an outline around something under the pointer. */
  readonly highlight: (key: ThingKey | null) => void;
  /** Asks for a new picture. Everything that changes the map does that by itself. */
  readonly redraw: () => void;
  /** Tells the person something, for a few seconds. */
  readonly say: (message: string) => void;
  /** Puts another tool in the hand, or without an id the one that selects. */
  readonly useTool: (id?: string) => void;
}

/** What goes on from pressing the mouse button until letting it go. */
export interface Dragging {
  readonly move: (pointer: Pointer) => void;
  readonly end: () => void;
  /** Escape, or the page lost the mouse. Has to put everything back. */
  readonly cancel: () => void;
  /** Shown beside the pointer, like how far something moved. It may have several lines. */
  readonly note?: () => string;
}

/**
 * What the left mouse button does. One tool is in use at a time. Write one of these for something that
 * takes over the pointer, like drawing a box for a zone or measuring, and add it in
 * `src/editor/extensions.ts`.
 */
export interface Tool {
  readonly id: string;
  /** For the button that picks it. */
  readonly name: string;
  /** False for one that is started from somewhere else than the bar at the top. */
  readonly isInBar?: boolean;
  /** Zones are shown while it is in use, also when they are switched off. */
  readonly needsZones?: boolean;
  /** What can be done now, in one line for the bottom of the page. */
  hint(): string;
  /** The left button went down. Null when there is nothing to drag. */
  press(pointer: Pointer): Dragging | null;
  /** The mouse moved without a button. Gives the cursor to show. Null: it left the picture. */
  hover?(pointer: Pointer | null): string;
  /** A key that no command has. True when it did something. Escape gets here first. */
  key?(event: KeyboardEvent): boolean;
  /** Over the picture, on every frame. */
  draw?(pen: Pen): void;
  /** It is in the hand from now on. */
  start?(): void;
  /** Another tool takes over. */
  stop?(): void;
}

/** One thing to grab on what is selected. */
export interface Handle {
  /** Stays the same while it is pulled, and no other handle has it. */
  readonly id: string;
  /** For the bottom of the page, like "Move along X". */
  readonly name: string;
  /** One or two words beside the pointer that rests on it, where its place does not say what it does. */
  readonly label?: string;
  readonly cursor?: string;
  /** Which one wins where two are close. The highest does. */
  readonly rank: number;
  /** Pixels from the pointer to it. */
  distance(spot: Spot): number;
  draw(pen: Pen, isHot: boolean): void;
  grab(pointer: Pointer): Dragging;
}

/**
 * Gives the handles for what is selected now. Called on every frame and for every move of the mouse. Write
 * one of these for numbers that a hand can pull, like the length and the bend of a ramp or the corners of
 * a free shape.
 */
export type HandleSource = (context: ToolContext) => readonly Handle[];

/** Something that is always drawn over the picture, whatever tool is in use, like warnings. */
export interface Layer {
  readonly id: string;
  draw(pen: Pen, context: ToolContext): void;
}

export type ToolFactory = (context: ToolContext, handles: () => readonly Handle[]) => Tool;

/** What can be done with a key or a button. All of them are listed in the help. */
export interface Command {
  readonly id: string;
  readonly group: CommandGroup;
  /** What it does, for the help. */
  readonly does: string;
  readonly keys?: readonly KeyChord[];
  /** What the help shows in place of `keys`. */
  readonly shownKeys?: string;
  /** The browser hears these keys itself, like those for copying. Here they are only for the help. */
  readonly isNative?: boolean;
  /** Goes on while the key is held. */
  readonly repeats?: boolean;
  readonly run: (event?: KeyboardEvent) => void;
}

export const COMMAND_GROUPS = ['Map', 'Look around', 'Select', 'Change', 'Grid'] as const;
export type CommandGroup = (typeof COMMAND_GROUPS)[number];

/** A key by its place on the keyboard, or by what it writes. */
export interface KeyChord {
  readonly code?: string;
  readonly key?: string;
  /** Ctrl, or Cmd on a Mac. */
  readonly command?: boolean;
  /** Left out: it does not matter. */
  readonly shift?: boolean;
}

