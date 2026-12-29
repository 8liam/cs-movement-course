import { ask } from '../components/editor/dialog/dialog.component';
import { buildHelp } from '../components/editor/help/help.component';
import { keysText } from '../components/editor/help/key-text';
import { Inspector } from '../components/editor/inspector/inspector.component';
import { MapSettings } from '../components/editor/map-settings/map-settings.component';
import { KIND_NAMES, TOOL_OF } from '../components/editor/palette/palette.config';
import { Palette } from '../components/editor/palette/palette.component';
import type { PagePlace } from '../components/editor/palette/palette.component';
import { StatusBar } from '../components/editor/status-bar/status-bar.component';
import { ThingList } from '../components/editor/thing-list/thing-list.component';
import { Toast } from '../components/editor/toast/toast.component';
import { TopBar } from '../components/editor/top-bar/top-bar.component';
import { addItems, thingsIn } from '../lib/editor/commands';
import type { Drafts } from '../lib/editor/drafts';
import type { EditorChange } from '../lib/editor/editor.types';
import { MapEditor } from '../lib/editor/map-editor';
import { newItem, newItemAhead } from '../lib/editor/new-items';
import type { NewKind } from '../lib/editor/new-items.config';
import { SaveKeeper } from '../lib/editor/save-keeper';
import type { SaveState } from '../lib/editor/save-keeper';
import { PersonCheck } from '../lib/editor/person-check';
import type { CheckSurroundings, FinishedRun } from '../lib/editor/person-check.types';
import { Playtest } from '../lib/editor-view/playtest';
import { RunWatch } from '../lib/editor-view/run-watch';
import type { Command } from '../lib/editor-view/tool.types';
import { Viewport } from '../lib/editor-view/viewport';
import { readRun } from '../lib/game/run-shelf';
import type { BuiltRoom } from '../lib/map/map.types';
import { layMap } from '../lib/map-file/lay-map';
import { mapHash } from '../lib/map-file/map-hash';
import type { MapFile } from '../lib/map-file/map-file.types';
import { readMap } from '../lib/map-file/read-map';
import { writeMap } from '../lib/map-file/write-map';
import type { MapStore, StoredMap } from '../lib/map-store/map-store.types';
import { ReplayError } from '../lib/replay/replay-error';
import type { Replay } from '../lib/replay/replay.types';
import { button, el } from '../utils/dom';
import { listenToClipboard } from './clipboard-keys';
import { STEPS } from './commands/commands.config';
import { SHELL_TEXT } from './editor.config';
import type { EditorExtensions, MapDesk, Panel, PanelPlace, PlayPlace, Workbench } from './extensions.types';
import { commandFor, finishTyping, typingIn } from './keyboard';
import type { EditorRuns } from './player-runs';

export interface WorkspaceOptions {
  readonly root: HTMLElement;
  readonly store: MapStore;
  readonly maps: MapDesk;
  readonly drafts: Drafts;
  readonly file: StoredMap;
  readonly map: MapFile;
  /** Work from before a crash that the person wants back. */
  readonly draft: MapFile | null;
  readonly extensions: EditorExtensions;
  readonly around: CheckSurroundings;
  readonly runs: EditorRuns;
  readonly repository: string | null;
}

/** Everything around one open map: the picture, the panels, the keys, saving and playing. */
export class Workspace {
  readonly editor: MapEditor;
  readonly viewport: Viewport;
  readonly bench: Workbench;
  private readonly root: HTMLElement;
  private readonly page = el('div', 'ed-page');
  private readonly keeper: SaveKeeper;
  private readonly commands: readonly Command[];
  private readonly panels: ReadonlyMap<string, Panel>;
  private readonly check: PersonCheck;
  private readonly runs: EditorRuns;
  private readonly top: TopBar;
  private readonly status: StatusBar;
  private readonly palette: Palette;
  private readonly list: ThingList;
  private readonly inspector: Inspector;
  private readonly settings: MapSettings;
  private readonly toast = new Toast();
  private readonly help: HTMLDialogElement;
  private readonly listeners = new AbortController();
  /** The game or a run has the picture. */
  private playtest: Playtest | RunWatch | null = null;
  private isAsking = false;

