import { describe, expect, it } from 'vitest';
import { cycleStats, fft, phaseLag, spectrum, totalVariation } from '../src/sim/analysis/oscillation';
import { RandomState } from '../src/sim/core/random';

const dt = 0.01;
const t = Float64Array.from({ length: 5000 }, (_, i) => i * dt);
const sine = (period: number, phase = 0, amp = 0.4) => Float64Array.from(t, (s) => 0.5 + (amp / 2) * Math.sin((2 * Math.PI * s) / period - 2 * Math.PI * phase));

describe('oscillation analysis', () => {
  it('measures period, amplitude and phase', () => {
    const a = cycleStats(t, sine(7));
    expect(a.period).toBeCloseTo(7, 3);
    expect(a.amplitude).toBeCloseTo(0.4, 3);
    const b = cycleStats(t, sine(7, 0.25));
    expect(phaseLag(a, b)).toBeCloseTo(0.25, 2);
  });

  it('treats a flat signal as not oscillating', () => {
    const s = cycleStats(t, new Float64Array(t.length).fill(0.3));
    expect(s.amplitude).toBe(0);
    expect(Number.isNaN(s.period)).toBe(true);
    expect(totalVariation(t, new Float64Array(t.length).fill(0.3))).toBe(0);
  });

  it('total variation of a sine is 2 * amplitude per period', () => {
    expect(totalVariation(t, sine(5))).toBeCloseTo((2 * 0.4) / 5, 2);
  });

  it('total variation after a transient: the changes from that sample on, plus the one change into it', () => {
    // Flat at 0 up to sample 9, a jump to 5 at sample 10, then a rise of 1 per sample. The measure counts the change
    // into the first sample after the transient as well (the oscillator presets' recorded fitness was measured so),
    // over the span that starts at that sample.
    const tt = Float64Array.from({ length: 21 }, (_, k) => k), x = Float64Array.from({ length: 21 }, (_, k) => (k < 10 ? 0 : 5 + (k - 10)));
    expect(totalVariation(tt, x, 12)).toBe((1 + 8) / 8);
    expect(totalVariation(tt, x, 10)).toBe((5 + 10) / 10);
    expect(totalVariation(tt, x)).toBe(15 / 20);
    expect(totalVariation(tt, x, 20)).toBe(0);
  });

  it('finds the spectral peak', () => {
    const s = spectrum(sine(4), dt);
    expect(Math.abs(s.peakFreq - 0.25)).toBeLessThan(0.03);
  });
});

