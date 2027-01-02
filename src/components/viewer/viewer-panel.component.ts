import type { Sandbox } from '../../lib/sandbox/sandbox';
import type { RunTrack } from '../../lib/viewer/run-track';
import { SPEEDS } from '../../lib/viewer/viewer.config';
import type { Speed } from '../../lib/viewer/viewer.config';
import { LiveFlag, LiveText, button, el } from '../../utils/dom';
import { seconds, whole } from '../../utils/format';
import { KEY_CAPS } from '../hud/hud.config';
import { IconButton } from './icon';
import { Scrubber } from './scrubber.component';
import type { ScrubberHandlers } from './scrubber.component';
import { MESSAGE_MS, SPEED_NAMES, VIEWER_TEXT } from './viewer.config';
import { perSecond } from '../../lib/room/tick-rate';

export interface PanelHandlers extends ScrubberHandlers {
  readonly onPlay: () => void;
  readonly onRestart: () => void;
  readonly onSpeed: (speed: Speed) => void;
  readonly onCamera: () => void;
  readonly onShare: () => void;
  readonly onSendMe: () => void;
  readonly onRuns: () => void;
  readonly onMaps: () => void;
  readonly onRetry: () => void;
}

/** What is over the picture. busy: something is on its way. flight: a map without a run. run: one that is played. */
export type PanelState =
  | { readonly kind: 'busy'; readonly message: string }
  | { readonly kind: 'flight'; readonly message: string; readonly canRetry: boolean }
  | { readonly kind: 'run'; readonly name: string; readonly time: string; readonly track: RunTrack };

/** Everything over the picture on a phone: whose run it is, the bar, and buttons for thumbs. */
export class ViewerPanel {
  readonly root: HTMLElement;
  private readonly title = el('h1', '');
  private readonly runner = el('span', '');
  private readonly time = el('b', '');
  private readonly about = el('div', 'viewer-about', this.runner, this.time);
  private readonly runs: HTMLButtonElement;
  private readonly status = el('p', 'viewer-status');
  private readonly progress = el('div', 'viewer-progress', el('i', ''));
  private readonly retry: HTMLButtonElement;
  private readonly controls: HTMLElement;
  private readonly scrubber: Scrubber;
  private readonly play: IconButton;
  private readonly camera: IconButton;
  private readonly speeds: ReadonlyMap<Speed, HTMLButtonElement>;
  private readonly clock = new LiveText('viewer-clock');
  private readonly speed = new LiveText('viewer-speed');
  private readonly keys = KEY_CAPS.map(({ action, cap }) => ({ action, flag: new LiveFlag(el('span', `viewer-key viewer-key-${action}`, cap), 'on') }));
  private readonly message = el('div', 'viewer-message');
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(hasMaps: boolean, handlers: PanelHandlers) {
    this.scrubber = new Scrubber(handlers);
    this.play = new IconButton('viewer-main', 'play', VIEWER_TEXT.play, handlers.onPlay);
    this.camera = new IconButton('', 'behind', VIEWER_TEXT.fromBehind, handlers.onCamera);
    this.speeds = new Map(SPEEDS.map((speed) => [speed, button('viewer-segment', SPEED_NAMES[speed], () => handlers.onSpeed(speed))]));
    this.runs = button('viewer-button viewer-runs', VIEWER_TEXT.runs, handlers.onRuns);
    this.runs.title = VIEWER_TEXT.choose;
    this.retry = button('viewer-button viewer-main viewer-retry', VIEWER_TEXT.again, handlers.onRetry);
    this.status.role = 'status';
    this.message.role = 'status';
    const speedGroup = el('div', 'viewer-segments', ...this.speeds.values());
    speedGroup.role = 'group';
    speedGroup.ariaLabel = VIEWER_TEXT.speedGroup;
    this.controls = el(
      'div',
      'viewer-controls',
      this.scrubber.root,
      el(
        'div',
        'viewer-numbers',
        el('div', 'viewer-keys', ...this.keys.map(({ flag }) => flag.node)),
        this.clock.node,
        el('div', 'viewer-gauge', this.speed.node, el('small', '', VIEWER_TEXT.unit)),
      ),
      el('div', 'viewer-buttons', new IconButton('', 'restart', VIEWER_TEXT.restart, handlers.onRestart).root, this.play.root, speedGroup, this.camera.root),
    );
    this.root = el(
      'div',
      'viewer',
      el(
        'header',
        'viewer-plate viewer-top',
        ...(hasMaps ? [new IconButton('', 'maps', VIEWER_TEXT.maps, handlers.onMaps).root] : []),
        el('div', 'viewer-names', this.title, this.about),
        this.runs,
        new IconButton('', 'share', VIEWER_TEXT.share, handlers.onShare).root,
      ),
      this.message,
      el(
        'section',
        'viewer-plate viewer-bottom',
        el('div', 'viewer-line', this.status, this.retry),
        this.progress,
        this.controls,
      ),
      el('footer', 'viewer-plate viewer-needs', el('span', '', VIEWER_TEXT.needs), button('viewer-button', VIEWER_TEXT.sendMe, handlers.onSendMe)),
    );
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  showMap(title: string): void {
    this.title.textContent = title;
    this.about.hidden = true;
    this.runs.hidden = true;
    this.message.classList.remove('on');
  }

  /** There is a board with runs on it, or not. */
  showRuns(isThere: boolean): void {
    this.runs.hidden = !isThere;
  }

  show(state: PanelState): void {
    const { kind } = state;
    this.controls.hidden = kind !== 'run';
    this.progress.hidden = kind !== 'busy';
    this.retry.hidden = kind !== 'flight' || !state.canRetry;
    this.status.textContent = kind === 'run' ? '' : state.message;
    this.showProgress(0);
    this.about.hidden = kind !== 'run';
    if (kind !== 'run') return;
    const { track, name, time } = state;
    this.runner.textContent = name;
    this.time.textContent = time;
    this.scrubber.show({ from: track.from, to: track.end, tickRate: perSecond(track.replay.header.tickRate), marks: track.stages });
  }

  /** From 0 to 1. At 0 nobody knows, and the bar only shows that something goes on. */
  showProgress(share: number): void {
    this.progress.classList.toggle('unknown', share === 0);
    this.progress.style.setProperty('--share', `${share}`);
  }

  showPlaying(isPlaying: boolean): void {
    this.play.set(isPlaying ? 'pause' : 'play', isPlaying ? VIEWER_TEXT.pause : VIEWER_TEXT.play);
  }

  showSpeed(chosen: Speed): void {
    for (const [speed, node] of this.speeds) {
      node.classList.toggle('on', speed === chosen);
      node.ariaPressed = `${speed === chosen}`;
    }
  }

  /** The button shows where it leads to. */
  showCamera(isBehind: boolean): void {
    this.camera.set(isBehind ? 'eyes' : 'behind', isBehind ? VIEWER_TEXT.fromEyes : VIEWER_TEXT.fromBehind);
  }

  say(text: string): void {
    this.message.textContent = text;
    this.message.classList.add('on');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.classList.remove('on'), MESSAGE_MS);
  }

  /** Called every frame. */
  update({ player, seconds: time }: Sandbox, tick: number): void {
    this.clock.set(seconds(time));
    this.speed.set(whole(player.horizontalSpeed));
    for (const { action, flag } of this.keys) flag.set(player.input[action]);
    this.scrubber.set(tick);
  }
}
