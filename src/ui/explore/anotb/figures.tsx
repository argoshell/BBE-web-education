// Figures for "Reaching where you reached before": the A-not-B task, a field deciding by a peak, one infant's field and
// memory trace across eight trials, and many infants' reaches (src/sim/analysis/anotb.ts).

import { useMemo, useState, type ReactNode } from 'react';
import { crowdStats, settle, YOUNG, type Recorded, type Setting } from '../../../sim/analysis/anotb';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { sequentialRamp, useTheme, type Theme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const TRIALS = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2'];
const LOC = { A: 50, B: 150 };

// ------------------------------------------------------------------ the task

export function TaskFigure() {
  const lid = (x: number, name: string, toy: boolean) => (
    <g>
      <ellipse cx={x} cy={64} rx={34} ry={14} className="xab-well" />
      {toy && <circle cx={x} cy={64} r={8} className="xab-toy" />}
      <ellipse cx={x} cy={toy ? 44 : 58} rx={36} ry={12} className={`xab-lid ${toy ? 'up' : ''}`} />
      <text x={x} y={100} className="xab-lab">{name}</text>
    </g>
  );
  return (
    <Figure caption={<span>
      The task in its classic form: a box with two wells, each under a lid, pushed out of the infant's reach. The toy is hidden
      under lid A (here it is shown with the lid lifted), the infant waits a few seconds, and then the box is pushed forward
      and the infant reaches. After six such A trials, the toy is hidden under lid B, in full view.
    </span>}>
      <svg viewBox="0 0 400 190" className="xab-task" role="img" aria-label="A box with two lids, A and B; the toy is hidden at A on six trials, then at B on two">
        <rect x={60} y={40} width={280} height={52} rx={8} className="xab-box" />
        {lid(130, 'A', true)}
        {lid(270, 'B', false)}
        {TRIALS.map((t, i) => {
          const x = 32 + i * 44 + (i >= 6 ? 8 : 0);
          const b = i >= 6;
          return (
            <g key={t}>
              <rect x={x} y={124} width={38} height={30} rx={5} className={`xab-trial ${b ? 'b' : 'a'}`} />
              <text x={x + 19} y={144} className="xab-tlab">{t}</text>
            </g>
          );
        })}
        <text x={200} y={176} className="xab-note">toy hidden at A on six trials, then at B</text>
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ a field decides by forming a peak

const PX = (x: number) => 40 + (x / 200) * 350, PY = (u: number) => 12 + ((18 - u) / 32) * 174;

export function DecisionFigure() {
  const [trace, setTrace] = useState(0);
  const [boost, setBoost] = useState(false);
  const [seed, setSeed] = useState(1);
  const r = useMemo(() => settle(trace, boost, seed), [trace, boost, seed]);
  const path = (v: number[]) => v.map((u, x) => `${x ? 'L' : 'M'}${PX(x).toFixed(1)},${PY(Math.max(-14, Math.min(18, u))).toFixed(1)}`).join('');
  const outcome = r.reach === 'none' ? 'no peak, so no reach' : `a peak at ${r.reach}: a reach to ${r.reach}`;
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        Activation over the directions an arm could reach in (blue), after the field has settled for 7 seconds, and the input it
        gets (dashed): the two lids, a memory trace at A, and the boost when it is on. The inputs fluctuate a little, and so
        does the field. Above the threshold line, sites excite their neighbours and inhibit everything else.
      </span>
      <span>
        Memory trace at A: <Scrub value={trace} min={0} max={1.5} step={0.1} digits={1} label="memory trace at A" onChange={setTrace} />.{' '}
        <label className="chip"><input type="checkbox" checked={boost} onChange={(e) => setBoost(e.target.checked)} /> box pushed within reach (boost)</label>{' '}
        <button className="btn small" onClick={() => setSeed((s) => s + 1)}>Another fluctuation</button>
      </span>
      <span className="xp-readout">Result: <b>{outcome}</b>.</span>
    </div>}>
      <svg viewBox="0 0 400 220" className="xab-plot" role="img" aria-label={`Activation field over reaching direction: ${outcome}`}>
        {[-10, 0, 10].map((u) => (
          <g key={u}>
            <line x1={40} x2={390} y1={PY(u)} y2={PY(u)} className={u === 0 ? 'xab-thresh' : 'xab-grid'} />
            <text x={34} y={PY(u) + 4} className="xab-tick">{u}</text>
          </g>
        ))}
        <text x={388} y={PY(0) - 5} className="xab-tick end">threshold</text>
        <path d={path(r.input)} className="xab-input" />
        <path d={path(r.u)} className="xab-field" />
        {(['A', 'B'] as const).map((k) => <text key={k} x={PX(LOC[k])} y={210} className="xab-lab small">{k}</text>)}
        <text x={215} y={210} className="xab-tick mid">reaching direction</text>
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ one infant over eight trials

function heatImage(theme: Theme, rec: Recorded, which: 'field' | 'trace') {
  const rows = rec.rowsPerTrial.reduce((a, b) => a + b, 0), n = rec.n;
  const cv = document.createElement('canvas');
  cv.width = rows; cv.height = n;
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(rows, n);
  const ramp = sequentialRamp(theme), data = which === 'field' ? rec.field : rec.trace;
  // the ramp's 256 colours as numbers, so each pixel is a table lookup
  const lut = Array.from({ length: 256 }, (_, i) => {
    const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(ramp(i / 255));
    return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
  });
  for (let r = 0; r < rows; r++) for (let x = 0; x < n; x++) {
    const v = data[r * n + x];
    const t = which === 'field' ? (v + 12) / 24 : v;
    const [R, G, B] = lut[t > 0 ? Math.min(255, Math.round(t * 255)) : 0];
    const i = 4 * (x * rows + r);
    img.data[i] = R; img.data[i + 1] = G; img.data[i + 2] = B; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

function Heat({ rec, which, height, label, top }: { rec: Recorded | undefined; which: 'field' | 'trace'; height: number; label: string; top: boolean }) {
  const theme = useTheme();
  const image = useMemo(() => (rec && typeof document !== 'undefined' ? heatImage(theme, rec, which) : null), [rec, theme, which]);
  const padT = top ? 34 : 6;
  const { boxRef, canvasRef } = useCanvas(height + padT + 18, (ctx, w, h) => {
    const l = 22, r = 4, pw = w - l - r, ph = h - padT - 18;
    ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, w, h);
    if (!rec || !image) { ctx.fillStyle = theme.surface2; ctx.fillRect(l, padT, pw, ph); return; }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(image, l, padT, pw, ph);
    const total = rec.rowsPerTrial.reduce((a, b) => a + b, 0);
    const X = (row: number) => l + (row / total) * pw;
    ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    let start = 0;
    rec.rowsPerTrial.forEach((rows, i) => {
      // the moment the box is pushed within reach
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 1; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(X(start + rec.bounds[2]), padT); ctx.lineTo(X(start + rec.bounds[2]), padT + ph); ctx.stroke();
      ctx.setLineDash([]);
      if (i) { ctx.strokeStyle = theme.surface; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(start), padT); ctx.lineTo(X(start), padT + ph); ctx.stroke(); }
      const mid = X(start + rows / 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.text2; ctx.fillText(TRIALS[i], mid, padT + ph + 10);
      if (top) {
        const reach = rec.reaches[i];
        ctx.fillStyle = reach === 'A' ? theme.series[0] : reach === 'B' ? theme.series[1] : theme.muted;
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.fillText(reach === 'none' ? '–' : reach, mid, 20);
        ctx.font = '11px system-ui, sans-serif';
      }
      start += rows;
    });
    if (top) { ctx.textAlign = 'left'; ctx.fillStyle = theme.muted; ctx.fillText('reach:', 0, 8); }
    ctx.textAlign = 'right'; ctx.fillStyle = theme.text2;
    for (const k of ['A', 'B'] as const) ctx.fillText(k, l - 6, padT + (LOC[k] / (rec.n - 1)) * ph);
  }, [rec, image, theme, padT]);
  return <div ref={boxRef}><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

type Control = 'age' | 'delay' | 'cue' | 'training' | 'standUp';

export function InfantFigure({ initial = YOUNG, seed0 = 2, controls, goal, children }: {
  initial?: Setting; seed0?: number; controls: Control[];
  goal?: { text: ReactNode; hint: ReactNode; test: (reaches: string, st: Setting) => boolean };
  children?: ReactNode;
}) {
  const [hRest, setH] = useState(initial.hRest);
  const [delay, setDelay] = useState(initial.delay);
  const [spec, setSpec] = useState(initial.specStr === 'mixed' ? 10 : initial.specStr);
  const [training, setTraining] = useState(initial.training);
  const [standUp, setStandUp] = useState(initial.standUp);
  const [seed, setSeed] = useState(seed0);
  const st = useMemo<Setting>(() => ({ hRest, delay, specStr: spec, training, standUp }), [hRest, delay, spec, training, standUp]);
  const args = useMemo(() => ({ st, seed }), [st, seed]);
  const job = useJob('anotb.infant', args);
  const rec = job.value;
  const reaches = rec ? rec.reaches.map((r) => (r === 'none' ? '-' : r)).join('') : '';
  const has = (c: Control) => controls.includes(c);
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          {children} Each trial: 3 s with the lids alone, 3 s of the cue (a lid waved, or the toy hidden), the delay, and
          7 s after the box is pushed within reach (dashed line), when a peak means a reach. The trace grows only where a
          peak forms after the boost.
        </span>
        <span className="xab-ctrls">
          {has('age') && <span>Resting level: <Scrub value={hRest} min={-13} max={-8} step={0.5} digits={1} label="resting level" onChange={setH} /> (−12 young, −9 older).</span>}
          {has('delay') && <span>Delay: <Scrub value={delay} min={0} max={6} step={0.5} digits={1} unit=" s" label="delay" onChange={setDelay} />.</span>}
          {has('cue') && <span>Cue strength: <Scrub value={spec} min={1} max={20} step={1} digits={0} label="cue strength" onChange={setSpec} />.</span>}
          {has('training') && <label className="chip"><input type="checkbox" checked={training} onChange={(e) => setTraining(e.target.checked)} /> lid A nearer on the first A trials (training)</label>}
          {has('standUp') && <label className="chip"><input type="checkbox" checked={standUp} onChange={(e) => setStandUp(e.target.checked)} /> stand the infant up before the B trials</label>}
          <button className="btn small" onClick={() => setSeed((s) => s + 1)}>Another infant</button>
        </span>
        <span className="xp-readout">Reaches: <b>{reaches ? `${reaches.slice(0, 6)} · ${reaches.slice(6)}` : '…'}</b>{job.pending ? ' (computing)' : ''}</span>
      </div>}>
        <div className={`xab-heat${job.pending ? ' pending' : ''}`}>
          <h3 className="xp-panel-title">Planning field</h3>
          <Heat rec={rec} which="field" height={150} top label={`Planning field over eight trials; reaches ${reaches}`} />
          <h3 className="xp-panel-title">Memory trace</h3>
          <Heat rec={rec} which="trace" height={70} top={false} label="Memory trace over eight trials" />
        </div>
      </Figure>
      {goal && <Goal done={!!rec && !job.pending && goal.test(reaches, st)} hint={goal.hint}>{goal.text}</Goal>}
    </>
  );
}

// ------------------------------------------------------------------ many infants

const BATCH = 10;

function useCrowd(st: Setting, total: number) {
  const key = JSON.stringify(st);
  const [acc, setAcc] = useState<{ key: string; runs: string[] }>({ key, runs: [] });
  const runs = acc.key === key ? acc.runs : [];
  const done = runs.length;
  const args = useMemo(() => (done < total ? { st, from: done, count: Math.min(BATCH, total - done) } : null), [st, done, total]);
  useJob('anotb.crowd', args, {
    onResult: (res, a) => setAcc((prev) => {
      const k = JSON.stringify(a.st);
      if (k !== key) return prev;
      const base = prev.key === k ? prev.runs : [];
      return base.length === a.from ? { key: k, runs: [...base, ...res] } : prev;
    }),
  });
  return runs;
}

const errorsOf = (r: string) => [...r.slice(0, 6)].filter((c) => c === 'B').length;

export function CrowdFigure({ initial, total, controls, bars, goal, children }: {
  initial: Setting; total: number; controls: Control[]; bars?: boolean;
  goal?: { text: ReactNode; hint: ReactNode; test: (s: ReturnType<typeof crowdStats>, st: Setting) => boolean };
  children?: ReactNode;
}) {
  const [hRest, setH] = useState(initial.hRest);
  const [delay, setDelay] = useState(initial.delay);
  const [training, setTraining] = useState(initial.training);
  const st = useMemo<Setting>(() => ({ ...initial, hRest, delay, training }), [initial, hRest, delay, training]);
  const runs = useCrowd(st, total);
  const stats = crowdStats(runs);
  const sorted = useMemo(() => [...runs].sort((a, b) => errorsOf(a) - errorsOf(b) || a.localeCompare(b)), [runs]);
  const has = (c: Control) => controls.includes(c);
  const complete = runs.length >= total;
  const pct = (v: number) => `${Math.round(100 * v)}%`;
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>{children}</span>
        <span className="xab-ctrls">
          {has('age') && <span>Resting level: <Scrub value={hRest} min={-13} max={-8} step={0.5} digits={1} label="resting level" onChange={setH} /> (−12 young, −9 older).</span>}
          {has('delay') && <span>Delay: <Scrub value={delay} min={0} max={6} step={0.5} digits={1} unit=" s" label="delay" onChange={setDelay} />.</span>}
          {has('training') && <label className="chip"><input type="checkbox" checked={training} onChange={(e) => setTraining(e.target.checked)} /> lid A nearer on the first A trials (training)</label>}
        </span>
        <span className="xp-readout">
          {complete ? `${total} infants` : `infants so far: ${runs.length} of ${total}`}.{' '}
          Reaches to B on A trials: <b>{pct(stats.spontaneous)}</b>. Back to A on B1: <b>{pct(stats.persevere)}</b>.
          {bars && <> No reach to B on any A trial: <b>{pct(stats.noErrors)}</b>.</>}
        </span>
      </div>}>
        <div className={bars ? 'xp-fig-grid' : undefined}>
          <div>
            {bars && <h3 className="xp-panel-title">Each infant’s eight reaches</h3>}
            <div className={`xab-crowd${total > 60 ? ' dense' : ''}`} role="img" aria-label={`${runs.length} simulated infants' reaches`}>
              {sorted.map((r, i) => (
                <span key={i} className="xab-kid">
                  {[...r].map((c, k) => <i key={k} className={c === 'A' ? 'a' : c === 'B' ? 'b' : 'n'} />)}
                </span>
              ))}
            </div>
            <div className="xab-key"><i className="a" /> reach to A <i className="b" /> reach to B · six A trials, a gap, then two B trials; sorted by reaches to B on A trials</div>
          </div>
          {bars && (
            <div>
              <h3 className="xp-panel-title">Back to A on B1, by reaches to B before</h3>
              <div className="xab-bars">
                {stats.byErrors.slice(0, 5).map((b) => (
                  <div key={b.n} className={`xab-bar-row${b.count < 5 ? ' few' : ''}`}>
                    <span>{b.n} on A trials</span>
                    <span className="xab-bar"><span style={{ width: b.count ? `${(100 * b.persevere) / b.count}%` : 0 }} /></span>
                    <span className="xab-bar-v">{b.count ? pct(b.persevere / b.count) : '–'} <small>of {b.count}</small></span>
                  </div>
                ))}
              </div>
              <p className="xp-panel-caption"><span>Share of infants who reached back to A on the first B trial, grouped by how many times they had reached to B on the six A trials. Faded: fewer than five infants.</span></p>
            </div>
          )}
        </div>
      </Figure>
      {goal && <Goal done={complete && goal.test(stats, st)} hint={goal.hint}>{goal.text}</Goal>}
    </>
  );
}
