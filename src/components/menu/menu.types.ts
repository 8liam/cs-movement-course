import type { BuiltRoom } from '../../lib/map/map.types';
import type { RoomId } from '../../lib/room/room.types';

export interface MenuHandlers {
  readonly onPlay: () => void;
  readonly onRoom: (id: RoomId) => void;
}

export interface MenuOptions {
  readonly title: string;
  /** The first one is where a player starts: the hub, or the only map there is. */
  readonly rooms: readonly BuiltRoom[];
  readonly pictureOf: (id: RoomId) => HTMLCanvasElement;
  readonly settingsPanel: HTMLElement;
  /** What is left to do for a run that was sent. */
  readonly sentPanel: HTMLElement;
  readonly runPanel: HTMLElement;
  readonly boardPanel: HTMLElement;
  readonly runOpener: HTMLElement;
  readonly handlers: MenuHandlers;
}

export interface MenuCell {
  readonly id: RoomId;
  readonly node: HTMLElement;
  readonly best: HTMLElement;
  readonly room: BuiltRoom;
}