  constructor({ root, store, maps, drafts, file, map, draft, extensions, around, runs, repository }: WorkspaceOptions) {
    this.root = root;
    const editor = new MapEditor(map);
    this.editor = editor;
    this.runs = runs;
    this.check = new PersonCheck(editor, around);
    this.keeper = new SaveKeeper({ store, drafts, file, textOf: () => writeMap(editor.map), onState: (state) => this.onSaving(state) });
    this.status = new StatusBar(editor, () => this.help.showModal());
    this.viewport = new Viewport(editor, extensions, {
      onSay: (message) => this.toast.say(message),
      onFrame: (status) => {
        this.status.showView(status);
        this.top.showView(status.mode, this.viewport.tools.current.id, status.areZonesOn);
        this.palette.showTool(this.viewport.tools.current.id);
      },
    });
    const note = (text: string | null): void => this.status.showNote(text);
    this.bench = {
      id: file.id,
      editor,
      viewport: this.viewport,
      context: this.viewport.context,
      store,
      maps,
      say: (message) => this.toast.say(message),
      note,
      run: (command) => this.run(command),
      save: () => this.keeper.save(),
      play: (from) => this.play(from),
      check: this.check,
      repository,
      watch: (run, by) => this.watch(run, by),
      openPanel: (id) => this.panels.get(id)?.open?.(),
      showHelp: () => this.help.showModal(),
    };
    this.commands = extensions.commands.flatMap((make) => make(this.bench));
    const isMac = navigator.userAgent.includes('Mac');
    this.top = new TopBar({
      id: file.id,
      tools: this.viewport.tools,
      run: this.bench.run,
      canPublish: repository !== null,
      onTool: (id) => this.viewport.tools.use(id),
      onSaveState: () => void this.settleSaving(),
    });
    this.palette = new Palette({ onAdd: (kind, dropped) => this.add(kind, dropped), onDrag: (kind, over) => this.preview(kind, over), onNote: note });
    this.list = new ThingList(editor, note);
    this.inspector = new Inspector(editor, {
      onNote: note,
      buttonFor: (id, name) => {
        const command = this.commands.find((entry) => entry.id === id);
        const node = button('ed-button', name, () => this.run(id));
        const keys = command === undefined ? null : keysText(command, isMac);
        if (keys !== null) node.title = keys;
        node.dataset['command'] = id;
        return node;
      },
    });
    this.settings = new MapSettings(editor, note);
    this.help = buildHelp(this.commands, isMac);
    const added = extensions.panels.map(({ id, place, make }) => ({ id, place, panel: make(this.bench) }));
    this.panels = new Map(added.map(({ id, panel }) => [id, panel]));
    const at = (wanted: PanelPlace): HTMLElement[] => added.flatMap(({ place, panel }) => (place === wanted ? [panel.root] : []));
    this.top.ofMap.append(...at('map'));
    this.top.toFinish.append(...at('finish'));
    this.status.more.append(...at('status'));
    this.page.append(
      this.top.root,
      el('aside', 'ed-left', this.palette.root, this.list.root, ...at('left')),
      el('main', 'ed-middle', this.viewport.root, ...at('picture'), this.toast.root),
      el('aside', 'ed-right', ...at('above'), this.inspector.root, this.settings.root, ...at('right')),
      this.status.root,
      this.help,
    );
    root.append(this.page);
    editor.subscribe((change) => this.onChange(change));
    this.onChange({ map: false, selection: true, setting: true });
    this.top.showSaving(this.keeper.state);
    this.listen();
    if (draft !== null) editor.change(SHELL_TEXT.draftStep, () => ({ map: draft }));
  }

  dispose(): void {
    this.playtest?.end();
    this.listeners.abort();
    for (const panel of this.panels.values()) panel.dispose?.();
    this.check.dispose();
    this.keeper.dispose();
    this.viewport.dispose();
    this.page.remove();
  }

