import { startCourse } from '../src/client/client';
import type { RoomDefinition } from '../src/index';
import { loadFixture } from './fixture-maps';
import { BOARD_QUERY, EDIT_QUERY, MAPS_QUERY, MAP_QUERY, PLAYGROUND_TITLE, ROOMS_QUERY } from './playground.config';
import { LEDGES_ROOM } from './rooms/ledges/ledges.room';
import { SAMPLE_ROOM } from './rooms/sample/sample.room';

/**
 * `/` has one map written in TypeScript, and `/?rooms=2` has two and so a hub. `/?map=kz` opens a map file,
 * and `/?maps=bhop,kz` a course of them. `/?edit=kz` opens one in the editor, see `edit.ts`.
 * `&board=owner/repository` shows the boards of that repository.
 */
async function wantedRooms(query: URLSearchParams): Promise<readonly RoomDefinition[]> {
  const ids = query.get(MAPS_QUERY)?.split(',') ?? query.getAll(MAP_QUERY);
  if (ids.length > 0) return Promise.all(ids.map(loadFixture));
  return query.get(ROOMS_QUERY) === '2' ? [SAMPLE_ROOM, LEDGES_ROOM] : [SAMPLE_ROOM];
}

const query = new URLSearchParams(location.search);
const edited = query.get(EDIT_QUERY);
if (edited === null) {
  const course = await startCourse({ title: PLAYGROUND_TITLE, rooms: await wantedRooms(query), leaderboard: query.get(BOARD_QUERY) ?? false });
  if (import.meta.env.DEV) Object.assign(window, { course });
} else {
  const { editFixture } = await import('./edit');
  const editor = await editFixture(edited);
  if (import.meta.env.DEV) Object.assign(window, { editor });
}
