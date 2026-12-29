import { ROOT_CLASS } from '../client/client.config';

/** The colours and the HUD of the game, and what the editor adds. */
export const EDITOR_CLASSES = `${ROOT_CLASS} cs-movement-editor`;
/** Used by the names over the picture, and by the signs in the map. */
export const EDITOR_FONTS = ['600 32px "Barlow Condensed"', '500 16px "Barlow Condensed"'] as const;

export const SHELL_TEXT = {
  noWebgl: 'This browser can not draw the map. The editor needs WebGL 2.',
  offline: 'The maps can not be read. Is the server still running?',
  again: 'Try again',
  gone: (id: string) => `There is no map with the id "${id}".`,

  inAir: (height: number) => `There is nothing below, so it is at height ${height}. Change that under Place, Y.`,

  draft: 'There is work that was not saved',
  draftOf: (time: string) => `The browser kept a copy of this map from ${time}. The file does not have it.`,
  draftOld: 'The file was changed since then. Take the copy and undo once to get back to the file.',
  draftOldText: 'The file was changed since then. Saving the copy writes over that.',
  useDraft: 'Go on with the copy',
  dropDraft: 'Throw the copy away',
  draftStep: 'Work that was not saved',

  changed: 'The file was changed outside the editor',
  changedLines: ['You have work here that is not in it. Only one of the two can stay.', 'Undo gets yours back if you take the file.'],
  gone2: 'The file was deleted outside the editor',
  goneLines: ['Your map is still here.'],
  takeFile: 'Take the file',
  keepMine: 'Keep mine',
  writeAgain: 'Write it again',
  later: 'Decide later',
  fileStep: 'Take the file',
  tookFile: 'The file was changed outside. This is the new one, and undo gives back the last.',
  fileBroken: 'The file was changed outside and has errors now, so it stays as it was here.',

  noRun: 'This run can not be shown.',

  busy: 'One moment, the last thing is not done yet.',
  notSaved: 'This map could not be saved, so it stays open. Click the state of saving at the top to see why.',
  remove: (id: string) => `Delete the map "${id}"?`,
  removeLines: (id: string) => [`The file goes to the folder maps/.trash. To get it back, move it to maps and call it ${id}.json.`],
  removeIt: 'Delete it',
  keepIt: 'Keep it',
} as const;
/** The id of the panel that says whether a map can be finished. */
export const CHECK_PANEL = 'check';
export const WARNINGS_PANEL = 'warnings';
/** The id of the dialog that sends the map to GitHub. */
export const PUBLISH_PANEL = 'publish';
/** Milliseconds between looking whether a map without a file in it is there again. */
export const LOOK_AGAIN = 3000;
