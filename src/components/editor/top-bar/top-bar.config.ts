import type { SaveState } from '../../../lib/editor/save-keeper';
import type { CameraMode } from '../../../lib/editor-view/camera';

export const TOP_TEXT = {
  label: 'Map and view',
  titleOf: (title: string, id: string) => `${title} (${id})`,
  steps: 'Undo and redo',
  undo: 'Undo',
  redo: 'Redo',
  undoOf: (what: string) => `Undo: ${what}`,
  redoOf: (what: string) => `Redo: ${what}`,
  views: 'View',
  tools: 'Tool',
  play: 'Play',
  playNote: 'Play from the spawn (P)',
  playHere: 'Play from here',
  playHereNote: 'Play from where the camera is (Shift P)',
  zones: 'Zones',
  zonesNote: 'Show zones and names (Shift Z)',
  publish: 'Publish',
  publishNote: 'Put this map online for everybody (U)',
  save: 'Save now',
} as const;

export const SAVE_NAMES = {
  saved: 'Saved',
  // Only for a moment, and another word would flicker with every change.
  waiting: 'Saving',
  saving: 'Saving',
  failed: 'Not saved',
  changed: 'File changed. Choose',
} as const satisfies Record<SaveState['kind'], string>;

export const VIEW_NAMES = [
  { mode: 'free', name: '3D', command: 'view-free' },
  { mode: 'top', name: 'Top', command: 'view-top' },
  { mode: 'front', name: 'Front', command: 'view-front' },
  { mode: 'side', name: 'Side', command: 'view-side' },
] as const satisfies readonly { readonly mode: CameraMode; readonly name: string; readonly command: string }[];
