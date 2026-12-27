import type { MapEditor } from '../lib/editor/map-editor';
import type { ToolSet } from '../lib/editor-view/tool-box';
import type { Command, ToolContext } from '../lib/editor-view/tool.types';
import type { Viewport } from '../lib/editor-view/viewport';
import type { EditorChange } from '../lib/editor/editor.types';
import type { MapStore } from '../lib/map-store/map-store.types';

/** What commands and panels can work with. */
export interface Workbench {
  readonly id: string;
  readonly editor: MapEditor;
  readonly viewport: Viewport;
  readonly context: ToolContext;
  readonly store: MapStore;
  /** Tells the person something, for a few seconds. */
  readonly say: (message: string) => void;
  /** A line at the bottom of the page about what the pointer rests on, or null. */
  readonly note: (text: string | null) => void;
  /** Does a command, by its id. */
  readonly run: (command: string) => void;
  /** Saves now, not in a moment. */
  readonly save: () => Promise<void>;
  /** Tries the map, from the camera or from its spawn. */
  readonly play: (from: 'camera' | 'spawn') => void;
  readonly showHelp: () => void;
}

/** A part of the page around the picture. */
export interface Panel {
  readonly root: HTMLElement;
  /** Called after every change, also on each step of a drag: do little while `editor.isDragging`. */
  readonly update?: (change: EditorChange) => void;
}

/** left: under the list. above: over the numbers. right: under them. top: beside the name of the map. */
export type PanelPlace = 'left' | 'above' | 'right' | 'top';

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
