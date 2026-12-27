import { startCourse } from '../src/client/client';
import { PLAYGROUND_TITLE, ROOMS_QUERY } from './playground.config';
import { LEDGES_ROOM } from './rooms/ledges/ledges.room';
import { SAMPLE_ROOM } from './rooms/sample/sample.room';

/** `/` has one map, `/?rooms=2` has two and so a hub. */
const wantsHub = new URLSearchParams(location.search).get(ROOMS_QUERY) === '2';

const course = await startCourse({
  title: PLAYGROUND_TITLE,
  rooms: wantsHub ? [SAMPLE_ROOM, LEDGES_ROOM] : [SAMPLE_ROOM],
});
if (import.meta.env.DEV) Object.assign(window, { course });
