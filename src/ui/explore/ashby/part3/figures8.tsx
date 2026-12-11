// Figures for chapter 8 of the Design for a Brain walkthrough: the Homeostat with its connections set by hand, Ashby's
// first experiment on it (a reversal made by hand met by one made by the uniselector, Figure 8/4/1), and all four
// units to experiment with.

import { useEffect, useRef, useState } from 'react';
import { CRITICAL, fourUnits, Homeostat, POSITIONS, SELF, TRAVEL, twoUnitLoop, twoUnitsByHand } from '../../../../sim/analysis/ashby3';
import { useCanvas } from '../../../hooks/useCanvas';
import { neuronColor, useTheme } from '../../../theme';
import { Figure, Scrub } from '../../widgets';
import { drawNeedles, needleHeight, drawRecord } from '../homeostatDraw';
import { useLiveMachine } from '../useLiveMachine';

interface HView { x: number[]; pos: number[]; a: number[][]; stable: boolean; inside: boolean; marks: { t: number; unit: number }[]; n: number; last: number }
const hView = (m: Homeostat): HView => ({
  x: Array.from(m.x), pos: [...m.pos], a: m.matrix(), stable: m.stable(), inside: m.inside(), marks: m.marks.slice(-80), n: m.marks.length, last: m.marks.at(-1)?.t ?? 0,
});
const hChannels = (m: Homeostat) => Array.from(m.x);
const push = (m: Homeostat, i: number, by = 0.5) => { m.x[i] = Math.max(-TRAVEL, Math.min(TRAVEL, m.x[i] + (m.x[i] > 0.2 ? -by : by))); };
const signed = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
const atEnd = (x: number[]) => x.some((v) => Math.abs(v) >= TRAVEL - 1e-6);
const LABELS = ['1', '2', '3', '4'];

// ------------------------------------------------------------------ 1. two units set by hand (S. 8/2)

const HAND_START = { a12: -0.8, a21: 0.8 };
const firstByHand = () => new Homeostat(twoUnitsByHand(HAND_START.a12, HAND_START.a21));

