// Figures for "Perceptual crossing": the perceptual crossing experiment (Auvray, Lenay & Stewart 2009) with agents
// evolved by Sangati & Fukushima's toolkit.

import { useMemo, useRef, useState } from 'react';
import { RING, WIDTH, type PceAgentParams } from '../../../sim/agents/pce/body';
import { pair, trialAt, type PairKey } from '../../../sim/agents/pce/explore';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { Figure } from '../widgets';
import { usePceLive, type LivePce, type PceTrial } from './usePceLive';

const PAIRS: Record<PairKey, [PceAgentParams, PceAgentParams]> = { cs1_3n: pair('cs1_3n'), cs1_4n: pair('cs1_4n'), cs2_1n: pair('cs2_1n') };
const PAIR_NAMES: Record<PairKey, string> = { cs1_3n: 'clones, 3 neurons', cs1_4n: 'clones, 4 neurons', cs2_1n: 'two different agents, 1 neuron each' };

// ------------------------------------------------------------------ the ring and the space-time strip

function drawRing(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, g: LivePce) {
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 26;
  const at = (x: number, rr: number): [number, number] => { const a = (2 * Math.PI * x) / RING - Math.PI / 2; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  const radius = [r + 13, r - 13], col = [theme.series[0], theme.series[1]];
  const size = Math.max(5, (WIDTH / RING) * Math.PI * r * 1.1);
  // Fixed objects (one facing each agent)
  for (let a = 0; a < 2; a++) { const [x, y] = at(g.objects[a], radius[a]); ctx.fillStyle = theme.muted; ctx.fillRect(x - size, y - size, 2 * size, 2 * size); }
  // Shadows
  if (!g.noShadow) for (let a = 0; a < 2; a++) {
    const [x, y] = at(g.shadows[a], radius[a]);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = col[a]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  // Agents, with a ring when their sensor is on
  for (let a = 0; a < 2; a++) {
    const [x, y] = at(g.pos[a], radius[a]);
    if (g.touch[a]) { ctx.strokeStyle = theme.text; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, size + 5, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = a === 1 && g.ghost ? withAlpha(col[a], 0.45) : col[a];
    ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = theme.text2;
  ctx.fillText(`step ${g.step} of 2000`, cx, cy - 8);
  const t = (k: 0 | 1) => (g.touch[k] === 'agent' ? 'the other agent' : g.touch[k] === 'shadow' ? 'a shadow' : g.touch[k] === 'object' ? 'its object' : 'nothing');
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`outer feels ${t(0)}`, cx, cy + 10); ctx.fillText(`inner feels ${t(1)}`, cx, cy + 25);
}

function drawStrip(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, g: LivePce, span = 600) {
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  const x = (p: number) => 8 + (p / RING) * (w - 16), n = g.hist.length, from = Math.max(0, n - span);
  const y = (k: number) => 6 + ((k - from) / span) * (h - 12);
  // Objects as vertical bands
  ctx.fillStyle = withAlpha(theme.muted, 0.35);
  for (const o of g.objects) ctx.fillRect(x(o) - 1.5, 0, 3, h);
  const col = [theme.series[0], theme.series[1]];
  for (let a = 0; a < 2; a++) {
    ctx.strokeStyle = a === 1 && g.ghost ? withAlpha(col[a], 0.5) : col[a]; ctx.lineWidth = 1.8; ctx.beginPath();
    let pen = false;
    for (let k = from; k < n; k++) {
      const p = g.hist[k][a] as number;
      if (pen && Math.abs(p - (g.hist[k - 1][a] as number)) > RING / 2) pen = false;
      if (pen) ctx.lineTo(x(p), y(k)); else { ctx.moveTo(x(p), y(k)); pen = true; }
    }
    ctx.stroke();
  }
  ctx.fillStyle = theme.muted; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('time runs down, now at the bottom; position across', 8, 10);
}

function Ring({ g, height = 260 }: { g: LivePce; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => drawRing(ctx, theme, w, h, g), [g.step, g.pos, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label="Two agents on a ring, with their shadows (dashed) and fixed objects (squares)" /></div>;
}

function Strip({ g, height = 130 }: { g: LivePce; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => drawStrip(ctx, theme, w, h, g), [g.step, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ marginTop: 6 }}><canvas ref={canvasRef} role="img" aria-label="Positions of the two agents over the last 600 steps" /></div>;
}

function Controls({ g, children }: { g: LivePce; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={g.restart}>Restart</button>
      {children}
    </div>
  );
}

function Legend() {
  const theme = useTheme();
  return (
    <span className="xp-legend">
      <span><i style={{ background: theme.series[0] }} />agent facing out</span>
      <span><i style={{ background: theme.series[1] }} />agent facing in</span>
      <span><i style={{ background: 'transparent', borderTop: `2px dashed ${theme.text2}` }} />shadows</span>
      <span><i style={{ background: theme.muted }} />fixed objects</span>
    </span>
  );
}

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(22);
  const trial = useMemo<PceTrial>(() => trialAt(t), [t]);
  const g = usePceLive(PAIRS.cs1_3n, trial, { box, onEnd: () => setT((x) => (x + 7) % 30) });
  return (
    <Figure caption={<>Two agents move around a ring. Each feels a buzz while it overlaps something: the other agent, the other agent’s shadow, or its own fixed object. <Legend /></>}>
      <div ref={box}><Ring g={g} /><Strip g={g} /><Controls g={g} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. where the touches come from

const SHARE_KEYS: PairKey[] = ['cs1_3n', 'cs1_4n', 'cs2_1n'];

export function SharesFigure() {
  const job = useJob('pce.shares', useMemo(() => ({ pairs: SHARE_KEYS }), []));
  const keys = SHARE_KEYS;
  const pct = (v: number | undefined) => (v === undefined ? '…' : `${(100 * v).toFixed(1)}%`);
  return (
    <Figure caption="Share of all touches that came from the partner, its shadow and the fixed object. For people, Auvray and Rohde (2012) report the shares of tactile stimulations; for the agents, the shares of touching time steps over 30 trials.">
      <div className="xp-table-wrap" style={{ margin: 0 }}>
        <table className="xp-table" style={{ minWidth: 0 }}>
          <thead><tr><th /><th>partner</th><th>shadow</th><th>fixed object</th></tr></thead>
          <tbody>
            <tr><th>people (Auvray et al. 2009)</th><td className="num">52.2%</td><td className="num">15.2%</td><td className="num">32.7%</td></tr>
            {keys.map((k, i) => <tr key={k}><th>agents: {PAIR_NAMES[k]}</th><td className="num">{pct(job.value?.[i].agent)}</td><td className="num">{pct(job.value?.[i].shadow)}</td><td className="num">{pct(job.value?.[i].object)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. replace the partner with a recording

export function GhostFigure() {
  const [key, setKey] = useState<PairKey>('cs2_1n');
  const [shift, setShift] = useState(40);
  const trial = useMemo<PceTrial>(() => trialAt(5), []);
  const boxA = useRef<HTMLDivElement>(null), boxB = useRef<HTMLDivElement>(null);
  const moved = useMemo<PceTrial>(() => ({ pos: [((trial.pos[0] + shift) % RING + RING) % RING, trial.pos[1]], obj: trial.obj }), [trial, shift]);
  const live = usePceLive(PAIRS[key], moved, { box: boxA });
  const ghost = usePceLive(PAIRS[key], trial, { box: boxB, ghostShift: shift });
  const job = useJob('pce.ghost', useMemo(() => ({ key, shifts: [shift] }), [key, shift]));
  const r = job.pending ? undefined : job.value?.[0];
  const pct = (v: number) => `${Math.round(100 * v)}%`;
  return (
    <Figure wide caption={<>
      <span>Pair: {(['cs2_1n', 'cs1_3n', 'cs1_4n'] as PairKey[]).map((k) => <button key={k} className="btn small" aria-pressed={key === k} onClick={() => setKey(k)} style={{ marginRight: 4 }}>{PAIR_NAMES[k]}</button>)}</span>
      <label className="xp-slider-row"><span>outer agent starts moved by</span><input type="range" min={0} max={150} step={5} value={shift} onChange={(e) => setShift(Number(e.target.value))} /><b className="num">{shift}</b></label>
      <span>In <i>Recording</i> the inner agent (faded) replays exactly how it moved in a live trial from the original start; the outer agent is live. At 0 the two panels are identical.</span>
    </>}>
      <div className="xp-fig-grid">
        <div ref={boxA}><h3 className="xp-panel-title">Live partner</h3><Ring g={live} height={230} /><Strip g={live} height={110} /><Controls g={live} />
          <p className="xp-panel-caption">{r ? <>Over 30 trials: score {r.live.toFixed(2)}; the outer agent’s touches are {pct(r.touches.live.agent)} partner, {pct(r.touches.live.shadow)} shadow, {pct(r.touches.live.object)} object.</> : '…'}</p></div>
        <div ref={boxB}><h3 className="xp-panel-title">Recording</h3><Ring g={ghost} height={230} /><Strip g={ghost} height={110} /><Controls g={ghost} />
          <p className="xp-panel-caption">{r ? <>Over 30 trials: score {r.ghost.toFixed(2)}; the outer agent’s touches are {pct(r.touches.ghost.agent)} recording, {pct(r.touches.ghost.shadow)} its shadow, {pct(r.touches.ghost.object)} object.</> : '…'}</p></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. two ways to meet

export function PairsFigure() {
  const trial = useMemo<PceTrial>(() => trialAt(22), []);
  const boxA = useRef<HTMLDivElement>(null), boxB = useRef<HTMLDivElement>(null);
  const [copies, setCopies] = useState(false);
  const B = useMemo<[PceAgentParams, PceAgentParams]>(() => (copies ? [PAIRS.cs2_1n[0], PAIRS.cs2_1n[0]] : PAIRS.cs2_1n), [copies]);
  const a = usePceLive(PAIRS.cs1_3n, trial, { box: boxA });
  const b = usePceLive(B, trial, { box: boxB });
  const swap = useJob('pce.swap', useMemo(() => ({ trials: 30 }), []));
  return (
    <Figure wide caption={<>
      <span>{swap.value ? <>Mean score over 30 trials (0.5 is no better than chance): the evolved pair {swap.value.AB.toFixed(2)}; with sides swapped {swap.value.BA.toFixed(2)}; each agent with a copy of itself {swap.value.AA.toFixed(2)} and {swap.value.BB.toFixed(2)}.</> : '…'}</span>
    </>}>
      <div className="xp-fig-grid">
        <div ref={boxA}><h3 className="xp-panel-title">Clones (3 neurons)</h3><Ring g={a} height={230} /><Strip g={a} height={110} /><Controls g={a} /></div>
        <div ref={boxB}><h3 className="xp-panel-title">{copies ? 'One agent and its copy (1 neuron)' : 'A complementary pair (1 neuron each)'}</h3><Ring g={b} height={230} /><Strip g={b} height={110} /><Controls g={b} />
          <div className="xp-panel-caption"><label className="chip"><input type="checkbox" checked={copies} onChange={(e) => setCopies(e.target.checked)} /> give the 1-neuron agent a copy of itself instead of its partner</label></div></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 8. sandbox

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState<PairKey>('cs1_3n');
  const [t, setT] = useState(0);
  const [noShadow, setNoShadow] = useState(false);
  const [ghost, setGhost] = useState<number | null>(null);
  const trial = useMemo<PceTrial>(() => trialAt(t), [t]);
  const g = usePceLive(PAIRS[key], trial, { box, noShadow, ghostShift: ghost });
  return (
    <Figure wide caption={<>
      <span>Pair: {(['cs1_3n', 'cs1_4n', 'cs2_1n'] as PairKey[]).map((k) => <button key={k} className="btn small" aria-pressed={key === k} onClick={() => setKey(k)} style={{ marginRight: 4 }}>{PAIR_NAMES[k]}</button>)}</span>
      <label className="xp-slider-row"><span>starting positions</span><input type="range" min={0} max={29} step={1} value={t} onChange={(e) => setT(Number(e.target.value))} /><b className="num">trial {t + 1}</b></label>
      <span>
        <label className="chip"><input type="checkbox" checked={noShadow} onChange={(e) => setNoShadow(e.target.checked)} /> remove the shadows</label>
        <label className="chip"><input type="checkbox" checked={ghost !== null} onChange={(e) => setGhost(e.target.checked ? 40 : null)} /> replace the inner agent with a recording</label>
      </span>
      {ghost !== null && <label className="xp-slider-row"><span>outer agent starts moved by</span><input type="range" min={0} max={150} step={5} value={ghost} onChange={(e) => setGhost(Number(e.target.value))} /><b className="num">{ghost}</b></label>}
      <Legend />
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The ring</h3><Ring g={g} height={270} /><Controls g={g} /></div>
        <div><h3 className="xp-panel-title">Positions over time</h3><Strip g={g} height={300} /></div>
      </div>
    </Figure>
  );
}