describe('crossing times', () => {
  it('are interpolated between the two samples that straddle the midpoint, on any time base', () => {
    // A zigzag between 0 and 1 on unevenly spaced times: the upward legs (0,0)-(2,1), (3,0)-(7,1), (8,0)-(10,1) cross
    // 1/2 halfway along, at t = 1, 5 and 9
    const s = cycleStats([0, 2, 3, 7, 8, 10, 11], [0, 1, 0, 1, 0, 1, 0]);
    expect(s.crossings).toEqual([1, 5, 9]);
    expect(s.period).toBe(4);
    expect([s.min, s.max, s.amplitude]).toEqual([0, 1, 1]);
    // An uneven leg: from 0.2 at t = 4 to 1 at t = 5, with the midpoint at 0.5: 3/8 of the way
    expect(cycleStats([0, 4, 5, 6], [1, 0.2, 1, 0]).crossings).toEqual([4.375]);
    // `from` leaves out the samples before it, also for the range
    expect(cycleStats([0, 2, 3, 7, 8, 10, 11], [0, 5, 0, 1, 0, 1, 0], 2).crossings).toEqual([5, 9]);
  });

  it('of a sampled sine are where the sine crosses its mean going up', () => {
    // 0.5 + 0.2 sin(2 pi (t / 7 - 0.1)) crosses 0.5 upward at t = 0.7 + 7k; linear interpolation over a step of 0.01 is
    // off by about (2 pi / 7)^2 * 0.01^3 / 12
    const s = cycleStats(t, sine(7, 0.1));
    expect(s.crossings.length).toBe(8);
    s.crossings.forEach((c, k) => expect(Math.abs(c - (0.7 + 7 * k))).toBeLessThan(1e-6));
    expect(Math.abs(s.period - 7)).toBeLessThan(1e-6);
  });

  it('give the period as the mean of the last five cycles (of all of them when there are fewer)', () => {
    /** A zigzag that crosses 1/2 upward at each of these times: (c - 0.5, 0) to (c + 0.5, 1). */
    const zigzag = (c: number[]) => cycleStats(c.flatMap((v) => [v - 0.5, v + 0.5]), c.flatMap(() => [0, 1]));
    // Two cycles of 4 and 6: mean 5
    expect(zigzag([1, 5, 11]).crossings).toEqual([1, 5, 11]);
    expect(zigzag([1, 5, 11]).period).toBe(5);
    // Seven cycles of 3, 2, 3, 2, 3, 2, 3: the last five are 3, 2, 3, 2, 3, mean 2.6 (all seven: 18 / 7)
    expect(zigzag([1, 4, 6, 9, 11, 14, 16, 19]).period).toBeCloseTo(2.6, 12);
    // Fewer than three crossings: no period
    expect(zigzag([1, 5]).period).toBeNaN();
  });

  it('give a phase lag in [0, 1), and none without a rhythm', () => {
    // From the last crossing of each: by hand, with a period of 2.5
    const stats = (crossings: number[], period = 2.5) => ({ amplitude: 1, min: 0, max: 1, crossings, period });
    expect(phaseLag(stats([0, 3, 10]), stats([1, 11]))).toBeCloseTo(0.4, 12);   // 1 later: 1 / 2.5
    expect(phaseLag(stats([0, 3, 10]), stats([1, 9]))).toBeCloseTo(0.6, 12);    // 1 earlier: -0.4, as 0.6
    expect(phaseLag(stats([0, 3, 10]), stats([1, 13.5]))).toBeCloseTo(0.4, 12); // 3.5 later: 1.4 cycles, as 0.4
    expect(phaseLag(stats([0, 3, 10]), stats([10]))).toBe(0);
    const a = cycleStats(t, sine(7)), b = cycleStats(t, sine(7, 0.75));
    expect(phaseLag(a, b)).toBeCloseTo(0.75, 4);
    expect(phaseLag(b, a)).toBeCloseTo(0.25, 4);
    const flat = cycleStats(t, new Float64Array(t.length).fill(0.3));
    expect(phaseLag(flat, a)).toBeNaN();
    expect(phaseLag(a, flat)).toBeNaN();
  });
});

