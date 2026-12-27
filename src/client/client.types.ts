import type { RoomDefinition, RoomId } from '../lib/room/room.types';

export interface CourseOptions {
  /** One map is played on its own. Two or more get a hub with a portal to each, in this order. */
  readonly rooms: readonly RoomDefinition[];
  /** Shown in the menu. */
  readonly title: string;
  /** The repository on GitHub that has the boards, as `owner/repository`. No board, and no request to GitHub, when left out or false. */
  readonly leaderboard?: string | false;
  /** Where the course goes. It covers the window in any case. The body of the page when left out. */
  readonly parent?: HTMLElement;
}

export interface Course {
  /** Puts the player at the start of a map. Ignores an id that does not exist. */
  openRoom(id: RoomId): void;
  /** Ends the game and takes it off the page. */
  dispose(): void;
}
