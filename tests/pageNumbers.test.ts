// Numbers quoted in the site's text about its labs, measured again here so that the text cannot drift from the code.

import { describe, expect, it } from 'vitest';
import { attentionAgent, attentionAssumptions, attentionPerformance, randomAttentionTrials } from '../src/sim/agents/minimal/attention';
import { labs } from '../src/ui/labs/catalog';

describe('the selective-attention lab', () => {
  const s = attentionAgent.defaultParams();

  it("the Labs page and the lab's own notes quote the preset's score on the page's 300 random trials", () => {
    // The set the lab's summary uses (jobs.ts, attention.summary): 300 trials, seed 2004
    const shown = attentionPerformance(s, randomAttentionTrials(300, 2004), s.dt);
    expect(shown).toBeCloseTo(0.902, 3);
    const lab = labs.find((l) => l.id === 'attention')!;
    expect(lab.reproduces).toContain(`${(shown * 100).toFixed(1)}%`);
    expect(attentionAssumptions.join(' ')).toContain(`${(shown * 100).toFixed(1)}% on this page's 300 trials`);
  });

  it('on 5,000 other random trials the preset scores 91.8%, as the notes say', () => {
    expect(attentionPerformance(s, randomAttentionTrials(5000, 7), s.dt)).toBeCloseTo(0.918, 3);
    expect(attentionAssumptions.join(' ')).toContain('91.8% on 5,000 others');
  }, 60_000);
});
