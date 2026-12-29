import type { MapEditor } from '../lib/editor/map-editor';
import type { PersonCheck } from '../lib/editor/person-check';
import type { FinishedRun } from '../lib/editor/person-check.types';
import type { ToolSet } from '../lib/editor-view/tool-box';
import type { Command, ToolContext } from '../lib/editor-view/tool.types';
import type { Viewport } from '../lib/editor-view/viewport';
import type { EditorChange } from '../lib/editor/editor.types';
import type { ShelfEntry } from '../lib/editor/map-shelf';
import type { MapFile } from '../lib/map-file/map-file.types';
import type { MapStore } from '../lib/map-store/map-store.types';

/** Where a try begins: `camera` is right here, and a stage goes by its id. */
export type PlayPlace = 'spawn' | 'camera' | { readonly stage: string };

/** All maps of the project. What does not work gives back why, for people, and null when it was done. */
export interface MapDesk {
  /** Null when nobody answers. */
  readonly list: () => Promise<readonly ShelfEntry[] | null>;
  readonly open: (id: string) => Promise<string | null>;
  /** Makes a map and opens it. */
  readonly make: (title: string, mode: MapFile['mode']) => Promise<string | null>;
  /** Copies a map and opens the copy. */
  readonly copy: (id: string) => Promise<string | null>;
  readonly rename: (id: string, title: string) => Promise<string | null>;
  /** Asks first. */
  readonly remove: (id: string) => Promise<string | null>;
}

/** What commands and panels can work with. */
export interface Workbench {
  readonly id: string;
  readonly editor: MapEditor;
  readonly viewport: Viewport;
  readonly context: ToolContext;
  readonly store: MapStore;
  readonly maps: MapDesk;
  /** Tells the person something, for a few seconds. */
  readonly say: (message: string) => void;
  /** A line at the bottom of the page about what the pointer rests on, or null. */
  readonly note: (text: string | null) => void;
  /** Does a command, by its id. */
  readonly run: (command: string) => void;
  /** Saves now, not in a moment. */
  readonly save: () => Promise<void>;
  /** Tries the map. */
  readonly play: (from: PlayPlace) => void;
  /** Can a person do this map? */
  readonly check: PersonCheck;
  /** The repository on GitHub that maps are published to, or null for none. */
  readonly repository: string | null;
  /** Shows a run of this map through the eyes of whoever played it. Resolves when the editor is back. */
  readonly watch: (run: FinishedRun, by: 'player' | 'bot') => Promise<void>;
  /** Opens a panel that can be opened, by the id of its source. */
  readonly openPanel: (id: string) => void;
  readonly showHelp: () => void;
}

/** A part of the page around the picture. */
export interface Panel {
  readonly root: HTMLElement;
  /** Called after every change, also on each step of a drag: do little while `editor.isDragging`. */
  readonly update?: (change: EditorChange) => void;
  /** Shows what is in it, with the keyboard there. */
  readonly open?: () => void;
  /** The game took over the page, or gave it back. */
  readonly onPlay?: (isPlaying: boolean) => void;
  /** The map goes away. */
  readonly dispose?: () => void;
}

/** left: under the list. above: over the numbers. right: under them. map: beside its name at the top. finish: at the top too, before Publish and Play. status: at the bottom, before Help. picture: over the picture. */
export type PanelPlace = 'left' | 'above' | 'right' | 'map' | 'finish' | 'status' | 'picture';

export interface PanelSource {
  readonly id: string;
  readonly place: PanelPlace;
  readonly make: (bench: Workbench) => Panel;
}

/** Everything that others add to the editor. */
export interface EditorExtensions extends ToolSet {
  readonly commands: readonly ((bench: Workbench) => readonly Command[])[];
  readonly panels: readonly PanelSource[];
}