export function HandFigure({ onSeen }: { onSeen?: (v: 'returned' | 'runaway') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [a12, setA12] = useState(HAND_START.a12);
  const [a21, setA21] = useState(HAND_START.a21);
  const live = useLiveMachine({ make: firstByHand, view: hView, channels: hChannels, box, speed: 2, window: 30 });
  const v = live.view, colors = [neuronColor(theme, 1), neuronColor(theme, 2)];
  const pushedAt = useRef<number | null>(null);
  const centred = Math.max(Math.abs(v.x[0]), Math.abs(v.x[1])) < 0.05, ran = atEnd(v.x);
  useEffect(() => {
    if (ran) { onSeen?.('runaway'); pushedAt.current = null; }
    else if (centred && v.stable && pushedAt.current !== null && live.time - pushedAt.current > 1) { onSeen?.('returned'); pushedAt.current = null; }
  }, [ran, centred, v.stable, live.time, onSeen]);
  const { boxRef: needleBox, canvasRef: needleCanvas } = useCanvas(170, (ctx, w, h) => drawNeedles(ctx, theme, w, h, v.x, colors, ['unit 1', 'unit 2']), [v.x[0], v.x[1], theme]);
  const { boxRef: recBox, canvasRef: recCanvas } = useCanvas(210, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawRecord(ctx, theme, w, h, [t1 - live.window, t1], [0, 1].map((i) => ({ label: LABELS[i], color: colors[i], t: hst.t, v: hst.s[i] })), null, []);
  }, [live.time, live.hist, theme]);
  const set = (i: number, j: number, val: number) => { live.act((m) => { m.hand[i][j] = val; }); live.setPlaying(true); };
  return (
    <Figure wide caption={<>
      Effect of unit 2 on unit 1: <Scrub value={a12} onChange={(x) => { setA12(x); set(0, 1, x); }} min={-1} max={1} step={0.05} digits={2} color={colors[0]} label="effect of unit 2 on unit 1" />.
      Effect of unit 1 on unit 2: <Scrub value={a21} onChange={(x) => { setA21(x); set(1, 0, x); }} min={-1} max={1} step={0.05} digits={2} color={colors[1]} label="effect of unit 1 on unit 2" />.{' '}
      <button className="btn small" onClick={() => { pushedAt.current = live.time; live.act((m) => push(m, 0)); live.setPlaying(true); }}>Push needle 1</button>{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        With these settings the field is <b>{v.stable ? 'stable' : 'unstable'}</b>.
        {ran ? ' A needle is against the end of its trough: a runaway.' : centred ? ' Both needles are at the centre.' : ''}
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The two needles</h3>
          <div ref={needleBox} className="canvas-box"><canvas ref={needleCanvas} role="img" aria-label={`Two needles: unit 1 at ${(v.x[0] * 57.3).toFixed(0)} degrees from the centre, unit 2 at ${(v.x[1] * 57.3).toFixed(0)} degrees`} /></div>
          <p className="xp-panel-caption"><span>Each needle swings along its trough. The dotted marks are 45° either side of the centre.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Their positions against time</h3>
          <div ref={recBox} className="canvas-box"><canvas ref={recCanvas} role="img" aria-label="The positions of the two needles against time, one row for each unit, with dotted lines at 45 degrees either side of the centre" /></div>
          <p className="xp-panel-caption"><span>One row for each needle, as on Ashby's records: up is one way along the trough, down the other.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. a reversal met by a reversal (S. 8/4, Figure 8/4/1)

const LOOP_SEED = 6;
const firstLoop = () => new Homeostat(twoUnitLoop(LOOP_SEED));

export function ReversalFigure({ onSeen }: { onSeen?: (v: 'pushed' | 'adapted' | 'compared') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveMachine({ make: firstLoop, view: hView, channels: hChannels, box, speed: 2, window: 60 });
  const v = live.view, colors = [neuronColor(theme, 1), neuronColor(theme, 2)];
  const [events, setEvents] = useState<{ t: number; label: string }[]>([]);
  // What the reader has done, for the goals: reversals made, and whether a push came after the machine had adapted
  const done = useRef({ reversals: 0, reversedAt: 0, adapted: false });
  const settled = v.stable && v.inside && Math.max(Math.abs(v.x[0]), Math.abs(v.x[1])) < 0.12;
  useEffect(() => {
    const d = done.current;
    if (d.reversals > 0 && settled && v.last > d.reversedAt && live.time - v.last > 4) { d.adapted = true; onSeen?.('adapted'); }
  }, [settled, v.last, live.time, onSeen]);
  const { boxRef: needleBox, canvasRef: needleCanvas } = useCanvas(170, (ctx, w, h) => drawNeedles(ctx, theme, w, h, v.x, colors, ['unit 1', 'unit 2']), [v.x[0], v.x[1], theme]);
  const marks = v.marks;
  const { boxRef: recBox, canvasRef: recCanvas } = useCanvas(240, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawRecord(ctx, theme, w, h, [t1 - live.window, t1], [0, 1].map((i) => ({ label: LABELS[i], color: colors[i], t: hst.t, v: hst.s[i] })),
      marks.map((k) => ({ t: k.t, color: colors[k.unit] })), events);
  }, [live.time, live.hist, marks, events, theme]);
  const note = (letter: string) => setEvents((e) => [...e.slice(-11), { t: live.time, label: `${letter}${e.filter((x) => x.label[0] === letter).length + 1}` }]);
  const doPush = () => {
    if (settled) onSeen?.(done.current.adapted ? 'compared' : 'pushed');
    note('D'); live.act((m) => push(m, 1)); live.setPlaying(true);
  };
  const reverse = () => { done.current.reversals += 1; done.current.reversedAt = live.time; done.current.adapted = false; note('R'); live.act((m) => { m.hand[1][0] *= -1; }); live.setPlaying(true); };
  const byHand = v.a[1][0], byUni = v.a[0][1];
  return (
    <Figure wide caption={<>
      <button className="btn small" onClick={doPush}>Push needle 2 (D)</button>{' '}
      <button className="btn small" onClick={reverse}>Reverse the commutator by hand (R)</button>{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Unit 1 acts on unit 2 through the commutator, set by hand: <b className="num">{signed(byHand)}</b>. Unit 2 acts on unit 1 through unit 1's
        uniselector, now at position {v.pos[0] + 1} of {POSITIONS}: <b className="num">{signed(byUni)}</b>, so a push that sends needle 2 one way
        sends needle 1 <b>{byUni > 0 ? 'the same way' : 'the opposite way'}</b>. The field is <b>{v.stable ? 'stable' : 'unstable'}</b>.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The two needles</h3>
          <div ref={needleBox} className="canvas-box"><canvas ref={needleCanvas} role="img" aria-label={`Two needles: unit 1 at ${(v.x[0] * 57.3).toFixed(0)} degrees from the centre, unit 2 at ${(v.x[1] * 57.3).toFixed(0)} degrees`} /></div>
          <p className="xp-panel-caption"><span>Only unit 1 has a connection under its uniselector, so only needle 1 passing a dotted mark can cause a change.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">The record</h3>
          <div ref={recBox} className="canvas-box"><canvas ref={recCanvas} role="img" aria-label={`A record of the two needles against time, with ${v.n} marks on the line U for moves of unit 1's uniselector`} /></div>
          <p className="xp-panel-caption"><span>D marks each push and R each reversal. Each stroke on the line U is one move of unit 1's uniselector.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. all four units (S. 8/2, 8/3, 8/5, 8/11, 9/14)

const MACHINE_SEED = 4;
const firstMachine = () => new Homeostat(fourUnits(MACHINE_SEED));

export function MachineFigure({ onSeen }: { onSeen?: (v: 'found' | 'pushed' | 'readapted' | 'insoluble') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const seed = useRef(MACHINE_SEED);
  const live = useLiveMachine({ make: firstMachine, view: hView, channels: hChannels, box, speed: 2, window: 60 });
  const v = live.view, colors = [1, 2, 3, 4].map((i) => neuronColor(theme, i));
  const [self, setSelf] = useState(SELF);
  const [turned, setTurned] = useState(false);
  const [jammed, setJammed] = useState(false);
  const [events, setEvents] = useState<{ t: number; label: string }[]>([]);
  const done = useRef({ found: false, pushedAt: null as number | null, pushMarks: 0, turnedAt: null as number | null, jamMarks: null as number | null });
  const settled = v.stable && v.inside && live.time - v.last > 8 && Math.max(...v.x.map(Math.abs)) < 0.2;
  useEffect(() => {
    const d = done.current;
    if (settled && !jammed) {
      if (v.n > 0) { d.found = true; onSeen?.('found'); }
      if (d.pushedAt !== null && live.time - d.pushedAt > 6 && v.n === d.pushMarks) { onSeen?.('pushed'); d.pushedAt = null; }
      if (d.turnedAt !== null && live.time - d.turnedAt > 8) { onSeen?.('readapted'); d.turnedAt = null; }
    }
    if (jammed && d.jamMarks !== null && v.n - d.jamMarks >= 6) onSeen?.('insoluble');
  }, [settled, jammed, v.n, live.time, onSeen]);
  const { boxRef: needleBox, canvasRef: needleCanvas } = useCanvas((w) => needleHeight(4, w), (ctx, w, h) => drawNeedles(ctx, theme, w, h, v.x, colors, LABELS), [v.x[0], v.x[1], v.x[2], v.x[3], theme]);
  const marks = v.marks;
  const { boxRef: recBox, canvasRef: recCanvas } = useCanvas(330, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawRecord(ctx, theme, w, h, [t1 - live.window, t1], [0, 1, 2, 3].map((i) => ({ label: LABELS[i], color: colors[i], t: hst.t, v: hst.s[i] })),
      marks.map((k) => ({ t: k.t, color: colors[k.unit] })), events);
  }, [live.time, live.hist, marks, events, theme]);
  const note = (label: string) => setEvents((e) => [...e.slice(-11), { t: live.time, label }]);
  const doPush = (i: number) => { if (settled) { done.current.pushedAt = live.time; done.current.pushMarks = v.n; } note('D'); live.act((m) => push(m, i, 0.3)); live.setPlaying(true); };
  const turn = () => { const t = !turned; setTurned(t); if (done.current.found) done.current.turnedAt = live.time; note('R'); live.act((m) => { m.polarity[0] = t ? -1 : 1; }); live.setPlaying(true); };
  const jam = () => { const j = !jammed; setJammed(j); done.current.jamMarks = j ? v.n : null; note(j ? 'H' : 'F'); live.act((m) => { m.held[3] = j ? TRAVEL : null; }); live.setPlaying(true); };
  const changeSelf = (s: number) => { setSelf(s); live.act((m) => { for (let i = 0; i < m.n; i++) m.hand[i][i] = s; }); live.setPlaying(true); };
  const restart = () => {
    seed.current += 1; setTurned(false); setJammed(false); setEvents([]);
    done.current = { found: false, pushedAt: null, pushMarks: 0, turnedAt: null, jamMarks: null };
    live.reset(new Homeostat(fourUnits(seed.current, self))); live.setPlaying(true);
  };
  const out = v.x.map((x, i) => (Math.abs(x) > CRITICAL ? i + 1 : 0)).filter(Boolean);
  return (
    <Figure wide caption={<>
      <span role="group" aria-label="Push a needle" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        Push needle
        {[0, 1, 2, 3].map((i) => <button key={i} className="btn small" onClick={() => doPush(i)} aria-label={`Push needle ${i + 1}`}>{i + 1}</button>)}
      </span>{' '}
      <label><input type="checkbox" checked={turned} onChange={turn} /> unit 1's output leads turned round</label>{' '}
      <label><input type="checkbox" checked={jammed} onChange={jam} /> needle 4 held hard over</label>
      <span style={{ display: 'block', marginTop: 6 }}>
        Each unit's effect on itself: <Scrub value={self} onChange={changeSelf} min={-1} max={-0.1} step={0.05} digits={2} label="each unit's effect on itself" />.{' '}
        <button className="btn small" onClick={restart}>A new machine</button>{' '}
        <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      </span>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        The field now in force is <b>{v.stable ? 'stable' : 'unstable'}</b>. The uniselectors have moved <b className="num">{v.n}</b> time{v.n === 1 ? '' : 's'}.
        {out.length > 0 && ` Beyond 45°: needle${out.length > 1 ? 's' : ''} ${out.join(', ')}.`}
      </span>
    </>}>
      <div ref={box}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">The four needles</h3>
            <div ref={needleBox} className="canvas-box"><canvas ref={needleCanvas} role="img" aria-label={`Four needles, at ${v.x.map((x) => (x * 57.3).toFixed(0)).join(', ')} degrees from their centres`} /></div>
            <p className="xp-panel-caption"><span>A needle beyond a dotted mark at the next test moves that unit's uniselector on.</span></p>
          </div>
          <div>
            <h3 className="xp-panel-title">The values now in force</h3>
            <div className="xp-record-wrap" style={{ margin: 0 }}>
              <table className="xp-record" aria-label="The effect of each unit on each unit, now">
                <thead><tr><th>effect on</th>{LABELS.map((l, j) => <th key={l} style={{ color: colors[j], textAlign: 'right' }}>of {l}</th>)}<th>position</th></tr></thead>
                <tbody>
                  {v.a.map((row, i) => (
                    <tr key={i}>
                      <th style={{ color: colors[i] }}>unit {i + 1}</th>
                      {row.map((a, j) => <td key={j} style={i === j ? { color: 'var(--text-secondary)', fontStyle: 'italic' } : undefined}>{signed(a)}</td>)}
                      <td>{v.pos[i] + 1}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="xp-panel-caption"><span>Each row is one unit's three inputs from the others, set by its uniselector's position (1 to {POSITIONS}), and, in italics, its effect on itself, set by hand.</span></p>
          </div>
        </div>
        <h3 className="xp-panel-title" style={{ marginTop: 12 }}>The record</h3>
        <div ref={recBox} className="canvas-box"><canvas ref={recCanvas} role="img" aria-label={`A record of the four needles against time, with ${v.n} marks on the line U for moves of the uniselectors`} /></div>
        <p className="xp-panel-caption"><span>
          Strokes on the line U are moves of a uniselector, in the colour of the unit it belongs to. D marks a push, R a
          turning-round of unit 1's leads, H the holding of needle 4 and F its freeing.
        </span></p>
      </div>
    </Figure>
  );
}
