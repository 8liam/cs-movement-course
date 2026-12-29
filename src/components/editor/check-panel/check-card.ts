import { canMeasure } from '../../../check/can-measure';
import type { CheckProgress, StageMeasure } from '../../../check/check.types';
import { isNotJoined } from '../../../check/not-joined';
import { THING_NAMES } from '../../../lib/editor/editor.config';
import type { CheckView, CheckWork } from '../../../lib/editor/person-check.types';
import { stagesOf } from '../../../lib/editor/stages';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { seconds } from '../../../utils/format';
import { CHECK_TEXT, HARDNESS_NAMES, NOT_MEASURED } from './check-panel.config';
import type { CheckAction, CheckBlock, CheckButton, CheckCard, CheckTone, HardnessLine } from './check-panel.types';

/** The check counts stages from 0, and people from 1. */
export function stageName(map: MapFile, index: number): string {
  const stages = stagesOf(map);
  return stages.length === 0 ? CHECK_TEXT.wholeMap : THING_NAMES.stage(index + 1, stages[index - 1]?.zone.name);
}

function block(title: string | null, lines: readonly string[], buttons: readonly CheckButton[] = [], stages: readonly HardnessLine[] = []): CheckBlock {
  return { title, lines, buttons, stages };
}

function press(kind: Exclude<CheckAction['kind'], 'look'>, name: string, isMain = false): CheckButton {
  return { action: { kind }, name, ...(isMain ? { isMain } : {}) };
}

function progressText(map: MapFile, progress: CheckProgress | null): string {
  switch (progress?.kind) {
    case 'searching':
    case 'measuring':
      return CHECK_TEXT[progress.kind](stageName(map, progress.stage), progress.stage + 1, progress.stages);
    case 'joining':
    case 'proven':
      return CHECK_TEXT[progress.kind];
    default:
      return CHECK_TEXT.begins;
  }
}

function workBlock({ kind, isOld }: CheckWork): CheckBlock {
  return block(CHECK_TEXT[kind], [isOld ? CHECK_TEXT.oldWork : CHECK_TEXT.goOn], [press('stop', CHECK_TEXT.stop)]);
}

function measureLine(map: MapFile, { stage, hardness, worked, tries }: StageMeasure): HardnessLine {
  return {
    stage: stageName(map, stage),
    label: hardness === null ? NOT_MEASURED : HARDNESS_NAMES[hardness],
    measured: hardness === null ? CHECK_TEXT.notMeasured : CHECK_TEXT.measured(worked, tries),
  };
}

function openBlock({ map, open, player }: CheckView, isFree: boolean): readonly CheckBlock[] {
  if (open === null) return [];
  const { stuck } = open;
  const spent = Math.max(1, Math.round(open.seconds));
  const longer = isFree ? [press('search', CHECK_TEXT.longer, player === null)] : [];
  if (player !== null) return [block(null, [CHECK_TEXT.gaveUpToo(spent)], longer)];
  const isApart = isNotJoined(stuck, stagesOf(map).length + 1);
  const places = isApart ? [block(null, [CHECK_TEXT.notJoined])] : stuck.flatMap(({ stage, from, to }, at) => {
    const name = stageName(map, stage);
    const look: CheckButton = { action: { kind: 'look', at }, name: stuck.length === 1 ? CHECK_TEXT.look : CHECK_TEXT.lookOf(name) };
    const isSomewhere = from !== null || to !== null;
    // A map without stages is one stage, and nobody has to be told that it was in there.
    if (stagesOf(map).length === 0) return isSomewhere ? [block(null, [CHECK_TEXT.stuckInMap], [look])] : [];
    return [block(null, [CHECK_TEXT.stuck(name)], isSomewhere ? [look] : [])];
  });
  return [block(CHECK_TEXT.short.open, [CHECK_TEXT.gaveUp(spent), ...(canMeasure(map) ? [] : [CHECK_TEXT.platforms])]), ...places, block(null, [CHECK_TEXT.note], [...longer, press('play', CHECK_TEXT.tryIt)])];
}

