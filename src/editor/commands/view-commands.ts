import type { Command } from '../../lib/editor-view/tool.types';
import { PLAY_KEY } from '../../lib/editor-view/playtest.config';
import { stageOf } from '../../lib/editor/stages';
import type { Workbench } from '../extensions.types';
import { CHECK_PANEL } from '../editor.config';
import { COMMAND_TEXT } from './commands.config';

/** Looking around, playing and saving. Nothing here changes the map but undo. */
export function viewCommands({ editor, viewport, save, play, say, openPanel, showHelp }: Workbench): readonly Command[] {
  return [
    { id: 'play', group: 'Map', does: 'Play from the spawn', keys: [{ code: PLAY_KEY, shift: false }], run: () => play('spawn') },
    { id: 'play-here', group: 'Map', does: 'Play from where the camera is', keys: [{ code: PLAY_KEY, shift: true }], run: () => play('camera') },
    {
      id: 'play-stage', group: 'Map', does: 'Play from the stage that is selected',
      run: () => {
        const stage = stageOf(editor.selected());
        if (stage === null) say(COMMAND_TEXT.noStage);
        else play({ stage });
      },
    },
    { id: 'check', group: 'Map', does: 'Can it be done? Shows who has done it, and lets the bot try', keys: [{ code: 'KeyB' }], run: () => openPanel(CHECK_PANEL) },
    { id: 'save', group: 'Map', does: 'Save now. It also saves by itself', keys: [{ key: 's', command: true }], run: () => void save() },
    { id: 'undo', group: 'Map', does: 'Undo', keys: [{ key: 'z', command: true, shift: false }], repeats: true, run: () => editor.undo() },
    { id: 'redo', group: 'Map', does: 'Redo', keys: [{ key: 'z', command: true, shift: true }, { key: 'y', command: true }], repeats: true, run: () => editor.redo() },
    { id: 'help', group: 'Map', does: 'All keys', keys: [{ key: '?' }], run: showHelp },

    { id: 'view-free', group: 'Look around', does: '3D view', keys: [{ code: 'Digit1' }], run: () => viewport.setMode('free') },
    { id: 'view-top', group: 'Look around', does: 'From above, without perspective', keys: [{ code: 'Digit2' }], run: () => viewport.setMode('top') },
    { id: 'view-front', group: 'Look around', does: 'From the front', keys: [{ code: 'Digit3' }], run: () => viewport.setMode('front') },
    { id: 'view-side', group: 'Look around', does: 'From the side', keys: [{ code: 'Digit4' }], run: () => viewport.setMode('side') },
    { id: 'focus', group: 'Look around', does: 'Look at the selection, or at everything', keys: [{ code: 'KeyF' }], run: () => viewport.focus() },

    { id: 'zones', group: 'Look around', does: 'Hide zones and names, or show them again', keys: [{ code: 'KeyZ', shift: true }], run: () => viewport.switchZones() },

    { id: 'grid-smaller', group: 'Grid', does: 'Smaller steps', keys: [{ code: 'BracketLeft' }], repeats: true, run: () => editor.stepGrid(-1) },
    { id: 'grid-larger', group: 'Grid', does: 'Larger steps', keys: [{ code: 'BracketRight' }], repeats: true, run: () => editor.stepGrid(1) },

    { id: 'select-all', group: 'Select', does: 'Select everything', keys: [{ key: 'a', command: true }], run: () => editor.selectAll() },
    { id: 'select-none', group: 'Select', does: 'Select nothing, or stop what you are doing', shownKeys: 'Esc', run: () => editor.select([]) },
    {
      id: 'hide', group: 'Select', does: 'Hide the selection. It is still in the game', keys: [{ code: 'KeyH', shift: false }],
      run: () => editor.hide(editor.selection, true),
    },
    { id: 'show-all', group: 'Select', does: 'Show everything again', keys: [{ code: 'KeyH', shift: true }], run: () => editor.hide(editor.hidden, false) },
    {
      id: 'lock', group: 'Select', does: 'Lock the selection, or unlock it', keys: [{ code: 'KeyL', shift: false }],
      run: () => editor.lock(editor.selection, editor.unlocked().size > 0),
    },
    { id: 'unlock-all', group: 'Select', does: 'Unlock everything', keys: [{ code: 'KeyL', shift: true }], run: () => editor.lock(editor.locked, false) },
  ];
}