describe('fft', () => {
  /** The transform by its definition: X[k] = sum_n x[n] e^(-2 pi i k n / N). */
  const dft = (re: ArrayLike<number>, im: ArrayLike<number>) => {
    const n = re.length, or = new Float64Array(n), oi = new Float64Array(n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
      const a = (-2 * Math.PI * k * j) / n;
      or[k] += re[j] * Math.cos(a) - im[j] * Math.sin(a);
      oi[k] += re[j] * Math.sin(a) + im[j] * Math.cos(a);
    }
    return [or, oi];
  };

  it('transforms an impulse, a constant and one complex exponential as the definition says', () => {
    // An impulse at n = 0: every bin 1
    let re = Float64Array.from([1, 0, 0, 0, 0, 0, 0, 0]), im = new Float64Array(8);
    fft(re, im);
    expect(Array.from(re)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(Array.from(im)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    // An impulse at n = 1: X[k] = e^(-2 pi i k / 8)
    re = Float64Array.from([0, 1, 0, 0, 0, 0, 0, 0]); im = new Float64Array(8);
    fft(re, im);
    for (let k = 0; k < 8; k++) { expect(re[k]).toBeCloseTo(Math.cos((Math.PI * k) / 4), 14); expect(im[k]).toBeCloseTo(-Math.sin((Math.PI * k) / 4), 14); }
    // A constant: all of it in bin 0
    re = new Float64Array(8).fill(3); im = new Float64Array(8);
    fft(re, im);
    expect(re[0]).toBeCloseTo(24, 13);
    for (let k = 1; k < 8; k++) expect(Math.hypot(re[k], im[k])).toBeLessThan(1e-13);
    // e^(2 pi i 3 n / 8): all of it in bin 3
    re = Float64Array.from({ length: 8 }, (_, n) => Math.cos((2 * Math.PI * 3 * n) / 8)); im = Float64Array.from({ length: 8 }, (_, n) => Math.sin((2 * Math.PI * 3 * n) / 8));
    fft(re, im);
    for (let k = 0; k < 8; k++) expect(Math.hypot(re[k] - (k === 3 ? 8 : 0), im[k])).toBeLessThan(1e-13);
  });

  it('agrees with the direct sum on random complex data of length 2 to 64, and keeps the energy (Parseval)', () => {
    const rs = new RandomState(11);
    for (const n of [2, 4, 16, 64]) {
      const re = Float64Array.from({ length: n }, () => rs.uniformRandom(-1, 1)), im = Float64Array.from({ length: n }, () => rs.uniformRandom(-1, 1));
      const [er, ei] = dft(re, im);
      let energy = 0;
      for (let k = 0; k < n; k++) energy += re[k] ** 2 + im[k] ** 2;
      fft(re, im);
      let out = 0;
      for (let k = 0; k < n; k++) { expect(Math.abs(re[k] - er[k])).toBeLessThan(1e-12); expect(Math.abs(im[k] - ei[k])).toBeLessThan(1e-12); out += re[k] ** 2 + im[k] ** 2; }
      expect(out / n).toBeCloseTo(energy, 11);
    }
  });
});

describe('spectrum', () => {
  it('puts a sine of a whole number of cycles in its bin, with half its amplitude after the Hann window', () => {
    // 4096 samples of 0.01: bin k is k / 40.96 Hz. A sine at bin 16 (0.390625 Hz) of amplitude 0.2 on a mean of 0.5:
    // the mean is removed, and the Hann window passes half the amplitude of a sine at a bin centre.
    const n = 4096, f = 16 / (n * dt);
    const x = Float64Array.from({ length: n }, (_, i) => 0.5 + 0.2 * Math.sin(2 * Math.PI * f * i * dt));
    const s = spectrum(x, dt);
    expect(s.freq.length).toBe(n / 2);
    expect(s.freq[16]).toBeCloseTo(0.390625, 12);
    expect(s.peakFreq).toBe(s.freq[16]);
    expect(s.mag[16]).toBeCloseTo(0.1, 3);
    // The window spreads it into the two neighbouring bins at half that again, and nowhere else
    expect(s.mag[15]).toBeCloseTo(0.05, 3);
    expect(s.mag[17]).toBeCloseTo(0.05, 3);
    expect(s.mag[0]).toBeLessThan(1e-3);
    expect(Math.max(...Array.from(s.mag).filter((_, k) => Math.abs(k - 16) > 2))).toBeLessThan(1e-3);
  });

  it('keeps frequencies in Hz when a long series is thinned, and when it starts late', () => {
    // 16384 samples thinned to every fourth: the same 4096-point transform with a spacing of 0.04
    const n = 16384, f = 0.5;
    const x = Float64Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * f * i * dt));
    const thin = spectrum(x, dt, 0, 4096);
    expect(thin.freq.length).toBe(2048);
    expect(thin.freq[1]).toBeCloseTo(1 / (4096 * 0.04), 12);
    expect(Math.abs(thin.peakFreq - f)).toBeLessThan(1 / (4096 * 0.04));
    const late = spectrum(x, dt, n - 4096);
    expect(late.freq.length).toBe(2048);
    expect(Math.abs(late.peakFreq - f)).toBeLessThan(1 / (4096 * dt));
  });
});