  /** The try or the run that goes on, for scripts and tests. */
  get playing(): Playtest | RunWatch | null {
    return this.playtest;
  }

  /** Saves what is open, before something else is. False when that did not work. */
  leave(): Promise<boolean> {
    return this.keeper.flush();
  }

  // -- Keys -------------------------------------------------------------------

  run(id: string): void {
    this.commands.find((command) => command.id === id)?.run();
  }

  private listen(): void {
    const { signal } = this.listeners;
    window.addEventListener('keydown', (event) => this.onKey(event), { signal });
    // The browser would give the keyboard to its own menu.
    window.addEventListener('keyup', (event) => {
      if (event.key === 'Alt') event.preventDefault();
    }, { signal });
    window.addEventListener('beforeunload', (event) => {
      finishTyping();
      if (!this.keeper.hasOwnWork) return;
      this.keeper.keepDraft();
      void this.keeper.save();
      event.preventDefault();
    }, { signal });
    window.addEventListener('pagehide', () => {
      finishTyping();
      this.keeper.keepDraft();
    }, { signal });
    // Whoever clicks into the picture is done typing.
    this.viewport.root.addEventListener('pointerdown', finishTyping, { signal });
    listenToClipboard(this.bench, () => this.isFree, signal);
  }

  /** Is the page the editor now, and not a question or the game? */
  private get isFree(): boolean {
    return this.playtest === null && !this.isAsking && this.root.querySelector('dialog[open]') === null;
  }

  private onKey(event: KeyboardEvent): void {
    if (!this.isFree || event.defaultPrevented) return;
    const isTyping = typingIn(event.target) !== null;
    if (!isTyping && this.viewport.key(event)) {
      event.preventDefault();
      return;
    }
    const command = commandFor(this.commands, event);
    if (command === null) return;
    event.preventDefault();
    // Something that is being dragged has to land first.
    if (!this.viewport.isBusy) command.run(event);
  }

  // -- Changes ----------------------------------------------------------------

  private onChange(change: EditorChange): void {
    const { editor } = this;
    this.inspector.show();
    this.settings.show();
    this.status.showEditor();
    for (const panel of this.panels.values()) panel.update?.(change);
    if (editor.isDragging) return;
    this.palette.show(editor.map.mode);
    this.list.show();
    if (change.selection) this.list.reveal();
    this.top.showMap(editor);
    if (change.map) this.keeper.touch();
  }

  private add(kind: NewKind, dropped: PagePlace | null): void {
    const { editor, viewport } = this;
    const tool = TOOL_OF[kind];
    if (dropped === null && tool !== undefined) {
      viewport.context.useTool(viewport.tools.current.id === tool ? undefined : tool);
      return;
    }
    const spot = dropped === null ? null : viewport.spotAt(dropped.clientX, dropped.clientY);
    // Let go beside the picture: changed their mind.
    if (dropped !== null && spot === null) return;
    const landing = spot === null ? viewport.landingInFront() : viewport.context.landingAt(spot);
    const result = editor.change(STEPS.add(KIND_NAMES[kind].toLowerCase()), (map) => addItems(map, (dropped === null ? newItemAhead : newItem)(map, kind, landing, editor.grid)));
    if (!result.ok) this.toast.say(result.message);
    // From above nobody sees how high it is.
    else if (landing.isInAir === true && viewport.isFromAbove) this.toast.say(SHELL_TEXT.inAir(landing.at[1]));
  }

  /** Shows where something from the palette would land. The same sum as in `add`, so it lands right there. */
  private preview(kind: NewKind, over: PagePlace | null): void {
    const { editor, viewport } = this;
    const spot = over === null ? null : viewport.spotAt(over.clientX, over.clientY);
    viewport.showGhosts(spot === null ? [] : thingsIn(newItem(editor.map, kind, viewport.context.landingAt(spot), editor.grid)));
  }

  // -- Playing ----------------------------------------------------------------

