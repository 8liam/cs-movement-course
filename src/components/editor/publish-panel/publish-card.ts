import { CHANGE_LIMITS } from '../../../board/board.config';
import { crowdOf } from '../../../board/crowd';
import { laidRoom } from '../../../lib/editor/laid-room';
import { findWarnings } from '../../../lib/editor/map-warnings';
import type { CheckView } from '../../../lib/editor/person-check.types';
import { LIMITS } from '../../../lib/map-file/map-file.config';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { writeMap } from '../../../lib/map-file/write-map';
import type { PublishPage } from '../../../lib/publish/publish-address';
import type { Standing } from '../../../lib/publish/publish-source';
import { PUBLISH_TEXT, STEP_TEXT } from './publish-panel.config';
import type { PublishAction, PublishNote, PublishTone } from './publish-panel.types';

function note(tone: PublishTone, text: string, ...actions: readonly (readonly [PublishAction, string])[]): PublishNote {
  return { tone, text, actions: actions.map(([action, name]) => ({ action, name })) };
}

/** What the map itself still lacks, by the rules of the check in the maps repository. */
export function notesOnMap(map: MapFile): readonly PublishNote[] {
  const found = findWarnings(map);
  const lacks = (zone: 'start' | 'finish'): boolean => found.some(({ missing }) => missing === zone);
  const others = found.filter(({ missing }) => missing === null).length;
  const crowd = crowdOf(laidRoom(map));
  const size = new TextEncoder().encode(writeMap(map)).length;
  return [
    lacks('start') ? note('bad', PUBLISH_TEXT.noStart, ['draw-start', PUBLISH_TEXT.drawStart]) : note('good', PUBLISH_TEXT.hasStart),
    lacks('finish') ? note('bad', PUBLISH_TEXT.noFinish, ['draw-finish', PUBLISH_TEXT.drawFinish]) : note('good', PUBLISH_TEXT.hasFinish),
    ...(crowd > CHANGE_LIMITS.crowd ? [note('bad', PUBLISH_TEXT.crowd(crowd, CHANGE_LIMITS.crowd))] : []),
    ...(size > LIMITS.file ? [note('bad', PUBLISH_TEXT.size(size, LIMITS.file))] : []),
    others === 0 ? note('good', found.length === 0 ? PUBLISH_TEXT.noWarnings : PUBLISH_TEXT.noOthers) : note('advice', PUBLISH_TEXT.warnings(others), ['warnings', PUBLISH_TEXT.showWarnings]),
  ];
}

/** Whether somebody finished it. It is advice: the check of the maps repository can not know. Null while that is looked up. */
export function noteOnRuns(view: Pick<CheckView, 'player' | 'bot' | 'canSearch'> | null): PublishNote {
  if (view === null) return note('wait', PUBLISH_TEXT.looking);
  if (view.player !== null) return note('good', PUBLISH_TEXT.player);
  if (view.bot !== null) return note('advice', PUBLISH_TEXT.bot, ['play', PUBLISH_TEXT.play]);
  return note('advice', PUBLISH_TEXT.nobody, ['play', PUBLISH_TEXT.play], ...(view.canSearch ? [['check', PUBLISH_TEXT.check] as const] : []));
}

/** How the map stands to the one on GitHub, in a line or two. */
export function standingText(standing: Standing): string {
  switch (standing.kind) {
    case 'same':
    case 'looks':
    case 'plays': {
      const { kind, version, runs, isListed } = standing;
      const left = kind === 'plays' && runs > 0 ? PUBLISH_TEXT.runsLeft(runs) : '';
      return [PUBLISH_TEXT.publishedAs(version), ...(version === null && !isListed ? [PUBLISH_TEXT.onItsWay] : []), PUBLISH_TEXT[kind] + left].join(' ');
    }
    case 'taken':
      return PUBLISH_TEXT.taken(standing.by);
    default:
      return PUBLISH_TEXT[standing.kind];
  }
}

/** Would sending it do anything, and would the check take it? */
export function canSend(notes: readonly PublishNote[], standing: Standing | null): boolean {
  return standing?.kind !== 'same' && standing?.kind !== 'taken' && !notes.some(({ tone }) => tone === 'bad');
}

/** Is there a file that has to be changed, and not a new one to be made? */
export function isUpdate(standing: Standing | null): boolean {
  return standing !== null && ['looks', 'plays', 'broken', 'same'].includes(standing.kind);
}

/** What to do on the page of GitHub, in the order in which it comes. */
export function stepsFor({ way, hasFile }: PublishPage, wasCopied: boolean, isMac: boolean): readonly string[] {
  const fill = way === 'update' ? STEP_TEXT.pasteOver(isMac) : !hasFile ? STEP_TEXT.paste : wasCopied ? STEP_TEXT.filled : STEP_TEXT.filledOnly;
  return [STEP_TEXT.fork, fill, STEP_TEXT.propose, STEP_TEXT.request];
}
