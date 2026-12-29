import { describe, expect, it } from 'vitest';
import { keepStages, noStages, stagesOf } from './best-stages';
import { defaultSaved, parseSaved } from './storage';

describe('the best time for each stage', () => {
  it('keeps the faster one of each', () => {
    const { pro } = noStages();
    expect(keepStages(pro, 'map', [100, 200, null])).toBe(true);
    expect(keepStages(pro, 'map', [110, 190, null])).toBe(true);
    expect(keepStages(pro, 'map', [100, 190, null])).toBe(false);
    expect(stagesOf(pro, 'map', 3)).toEqual([100, 190, null]);
    expect(stagesOf(pro, 'constructor', 2)).toEqual([null, null]);
  });

  it('comes with storage from before it was there, and is empty then', () => {
    const { stages: _, ...old } = { ...defaultSaved(), pro: { map: 12 } };
    expect(parseSaved(JSON.stringify(old))).toMatchObject({ pro: { map: 12 }, stages: { pro: {}, tp: {} } });
  });

  it('drops what can not be a time, and keeps the scores beside it', () => {
    const { pro, stages } = parseSaved('{"pro":{"map":12},"stages":{"pro":{"map":[5,-1,"x",2.5,9],"other":7},"tp":3}}');
    expect(pro).toEqual({ map: 12 });
    expect(stages).toEqual({ pro: { map: [5, null, null, null, 9] }, tp: {} });
    expect(parseSaved('{"stages":7}').stages).toEqual({ pro: {}, tp: {} });
  });
});
