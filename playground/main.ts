import { startCourse } from '../src/client/client';
import type { RoomDefinition } from '../src/index';
import { loadFixture } from './fixture-maps';
import { MAPS_QUERY, MAP_QUERY, PLAYGROUND_TITLE, ROOMS_QUERY } from './playground.config';
import { LEDGES_ROOM } from './rooms/ledges/ledges.room';
import { SAMPLE_ROOM } from './rooms/sample/sample.room';

/**
 * `/` has one map written in TypeScript, and `/?rooms=2` has two and so a hub. `/?map=kz` opens a map file,
 * and `/?maps=bhop,kz` a course of them.
 */
async function wantedRooms(query: URLSearchParams): Promise<readonly RoomDefinition[]> {
  const ids = query.get(MAPS_QUERY)?.split(',') ?? query.getAll(MAP_QUERY);
  if (ids.length > 0) return Promise.all(ids.map(loadFixture));
  return query.get(ROOMS_QUERY) === '2' ? [SAMPLE_ROOM, LEDGES_ROOM] : [SAMPLE_ROOM];
}

const course = await startCourse({ title: PLAYGROUND_TITLE, rooms: await wantedRooms(new URLSearchParams(location.search)) });
if (import.meta.env.DEV) Object.assign(window, { course });