/** Who finished it, and how to see that. */
function doneBlocks({ player, bot, open, canSearch }: CheckView, isFree: boolean): readonly CheckBlock[] {
  const blocks: CheckBlock[] = [];
  if (player !== null) blocks.push(block(CHECK_TEXT.short.player, [CHECK_TEXT.player(seconds(player.seconds))], [press('watch-player', CHECK_TEXT.watchPlayer, true)]));
  if (bot !== null) blocks.push(block(CHECK_TEXT.short.bot, [CHECK_TEXT.bot(seconds(bot.seconds)), CHECK_TEXT.skips], [press('watch-bot', CHECK_TEXT.watchBot, player === null)]));
  else if (player !== null && open === null && canSearch && isFree) blocks.push(block(null, [CHECK_TEXT.askBot], [press('search', CHECK_TEXT.checkToo)]));
  return blocks;
}

function hardnessBlock({ map, player, bot, measures, canSearch }: CheckView, isFree: boolean): readonly CheckBlock[] {
  if (measures !== null) {
    return [block(CHECK_TEXT.hardness, [CHECK_TEXT.rough], isFree ? [press('measure', CHECK_TEXT.measureAgain)] : [], measures.map((measure) => measureLine(map, measure)))];
  }
  if ((player ?? bot) !== null && canSearch && !canMeasure(map)) return [block(null, [CHECK_TEXT.platformsNotMeasured])];
  return (player ?? bot) !== null && canSearch && isFree ? [block(null, [CHECK_TEXT.howHardNote], [press('measure', CHECK_TEXT.howHard)])] : [];
}

type Standing = 'player' | 'bot' | 'open' | 'refused' | 'old' | 'none';
const TONES = { player: 'done', bot: 'done', open: 'open', refused: 'quiet', old: 'quiet', none: 'quiet' } as const satisfies Record<Standing, CheckTone>;

function standingOf({ player, bot, open, refused, isOld }: CheckView): Standing {
  if (player !== null) return 'player';
  if (bot !== null) return 'bot';
  if (open !== null) return 'open';
  if (refused !== null) return 'refused';
  return isOld ? 'old' : 'none';
}

/** What there is to do about a map that nobody has finished yet. */
function startBlocks({ refused }: CheckView, standing: Standing, isFree: boolean): readonly CheckBlock[] {
  if (standing === 'refused') return [block(CHECK_TEXT.short.refused, [refused ?? '', CHECK_TEXT.note])];
  // A check that goes on says all there is to say.
  if (!isFree || (standing !== 'old' && standing !== 'none')) return [];
  const buttons = [press('search', standing === 'old' ? CHECK_TEXT.again : CHECK_TEXT.check, true), press('play', CHECK_TEXT.tryIt)];
  if (standing === 'old') return [block(CHECK_TEXT.old, CHECK_TEXT.oldLines, buttons)];
  return [block(CHECK_TEXT.none, [...CHECK_TEXT.noneLines, CHECK_TEXT.note], buttons)];
}

/** All that is known about a map as words and buttons. Null when there is nothing to say. */
export function describeCheck(view: CheckView): CheckCard | null {
  const { player, canSearch, work, problem } = view;
  if (!canSearch && player === null) return null;
  const isFree = work === null;
  const standing = standingOf(view);
  return {
    short: work === null ? CHECK_TEXT.short[standing] : CHECK_TEXT.short[work.kind],
    tone: work === null ? TONES[standing] : 'quiet',
    problem,
    progress: work === null ? null : progressText(work.map, work.progress),
    blocks: [
      ...(work === null ? [] : [workBlock(work)]),
      ...doneBlocks(view, isFree),
      ...openBlock(view, isFree),
      ...startBlocks(view, standing, isFree),
      ...hardnessBlock(view, isFree),
    ],
  };
}
