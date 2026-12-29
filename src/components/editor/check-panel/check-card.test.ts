import { expect, it } from 'vitest';
import type { CheckView } from '../../../lib/editor/person-check.types';
import { emptyMap } from '../../../lib/map-file/empty-map';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { describeCheck, stageName } from './check-card';
import { CHECK_TEXT } from './check-panel.config';
import type { CheckCard } from './check-panel.types';

const MAP = emptyMap('bhop');
const STAGED: MapFile = {
  ...MAP,
  zones: [...MAP.zones, { id: 'two', type: 'stage', name: 'The bend', min: [-64, 0, -376], max: [64, 96, -248], spawn: { at: [0, 0, -312], yaw: 0 } }],
};
const PLAYER = { text: 'player', seconds: 3.4 };
const BOT = { text: 'bot', seconds: 2 };
const OPEN = { stuck: [{ stage: 1, from: [0, 0, 0], to: [0, 0, -300] }], seconds: 60 } as const;

function cardOf(more: Partial<CheckView>): CheckCard {
  const card = describeCheck(viewOf(more));
  if (card === null) throw new Error('It says nothing.');
  return card;
}

function viewOf(more: Partial<CheckView>): CheckView {
  return { map: STAGED, canSearch: true, player: null, bot: null, open: null, refused: null, measures: null, tries: 0, isOld: false, work: null, problem: null, ...more };
}

function textOf({ blocks, progress, problem }: CheckCard): string {
  return [progress, problem, ...blocks.flatMap(({ title, lines, stages }) => [title, ...lines, ...stages.flatMap((stage) => Object.values(stage))])].filter((line) => line !== null).join('\n');
}

const actionsOf = ({ blocks }: CheckCard): string[] => blocks.flatMap(({ buttons }) => buttons.map(({ action }) => action.kind));

it('counts stages as people do and calls them by their name', () => {
  expect([0, 1, 2].map((index) => stageName(STAGED, index))).toEqual(['Stage 1', 'Stage 2: The bend', 'Stage 3']);
  expect(stageName(MAP, 0)).toBe(CHECK_TEXT.wholeMap);
});

it('says nothing without an engine until a player finished', () => {
  expect(describeCheck(viewOf({ canSearch: false }))).toBeNull();
  expect(describeCheck(viewOf({ canSearch: false, isOld: true }))).toBeNull();
  const card = cardOf({ canSearch: false, player: PLAYER });
  expect(card).toMatchObject({ short: 'Done by a player', tone: 'done' });
  expect(actionsOf(card)).toEqual(['watch-player']);
});

it('offers to check a map that nobody has finished', () => {
  const card = cardOf({});
  expect(card).toMatchObject({ short: 'Not checked', tone: 'quiet' });
  expect(actionsOf(card)).toEqual(['search', 'play']);
});

it('says who has done it', () => {
  const bot = cardOf({ bot: BOT });
  expect(bot).toMatchObject({ short: 'Done by the bot', tone: 'done' });
  expect(textOf(bot)).toContain('2.00 s, with no more than a person can do');
  expect(textOf(bot)).toContain('a skip you did not mean');
  expect(actionsOf(bot)).toEqual(['watch-bot', 'measure']);
  const both = cardOf({ bot: BOT, player: PLAYER });
  expect(both.short).toBe('Done by a player');
  expect(actionsOf(both)).toEqual(['watch-player', 'watch-bot', 'measure']);
  expect(actionsOf(cardOf({ player: PLAYER }))).toEqual(['watch-player', 'search', 'measure']);
});

it('says when only the run through all stages is missing', () => {
  const text = textOf(cardOf({ open: { stuck: [0, 1].map((stage) => ({ stage, from: null, to: null })), seconds: 60 } }));
  expect(text).toContain(CHECK_TEXT.notJoined);
  expect(text).not.toContain('It got stuck here');
});

