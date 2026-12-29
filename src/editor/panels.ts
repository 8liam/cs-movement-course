import { CheckPanel } from '../components/editor/check-panel/check-panel.component';
import { FirstSteps } from '../components/editor/first-steps/first-steps.component';
import { MapList } from '../components/editor/map-list/map-list.component';
import { SignWriter } from '../components/editor/sign-writer/sign-writer.component';
import { StageList } from '../components/editor/stage-list/stage-list.component';
import { WarningList } from '../components/editor/warning-list/warning-list.component';
import type { ThingKey } from '../lib/editor/editor.types';
import { isOnCanvas, nameSpot } from '../lib/editor-view/base-layers';
import { boxOfStuck, stuckPlaces } from '../lib/editor-view/stuck-layer';
import { STUCK_PITCH } from '../lib/editor-view/stuck-layer.config';
import { ZONE_TOOL } from '../lib/editor-view/view.config';
import { CHECK_PANEL, WARNINGS_PANEL } from './editor.config';
import type { PanelSource, Workbench } from './extensions.types';

/** Selects a thing and turns the camera to it. */
function lookAt({ editor, viewport }: Workbench): (key: ThingKey) => void {
  return (key) => {
    editor.hide([key], false);
    editor.select([key]);
    viewport.focus();
  };
}

const mapList: PanelSource = {
  id: 'maps',
  place: 'map',
  make: ({ id, maps }) => {
    const list = new MapList(id, maps);
    return { root: list.root, dispose: () => list.dispose() };
  },
};

const warningList: PanelSource = {
  id: WARNINGS_PANEL,
  place: 'status',
  make: (bench) => {
    const { context } = bench;
    const list = new WarningList(bench.editor, { onLook: lookAt(bench), onDraw: (zone) => context.useTool(ZONE_TOOL + zone), onFound: context.redraw });
    return { root: list.root, open: () => list.open(), dispose: () => list.dispose() };
  },
};

const checkPanel: PanelSource = {
  id: CHECK_PANEL,
  place: 'finish',
  make: ({ editor, viewport, context, check, play, watch, say }) => {
    const places = stuckPlaces(editor);
    const panel = new CheckPanel(check, {
      onPlay: () => play('spawn'),
      onWatch: watch,
      onLook: (stuck) => {
        const box = boxOfStuck(stuck);
        if (box !== null) viewport.lookAt(box, STUCK_PITCH);
      },
      onStuck: (list) => {
        if (list === places.list) return;
        places.list = list;
        context.redraw();
      },
      say,
    });
    return { root: panel.root, open: () => panel.open(), dispose: () => panel.dispose() };
  },
};

const stageList: PanelSource = {
  id: 'stages',
  place: 'right',
  make: (bench) => {
    const { editor, context, note, play } = bench;
    const list = new StageList(editor, {
      onNote: note,
      onPlay: (stage) => play(stage === null ? 'spawn' : { stage }),
      onDraw: () => context.useTool(`${ZONE_TOOL}stage`),
      onLook: lookAt(bench),
    });
    return { root: list.root, update: () => list.show() };
  },
};

const firstSteps: PanelSource = {
  id: 'first-steps',
  place: 'picture',
  make: ({ editor }) => {
    const steps = new FirstSteps(editor);
    return { root: steps.root, update: () => steps.look(), onPlay: (isPlaying) => steps.onPlay(isPlaying), dispose: () => steps.dispose() };
  },
};

const signWriter: PanelSource = {
  id: 'sign-writer',
  place: 'picture',
  make: ({ editor, viewport, context, say }) => {
    const { camera } = viewport;
    const writer = new SignWriter({
      editor,
      picture: viewport.root,
      say,
      spotOf: (item) => {
        const spot = camera.project(nameSpot({ kind: 'sign', item }));
        return spot !== null && isOnCanvas(spot, camera.size) ? spot : null;
      },
      signAt: (clientX, clientY) => {
        const spot = viewport.spotAt(clientX, clientY);
        const [hit] = spot === null ? [] : context.hitsAt(spot).filter(({ thing }) => thing.kind !== 'zone');
        return hit?.thing.kind === 'sign' ? hit.key : null;
      },
    });
    return { root: writer.root, update: () => writer.look(), dispose: () => writer.dispose() };
  },
};

export const PANELS: readonly PanelSource[] = [mapList, warningList, checkPanel, stageList, firstSteps, signWriter];
