import { describe, expect, it } from 'vitest';
import { emptyMap } from '../../../lib/map-file/empty-map';
import { canSend, isUpdate, noteOnRuns, notesOnMap, standingText, stepsFor } from './publish-card';
import { PUBLISH_TEXT, STEP_TEXT } from './publish-panel.config';

const MAP = emptyMap('bhop');
const RUN = { text: '', seconds: 9 };

describe('what a map lacks', () => {
  it('is nothing for a new one from the editor', () => {
    const notes = notesOnMap(MAP);
    expect(notes.map(({ tone }) => tone)).toEqual(['good', 'good', 'good']);
    expect(canSend(notes, { kind: 'new', others: [] })).toBe(true);
  });

  it('keeps it from being sent without a start or a finish', () => {
    const notes = notesOnMap({ ...MAP, zones: [] });
    expect(notes.flatMap(({ actions }) => actions.map(({ action }) => action))).toEqual(['draw-start', 'draw-finish']);
    expect(canSend(notes, { kind: 'new', others: [] })).toBe(false);
  });

  it('does not keep it from being sent with a warning', () => {
    const notes = notesOnMap({ ...MAP, spawn: { ...MAP.spawn, at: [0, 5000, 0] } });
    expect(notes.at(-1)).toMatchObject({ tone: 'advice', text: PUBLISH_TEXT.warnings(1) });
    expect(canSend(notes, null)).toBe(true);
  });

  it('is what the check of the maps repository says about solids in one place', () => {
    const [part] = MAP.parts;
    if (part?.type !== 'block') throw new Error('The first part is no block.');
    const parts = Array.from({ length: 1001 }, (_, index) => ({ ...part, id: `b-${index}` }));
    expect(notesOnMap({ ...MAP, parts }).filter(({ tone }) => tone === 'bad')).toHaveLength(1);
  });

  it('is only advice when nobody finished it', () => {
    expect(noteOnRuns(null).tone).toBe('wait');
    expect(noteOnRuns({ player: RUN, bot: null, canSearch: true })).toMatchObject({ tone: 'good', actions: [] });
    expect(noteOnRuns({ player: null, bot: RUN, canSearch: true }).actions.map(({ action }) => action)).toEqual(['play']);
    expect(noteOnRuns({ player: null, bot: null, canSearch: true }).actions.map(({ action }) => action)).toEqual(['play', 'check']);
    expect(noteOnRuns({ player: null, bot: null, canSearch: false }).actions.map(({ action }) => action)).toEqual(['play']);
  });
});

describe('the state of a map on GitHub', () => {
  it('says what an update does to the board', () => {
    const there = { version: 2, runs: 1, isListed: true };
    expect(standingText({ kind: 'plays', ...there })).toBe(`Published as version 2. ${PUBLISH_TEXT.plays} 1 run on the old one will no longer count.`);
    expect(standingText({ kind: 'looks', ...there })).toBe(`Published as version 2. ${PUBLISH_TEXT.looks}`);
    expect(standingText({ kind: 'same', version: null, runs: 0, isListed: false })).toContain(PUBLISH_TEXT.onItsWay);
  });

  it('decides between a new file and an update, and stops what is of no use', () => {
    const there = { version: 1, runs: 0, isListed: true };
    expect(isUpdate({ kind: 'offline' })).toBe(false);
    expect(canSend([], { kind: 'offline' })).toBe(true);
    expect(isUpdate({ kind: 'plays', ...there })).toBe(true);
    expect(isUpdate({ kind: 'broken' })).toBe(true);
    expect(canSend([], { kind: 'same', ...there })).toBe(false);
    expect(canSend([], { kind: 'taken', by: 'a/b' })).toBe(false);
  });
});

it('gives the steps in the order in which GitHub asks for them', () => {
  const page = { way: 'new', address: '', hasFile: true } as const;
  expect(stepsFor(page, true, false)).toEqual([STEP_TEXT.fork, STEP_TEXT.filled, STEP_TEXT.propose, STEP_TEXT.request]);
  expect(stepsFor(page, false, false)[1]).toBe(STEP_TEXT.filledOnly);
  expect(stepsFor({ ...page, hasFile: false }, true, false)[1]).toBe(STEP_TEXT.paste);
  expect(stepsFor({ ...page, way: 'update', hasFile: false }, true, true)[1]).toContain('Cmd A');
});
