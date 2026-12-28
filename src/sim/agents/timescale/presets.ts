// Perceptual crossing pairs evolved by this site for the timescale explorable (scripts/evolve-timescale.ts: the authors'
// task and fitness, this site's hill-climbing search at step 0.1; scored again here at the model's step of 0.01).
// Each is one genome; both agents of a pair are copies of it.

export interface TsPreset { name: string; seed: number; fitness: number; genes: number[] }

export const TS_PRESETS: TsPreset[] = [
  { name: 'the pair', seed: 1029, fitness: 0.99708, genes: [-0.91367, 0.9463, -0.79818, 0.25765, -0.04826, -0.80462, -0.99572, 0.81806, 0.45758, -0.72886, -0.25771, 0.5435, -0.57356, 0.64758, 0.64859, -0.41516, -0.95509, 0.56153] },
  { name: 'a second pair', seed: 1005, fitness: 0.99179, genes: [-0.8144, -0.23855, -0.84381, 0.54485, -0.56922, -0.71433, -0.32137, 0.88881, 0.13546, 0.13961, -0.62485, 1, -0.92242, 0.00421, 0.7476, -0.57137, -0.05557, 0.3648] },
];
