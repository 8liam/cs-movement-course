import { courseRooms } from '../src/lib/hub/course-rooms';
import { layPart } from '../src/lib/map-file/lay-part';
import { buildMap, buildRoom } from '../src/lib/map/map';
import { startView } from '../src/lib/game/aim-view';
import { Stage } from '../src/lib/render/stage';
import type { StageMemory } from '../src/lib/render/stage.types';
import type { RoomDefinition } from '../src/lib/room/room.types';
import { Sandbox } from '../src/lib/sandbox/sandbox';
import { booster, platform } from '../src/lib/testing/mover-rooms';
import { LEAK_CHECK } from './playground.config';
import { LEDGES_ROOM } from './rooms/ledges/ledges.room';
import { SAMPLE_ROOM } from './rooms/sample/sample.room';

/** The sample with one more block, a platform and a booster, a bit further on each time, as if someone dragged it. */
function dragged(step: number): RoomDefinition {
  return {
    ...SAMPLE_ROOM,
    build: (builder) => {
      SAMPLE_ROOM.build(builder);
      builder.box([200, 0, -200 - step], [264, 64, -136 - step]);
      builder.add(layPart(platform({ travel: [0, 128 + step, 0] })));
      builder.add(layPart(booster({ min: [100, 0, -200 - step], max: [164, 64, -136 - step] })));
      builder.floorText(`${step}`, { at: [232, 64, -168 - step] });
    },
  };
}

function check(): Record<string, unknown> {
  const canvas = document.querySelector('canvas');
  if (canvas === null) throw new Error('No canvas.');
  const { rebuilds, wholeMapEvery, size, fov } = LEAK_CHECK;
  const stage = new Stage(canvas);
  stage.resize(size.width, size.height, 1);
  const definitions = courseRooms([SAMPLE_ROOM, LEDGES_ROOM]);
  const sandbox = new Sandbox(buildMap(definitions));
  sandbox.settings.fov = fov;
  /** Only what was drawn once is on the graphics card, so every room is. */
  const draw = (): void => {
    for (const { id } of definitions) {
      sandbox.enterRoom(id);
      stage.render(startView(sandbox), 0);
    }
  };
  const whole = (step: number): void => {
    stage.setMap(buildMap([...definitions.slice(0, 1), dragged(step), LEDGES_ROOM]));
    stage.paintPortals(() => canvas);
    draw();
  };
  whole(0);
  const before = stage.memory;
  let most: StageMemory = before;
  let quickMs = 0;
  for (let step = 1; step <= rebuilds; step++) {
    if (step % wholeMapEvery === 0) whole(step);
    else {
      const started = performance.now();
      stage.setRoom(buildRoom(dragged(step)), 'later');
      quickMs += performance.now() - started;
      draw();
      if (step % wholeMapEvery === 1) stage.bakeShadows();
    }
    const { geometries, textures, programs } = stage.memory;
    most = {
      geometries: Math.max(most.geometries, geometries),
      textures: Math.max(most.textures, textures),
      programs: Math.max(most.programs, programs),
    };
  }
  const after = stage.memory;
  // Down to one room: what the others had has to go.
  stage.setMap(buildMap([SAMPLE_ROOM]));
  const alone = stage.memory;
  stage.dispose();
  return {
    rebuilds,
    before,
    most,
    after,
    alone,
    disposed: stage.memory,
    quickRebuildMs: quickMs / (rebuilds - rebuilds / wholeMapEvery),
    passed: JSON.stringify(before) === JSON.stringify(after) && JSON.stringify(before) === JSON.stringify(most),
  };
}

const report = document.querySelector('#report');
if (report !== null) report.textContent = JSON.stringify(check(), null, 2);
