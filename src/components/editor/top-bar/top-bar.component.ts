import type { MapEditor } from '../../../lib/editor/map-editor';
import type { SaveState } from '../../../lib/editor/save-keeper';
import type { CameraMode } from '../../../lib/editor-view/camera';
import type { ToolBox } from '../../../lib/editor-view/tool-box';
import { LiveText, button, el } from '../../../utils/dom';
import { SAVE_NAMES, TOP_TEXT, VIEW_NAMES } from './top-bar.config';

export interface TopBarOptions {
  readonly id: string;
  readonly tools: ToolBox;
  /** Does a command, by its id. */
  readonly run: (command: string) => void;
  /** Is there a repository for maps? Without one there is no button for it. */
  readonly canPublish: boolean;
  readonly onTool: (id: string) => void;
  /** The state of saving was clicked. */
  readonly onSaveState: () => void;
}

function press(node: HTMLElement, isOn: boolean): void {
  node.classList.toggle('on', isOn);
  node.ariaPressed = String(isOn);
}

function group(label: string, nodes: Iterable<HTMLElement>): HTMLElement {
  const node = el('div', 'ed-segments', ...nodes);
  node.role = 'group';
  node.ariaLabel = label;
  return node;
}

/** From left to right: which map this is, what changes it, how it is looked at, and what finishes it. */
export class TopBar {
  readonly root: HTMLElement;
  /** Room for more beside the name, like a list of maps, and before the buttons that finish it. */
  readonly ofMap = el('div', 'ed-group');
  readonly toFinish = el('div', 'ed-group');
  private readonly id: string;
  private readonly name = new LiveText('ed-title');
  private readonly undo: HTMLButtonElement;
  private readonly redo: HTMLButtonElement;
  private readonly save: HTMLButtonElement;
  private readonly views: ReadonlyMap<CameraMode, HTMLButtonElement>;
  private readonly zones: HTMLButtonElement;
  private readonly tools: ReadonlyMap<string, HTMLButtonElement>;

  constructor({ id, tools, run, canPublish, onTool, onSaveState }: TopBarOptions) {
    this.id = id;
    this.undo = button('ed-button', TOP_TEXT.undo, () => run('undo'));
    this.redo = button('ed-button', TOP_TEXT.redo, () => run('redo'));
    this.save = button('ed-button ed-save', '', onSaveState);
    this.views = new Map(VIEW_NAMES.map(({ mode, name, command }) => [mode, button('ed-button', name, () => run(command))]));
    this.tools = new Map(tools.tools.filter(({ isInBar }) => isInBar !== false).map((tool) => [tool.id, button('ed-button', tool.name, () => onTool(tool.id))]));
    const play = button('ed-button ed-play', TOP_TEXT.play, () => run('play'));
    play.title = TOP_TEXT.playNote;
    const playHere = button('ed-button', TOP_TEXT.playHere, () => run('play-here'));
    playHere.title = TOP_TEXT.playHereNote;
    const publish = button('ed-button', TOP_TEXT.publish, () => run('publish'));
    publish.title = TOP_TEXT.publishNote;
    this.zones = button('ed-button', TOP_TEXT.zones, () => run('zones'));
    this.zones.title = TOP_TEXT.zonesNote;
    this.root = el(
      'header', 'ed-top',
      el('div', 'ed-group ed-of-map', el('h1', '', this.name.node), this.ofMap, this.save),
      // One tool is no choice.
      el('div', 'ed-group', group(TOP_TEXT.steps, [this.undo, this.redo]), ...(this.tools.size > 1 ? [group(TOP_TEXT.tools, this.tools.values())] : [])),
      el('div', 'ed-group', group(TOP_TEXT.views, this.views.values()), this.zones),
      el('div', 'ed-group ed-finish', this.toFinish, ...(canPublish ? [publish] : []), playHere, play),
    );
    this.root.ariaLabel = TOP_TEXT.label;
  }

  showMap({ map, undoLabel, redoLabel }: MapEditor): void {
    this.name.set(map.title);
    // A long one is cut off.
    this.name.node.title = TOP_TEXT.titleOf(map.title, this.id);
    this.undo.disabled = undoLabel === null;
    this.redo.disabled = redoLabel === null;
    this.undo.title = undoLabel === null ? TOP_TEXT.undo : TOP_TEXT.undoOf(undoLabel);
    this.redo.title = redoLabel === null ? TOP_TEXT.redo : TOP_TEXT.redoOf(redoLabel);
  }

  showView(mode: CameraMode, tool: string, areZonesOn: boolean): void {
    press(this.zones, areZonesOn);
    for (const [name, node] of this.views) press(node, name === mode);
    for (const [name, node] of this.tools) press(node, name === tool);
  }

  showSaving(state: SaveState): void {
    this.save.textContent = SAVE_NAMES[state.kind];
    this.save.dataset['state'] = state.kind;
    this.save.title = state.kind === 'failed' ? state.messages.join('\n') : TOP_TEXT.save;
  }
}
