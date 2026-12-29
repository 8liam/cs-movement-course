import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './tokens.css';
import './client.css';
import './viewer.css';
import { buildNotice } from '../components/notice/notice.component';
import type { NoticeKind } from '../components/notice/notice.config';
import { Game } from '../lib/game/game';
import type { GameOptions } from '../lib/game/game';
import { courseRooms } from '../lib/hub/course-rooms';
import { buildMap } from '../lib/map/map';
import { mapHash } from '../lib/map-file/map-hash';
import { Viewer } from '../lib/viewer/viewer';
import { el } from '../utils/dom';
import { ROOT_CLASS, SIGN_FONT } from './client.config';
import type { Course, CourseOptions } from './client.types';

export type { Course, CourseOptions } from './client.types';

function findBlocker(): NoticeKind | null {
  return document.createElement('canvas').getContext('webgl2') === null ? 'webgl' : null;
}

/** A laptop with a touch screen has a mouse too, and gets the game. */
function canPlay(): boolean {
  return matchMedia('(any-pointer: fine)').matches;
}

/** Takes the course off the page again when the game does not start, or it would cover what the page has to say. */
function openGame(options: Omit<GameOptions, 'hashes'>): Game | Viewer {
  const { overlay, map } = options;
  try {
    const hashes = new Map(map.rooms.map((room) => [room.definition.id, mapHash(room)] as const));
    const game = canPlay() ? new Game({ ...options, hashes }) : new Viewer({ ...options, hashes });
    game.openAddress(location.hash);
    return game;
  } catch (error) {
    overlay.remove();
    throw error;
  }
}

/**
 * Puts a course on the page and opens its menu. An address that ends in the id of a map, like
 * `/#my-map`, opens that one. One that ends in `#run=` and a replay shows that run. Without a mouse,
 * as on a phone, the runs of the maps are shown instead of the game. In a browser that can not draw it shows why,
 * and resolves to null.
 */
export async function startCourse({ rooms, title, leaderboard = false, parent = document.body }: CourseOptions): Promise<Course | null> {
  const map = buildMap(courseRooms(rooms));
  if (map.rooms.length === 0) throw new Error('A course needs at least one map.');
  const root = el('div', ROOT_CLASS);
  parent.append(root);
  const blocker = findBlocker();
  if (blocker !== null) {
    root.append(buildNotice(title, blocker));
    return null;
  }
  // The signs in the rooms are painted with this font, so it has to be there first.
  // Without it the fallback font will do.
  await document.fonts.load(SIGN_FONT).catch(() => []);
  const canvas = el('canvas', 'view');
  root.append(canvas);
  const game = openGame({ canvas, overlay: root, map, title, leaderboard });
  return {
    openRoom: (id) => game.openRoom(id),
    dispose: () => {
      game.dispose();
      root.remove();
    },
  };
}