  private play(from: PlayPlace): void {
    if (this.playtest !== null) return;
    const { viewport, editor, root } = this;
    const start = from === 'spawn' ? null : from === 'camera' ? viewport.playSpot() : from;
    const { stage, canvas } = this.takeOver();
    this.playtest = new Playtest({
      stage,
      canvas,
      parent: root,
      map: editor.map,
      id: this.bench.id,
      from: start,
      onFinish: (room, replay) => void this.keepRun(room, replay),
      onEnd: () => {
        this.giveBack();
        for (const panel of this.panels.values()) panel.onPlay?.(false);
      },
    });
    for (const panel of this.panels.values()) panel.onPlay?.(true);
  }

  private async keepRun(room: BuiltRoom, replay: Replay): Promise<void> {
    await this.runs.keep(room, replay);
    await this.check.refresh();
  }

  private async watch({ text }: FinishedRun, by: 'player' | 'bot'): Promise<void> {
    const { root } = this;
    const room = layMap(this.editor.map, this.bench.id);
    const run = await readRun(room, mapHash(room), text).catch((error: unknown) => (error instanceof ReplayError ? error.message : SHELL_TEXT.noRun));
    if (typeof run === 'string') {
      this.toast.say(run);
      return;
    }
    // Something else may have begun meanwhile.
    if (!this.isFree || this.listeners.signal.aborted) return;
    const { stage } = this.takeOver();
    await new Promise<void>((settle) => {
      this.playtest = new RunWatch({ stage, parent: root, room, run, by, onEnd: () => {
        this.giveBack();
        settle();
      } });
    });
  }

  /** Only the picture stays on the page. */
  private takeOver(): ReturnType<Viewport['lend']> {
    this.root.classList.add('is-playing');
    finishTyping();
    return this.viewport.lend();
  }

  private giveBack(): void {
    this.playtest = null;
    this.root.classList.remove('is-playing');
    this.viewport.takeBack();
  }

  // -- Saving -----------------------------------------------------------------

  private onSaving(state: SaveState): void {
    this.top.showSaving(state);
    if (state.kind !== 'changed') return;
    if (this.keeper.hasOwnWork || state.theirs === null) {
      void this.settleSaving();
      return;
    }
    // Nothing of the person is lost, so there is nothing to ask.
    this.toast.say(this.takeFile() ? SHELL_TEXT.tookFile : SHELL_TEXT.fileBroken);
  }

  /** Asks which of two versions stays, or saves now. */
  private async settleSaving(): Promise<void> {
    const { state } = this.keeper;
    if (state.kind !== 'changed') {
      if (state.kind === 'failed') this.toast.say(state.messages.join(' '));
      await this.keeper.save();
      return;
    }
    if (this.isAsking || this.playtest !== null) return;
    const { theirs } = state;
    this.isAsking = true;
    const later = { value: 'later', name: SHELL_TEXT.later } as const;
    const answer = theirs === null
      ? await ask(this.root, SHELL_TEXT.gone2, SHELL_TEXT.goneLines, [{ value: 'mine', name: SHELL_TEXT.writeAgain, isMain: true }, later])
      : await ask(this.root, SHELL_TEXT.changed, SHELL_TEXT.changedLines, [{ value: 'mine', name: SHELL_TEXT.keepMine }, { value: 'file', name: SHELL_TEXT.takeFile }, later]);
    this.isAsking = false;
    if (answer === 'mine') await this.keeper.keepMine();
    else if (answer === 'file') await this.takeAnswer();
  }

  /** The file may be another one than when the question was asked. */
  private async takeAnswer(): Promise<void> {
    const { state } = this.keeper;
    if (state.kind !== 'changed') return;
    if (state.theirs === null) await this.settleSaving();
    else if (!this.takeFile()) this.toast.say(SHELL_TEXT.fileBroken);
  }

  /** As one step, so that undo brings back what was here. False when the file has errors. */
  private takeFile(): boolean {
    return this.keeper.takeTheirs((text) => {
      const reading = readMap(text);
      return reading.ok && this.editor.change(SHELL_TEXT.fileStep, () => ({ map: reading.map })).ok;
    });
  }
}
