import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { correctAction, drawTrials, play, score, strategyScores, type Trial } from '../src/sim/analysis/edibility';

const get = (w: { up: number; change: number }, id: string) => strategyScores(w, 24, 3000, 7).find((s) => s.id === id)!.score;

describe('the food edibility task (Phattanasri, Chiel & Beer 2007)', () => {
  it('in A the ▲ food is edible and in B the ▼ food', () => {
    expect(correctAction('up', 'A')).toBe('open');
    expect(correctAction('down', 'A')).toBe('closed');
    expect(correctAction('up', 'B')).toBe('closed');
    expect(correctAction('down', 'B')).toBe('open');
  });

  it('association is wrong only on the trials that are not counted', () => {
    const rs = new RandomState(3);
    for (let i = 0; i < 200; i++) {
      const t = drawTrials(rs, { up: 0.5, change: 0.3 }, 24);
      for (const v of [0, 1] as const) {
        const a = play('associative', v, t);
        t.forEach((tr, k) => { if (k > 0 && !tr.free) expect(a[k]).toBe(correctAction(tr.smell, tr.env)); });
        expect(score(t, a)).toBe(1);
      }
    }
  });

  it('on fully random sequences no other strategy does better than 50%, as the paper says', () => {
    const w = { up: 0.5, change: 0.5 };
    for (const id of ['fixedAction', 'fixedResponse', 'lawOfEffect']) expect(Math.abs(get(w, id) - 0.5)).toBeLessThan(0.03);
    expect(get(w, 'associative')).toBe(1);
  });

  it('each strategy that learns nothing about smells has a world where it looks good', () => {
    // One food and a steady environment: a fixed action. A steady environment: a fixed response.
    expect(get({ up: 0.9, change: 0.5 }, 'fixedAction')).toBeLessThan(0.55);
    expect(get({ up: 0.9, change: 0 }, 'fixedAction')).toBeGreaterThan(0.85);
    expect(get({ up: 0.5, change: 0.01 }, 'fixedResponse')).toBeGreaterThan(0.85);
    // Mostly one food: the law of effect, however often the environment changes
    expect(get({ up: 0.9, change: 0.5 }, 'lawOfEffect')).toBeGreaterThan(0.8);
    expect(Math.abs(get({ up: 0.9, change: 0.5 }, 'lawOfEffect') - get({ up: 0.9, change: 0.01 }, 'lawOfEffect'))).toBeLessThan(0.01);
  });

  it("the page's goal: near 50% ▲ and frequent changes, only association beats 60%", () => {
    for (const up of [0.35, 0.5, 0.65]) for (const change of [0.15, 0.35, 0.5, 0.65]) {
      for (const id of ['fixedAction', 'fixedResponse', 'lawOfEffect']) expect(get({ up, change }, id)).toBeLessThanOrEqual(0.6);
    }
    // The starting world has every one of them above 60%
    for (const id of ['fixedAction', 'fixedResponse', 'lawOfEffect']) expect(get({ up: 0.8, change: 0.02 }, id)).toBeGreaterThan(0.6);
  });

  it('the first trial and the first after a change are not counted', () => {
    const t: Trial[] = [{ smell: 'up', env: 'B', free: true }, { smell: 'up', env: 'B', free: false }];
    expect(score(t, ['open', 'closed'])).toBe(1);
  });
});
