// The walking explorable's closing sandbox: any of the page's leg circuits, on one leg or six, with the body changes
// and lesions used on the page. (The full lab, linked from the page, has everything else.)

import { useMemo, useRef, useState } from 'react';
import type { InsectController } from '../../../sim/agents/hexapod/body';
import { grownBody } from '../../../sim/agents/hexapod/body';
import { defaultInsectRun, evaluateInsect, insectFromWalker } from '../../../sim/agents/hexapod/insect';
import insectJson from '../../../sim/agents/hexapod/insectWalker.json';
import legsJson from '../../../sim/agents/hexapod/insectLegs.json';
import { defaultRun, evaluateWalker } from '../../../sim/agents/legged/walker';
import { RandomState } from '../../../sim/core/random';
import { Figure } from '../widgets';
import { WalkerCircuit } from './circuit';
import { LegScene } from './figures';
import { GaitDiagram, InsectScene } from './insectFigures';
import { useLiveInsect } from './useLiveInsect';
import { useLiveWalker } from './useLiveWalker';
import { changedBody, NORMAL_BODY, WALKER_IDS, WALKERS, type WalkerId } from './walkers';

const EVOLVED = (insectJson as unknown as { controller: InsectController }).controller;
const LEGS = legsJson as unknown as Record<WalkerId, { cross: number[]; inter: number[] }>;
type Choice = WalkerId | 'insect';

/** The six-legged controller for a choice: the insect evolved whole, or six copies of a walker's leg with evolved coupling. */
function insectFor(choice: Choice): InsectController {
  if (choice === 'insect') return EVOLVED;
  return insectFromWalker(WALKERS[choice].params(), LEGS[choice].cross, LEGS[choice].inter);
}

interface SandboxState {
  legs: 1 | 6; choice: Choice; sensorCut: boolean; cutCross: boolean; cutInter: boolean; strength: number; size: number; hills: number;
}
const SANDBOX_START: SandboxState = { legs: 6, choice: 'insect', sensorCut: false, cutCross: false, cutInter: false, strength: 1, size: 1, hills: 0 };

