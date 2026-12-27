import { startCourse } from '../client/client';
import type { Course, CourseOptions } from '../client/client';
import type { MapFile } from '../lib/map-file/map-file.types';
import { roomOf } from '../lib/map-file/lay-map';

/** Fetches one map. It was checked when the site was built. */
type LoadMap = () => Promise<{ readonly default: MapFile }>;

/** The whole script of a finished site: loads the maps and starts the game. */
export async function playCourse(
  title: string,
  maps: readonly (readonly [id: string, load: LoadMap])[],
  leaderboard: NonNullable<CourseOptions['leaderboard']>,
): Promise<Course | null> {
  const rooms = await Promise.all(maps.map(async ([id, load]) => roomOf(id, (await load()).default)));
  return startCourse({ title, rooms, leaderboard });
}