it('says where it got stuck and that this is no proof', () => {
  const card = cardOf({ open: OPEN });
  expect(card).toMatchObject({ short: 'No way found', tone: 'open' });
  expect(textOf(card)).toContain('Stage 2: The bend');
  expect(textOf(card)).toContain('searched for 60 seconds');
  expect(textOf(card)).toContain('does not mean that it can not be done');
  expect(actionsOf(card)).toEqual(['look', 'search', 'play']);
  // Nowhere to look, when nobody knows where it was.
  expect(actionsOf(cardOf({ open: { stuck: [{ stage: 0, from: null, to: null }], seconds: 1 } }))).toEqual(['search', 'play']);
  // Without stages there is no name to give.
  const plain = textOf(cardOf({ map: MAP, open: { ...OPEN, seconds: 0.2 } }));
  expect(plain).toContain('The picture shows how far it got.');
  expect(plain).toContain('searched for 1 second and');
  // Somebody did it, so what the bot could not do matters less.
  expect(cardOf({ open: OPEN, player: PLAYER })).toMatchObject({ short: 'Done by a player', tone: 'done' });
});

it('says that the map changed', () => {
  const card = cardOf({ isOld: true });
  expect(card.short).toBe('The map changed');
  expect(textOf(card)).toContain('The map changed since');
  expect(actionsOf(card)).toEqual(['search', 'play']);
});

it('says what it does while it works, and offers nothing but to stop', () => {
  const work = { kind: 'search', begun: 0, isOld: false, map: STAGED, progress: { kind: 'searching', stage: 1, stages: 2, found: 0 } } as const;
  const card = cardOf({ work });
  expect(card).toMatchObject({ short: 'Checking', progress: 'Looking for a way through Stage 2: The bend. That is 2 of 2.' });
  expect(actionsOf(card)).toEqual(['stop']);
  expect(cardOf({ work: { ...work, progress: null } }).progress).toBe(CHECK_TEXT.begins);
  expect(textOf(cardOf({ work: { ...work, isOld: true } }))).toContain('about the map from before');
  expect(actionsOf(cardOf({ isOld: true, work: { ...work, isOld: true } }))).toEqual(['stop']);
  const measuring = cardOf({ bot: BOT, work: { ...work, kind: 'measure', progress: { kind: 'measuring', stage: 0, stages: 2 } } });
  expect(measuring).toMatchObject({ short: 'Measuring', progress: 'Playing Stage 1 again and again. That is 1 of 2.' });
  expect(actionsOf(measuring)).toEqual(['stop', 'watch-bot']);
});

it('says how hard each stage is and what was measured, and makes nothing up', () => {
  const card = cardOf({ bot: BOT, measures: [{ stage: 0, hardness: 'easy', worked: 43, tries: 50 }, { stage: 1, hardness: null, worked: 0, tries: 0 }] });
  const { stages = [], lines = [] } = card.blocks.at(-1) ?? {};
  expect(stages).toEqual([
    { stage: 'Stage 1', label: 'Easy', measured: 'The bot got through in 43 of 50 tries with the mistakes of a person.' },
    { stage: 'Stage 2: The bend', label: 'Not measured', measured: 'This stage could not be measured.' },
  ]);
  expect(lines).toEqual([CHECK_TEXT.rough]);
});

it('says what the bot can not judge about moving platforms', () => {
  const map: MapFile = { ...MAP, parts: [...MAP.parts, { id: 'lift', type: 'platform', min: [0, 0, 0], max: [64, 16, 64], travel: [0, 64, 0], seconds: 1 }] };
  expect(textOf(cardOf({ map, open: OPEN }))).toContain(CHECK_TEXT.platforms);
  expect(textOf(cardOf({ open: OPEN }))).not.toContain(CHECK_TEXT.platforms);
  const done = cardOf({ map, bot: BOT });
  expect(actionsOf(done)).toEqual(['watch-bot']);
  expect(textOf(done)).toContain(CHECK_TEXT.platformsNotMeasured);
});

it('passes on why there is nothing to check, and what went wrong', () => {
  const card = cardOf({ refused: 'There is no finish.' });
  expect(card.short).toBe('Nothing to check');
  expect(textOf(card)).toContain('There is no finish.');
  expect(cardOf({ problem: 'Broken.' }).problem).toBe('Broken.');
});

it('never claims too much', () => {
  const all = [cardOf({}), cardOf({ open: OPEN }), cardOf({ isOld: true }), cardOf({ bot: BOT, player: PLAYER })].map(textOf).join('\n');
  expect(all).not.toMatch(/impossible|verified|guarante|\u2014|[\u2018-\u201D]/i);
});