function OneLeg({ s }: { s: SandboxState }) {
  const box = useRef<HTMLDivElement>(null);
  const id = s.choice === 'insect' ? 'mixed' : s.choice;
  const body = useMemo(() => changedBody({ ...NORMAL_BODY, force: s.strength, torque: s.strength, legs: s.size }), [s.strength, s.size]);
  const params = useMemo(() => ({ ...WALKERS[id].params(body), sensorCut: s.sensorCut }), [id, body, s.sensorCut]);
  const walker = useLiveWalker(params, { box, speed: 25 });
  const speed = useMemo(() => evaluateWalker(params, defaultRun, new RandomState(1)), [params]);
  return (
    <div ref={box} className="xp-fig-grid">
      <div>
        <h3 className="xp-panel-title">One leg</h3>
        <LegScene walker={walker} body={body} height={150} label={WALKERS[id].short} />
        <p className="xp-readout">Speed over a standard run: <b>{speed.toFixed(3)}</b></p>
        <div className="xp-controls">
          <button className="btn small" onClick={() => walker.setPlaying(!walker.playing)}>{walker.playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" onClick={walker.reset}>Restart</button>
        </div>
      </div>
      <div><h3 className="xp-panel-title">Inside the leg</h3><WalkerCircuit key={id} params={params} walker={walker} /></div>
    </div>
  );
}

function SixLegs({ s }: { s: SandboxState }) {
  const box = useRef<HTMLDivElement>(null);
  const controller = useMemo(() => insectFor(s.choice), [s.choice]);
  const insect = useLiveInsect(controller, { box, speed: 16, hills: s.hills, size: s.size, strength: s.strength, sensorCut: s.sensorCut, cutCross: s.cutCross, cutInter: s.cutInter });
  // Mean over three starting states of a standard run, in the same conditions (about 15 ms)
  const stats = useMemo(() => {
    const c = { ...controller, cross: s.cutCross ? controller.cross.map(() => 0) : controller.cross, inter: s.cutInter ? controller.inter.map(() => 0) : controller.inter };
    let sp = 0, un = 0;
    for (const seed of [1, 2, 3]) { const r = evaluateInsect(c, { ...defaultInsectRun, seed, hills: s.hills, body: grownBody(s.size, s.strength), sensorCut: s.sensorCut }); sp += r.speed / 3; un += r.fallen / 3; }
    return { speed: sp, fallen: un };
  }, [controller, s]);
  return (
    <div ref={box} className="xp-fig-grid">
      <div>
        <h3 className="xp-panel-title">Six legs</h3>
        <InsectScene insect={insect} hills={s.hills} height={200} label={s.choice === 'insect' ? 'evolved insect' : `six ${WALKERS[s.choice].short}s`} />
        <div className="xp-controls">
          <button className="btn small" onClick={() => insect.setPlaying(!insect.playing)}>{insect.playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" onClick={insect.restart}>Restart</button>
        </div>
      </div>
      <div>
        <h3 className="xp-panel-title">Gait</h3>
        <GaitDiagram insect={insect} />
        <p className="xp-readout">Over standard runs: speed <b>{stats.speed.toFixed(2)}</b>, no support <b>{Math.round(100 * stats.fallen)}%</b> of the time.</p>
      </div>
    </div>
  );
}

export function SandboxFigure() {
  const [s, setS] = useState<SandboxState>(SANDBOX_START);
  const upd = (patch: Partial<SandboxState>) => setS({ ...s, ...patch });
  const choices: Choice[] = s.legs === 6 ? ['insect', ...WALKER_IDS] : WALKER_IDS;
  const choice = s.legs === 1 && s.choice === 'insect' ? 'mixed' : s.choice;
  const hasSensor = choice === 'insect' || WALKERS[choice].sensor;
  const slider = (label: string, k: 'strength' | 'size' | 'hills', min: number, max: number, step: number, fmt: (v: number) => string) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => upd({ [k]: Number(e.target.value) })} /><b className="num">{fmt(s[k])}</b></label>
  );
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <Figure wide caption={<>
      <span>
        Body: {([1, 6] as const).map((n) => <button key={n} className="btn small" aria-pressed={s.legs === n} onClick={() => upd({ legs: n, choice: n === 1 && s.choice === 'insect' ? 'mixed' : s.choice })} style={{ marginRight: 4 }}>{n === 1 ? 'one leg' : 'six legs'}</button>)}
      </span>
      <span>
        {s.legs === 6 ? 'Legs run by: ' : 'Leg circuit: '}
        {choices.map((k) => <button key={k} className="btn small" aria-pressed={choice === k} onClick={() => upd({ choice: k })} style={{ marginRight: 4, marginBottom: 4 }}>{k === 'insect' ? 'evolved insect' : WALKERS[k].short}</button>)}
      </span>
      <span>
        <label className="chip"><input type="checkbox" checked={s.sensorCut} disabled={!hasSensor} onChange={(e) => upd({ sensorCut: e.target.checked })} /> cut the sensor{s.legs === 6 ? 's' : ''}{hasSensor ? '' : ' (none)'}</label>
        {s.legs === 6 && <>
          <label className="chip"><input type="checkbox" checked={s.cutCross} onChange={(e) => upd({ cutCross: e.target.checked })} /> cut connections across the body</label>
          <label className="chip"><input type="checkbox" checked={s.cutInter} onChange={(e) => upd({ cutInter: e.target.checked })} /> cut connections along each side</label>
        </>}
      </span>
      {slider('muscle strength', 'strength', 0.4, 1.6, 0.05, pct)}
      {slider(s.legs === 6 ? 'size' : 'leg length', 'size', 0.6, 2, 0.05, pct)}
      {s.legs === 6 && slider('hills', 'hills', 0, 20, 1, (v) => (v ? `up to ${v}°` : 'flat'))}
      <span><button className="btn small" onClick={() => upd({ ...SANDBOX_START, legs: s.legs, choice: s.choice })}>Reset body and lesions</button></span>
    </>}>
      {s.legs === 6 ? <SixLegs s={{ ...s, choice }} /> : <OneLeg s={{ ...s, choice }} />}
    </Figure>
  );
}
