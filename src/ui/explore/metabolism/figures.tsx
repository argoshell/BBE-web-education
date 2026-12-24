// Figures for "Behavior from metabolism": a dish of cells whose food can be moved, one cell and its catalyst, a cell crossing
// the food, metabolism against sensors, and the worlds of Egbert, Barandiaran & Di Paolo's (2010) experiments.

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { distances, evenDistance, foodAt, HALF, settled, SPEED, TRIAL, tumbleRate, WORLDS, type Colony, type Steering, type WorldName } from '../../../sim/analysis/metabolism';
import data from '../../../sim/analysis/metabolismData.json';
import { LineChart } from '../../components/LineChart';
import { useCanvas } from '../../hooks/useCanvas';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { useTheme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';
import { CHEMICAL_COLOR, dishScale, drawDish, drawMap, shadeDish, swims, type Shade } from './draw';
import { useColony, type LiveColony } from './useColony';
import { CELL_NOTE, CELL_WIN, useLoneCell } from './useLoneCell';

const mean = (v: number[]) => v.reduce((s, a) => s + a, 0) / v.length;
const color = (slot: number) => `var(--series-${slot + 1})`;
const square = (w: number) => Math.min(w, 380);
const thousands = (v: number) => Math.round(v).toLocaleString('en-US');

function PlayButtons({ live, onRestart }: { live: LiveColony; onRestart: () => void }) {
  return (
    <>
      <button className="btn small" disabled={live.over} onClick={() => live.setPlaying(!live.playing)}>{live.playing && !live.over ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={onRestart}>Restart</button>
    </>
  );
}
function Swatch({ slot, children }: { slot: number; children: ReactNode }) { return <span className="xmb-key"><i className="xmb-swatch" style={{ background: color(slot) }} />{children}</span>; }

function Dish({ live, shade = 'chemicals', filled, label, onPlace }: { live: LiveColony; shade?: Shade; filled?: (co: Colony, i: number) => boolean; label: string; onPlace?: (x: number, y: number) => void }) {
  const theme = useTheme(), { spreads } = live;
  const shading = useMemo(() => shadeDish(spreads, shade, theme), [spreads, shade, theme]);
  const { boxRef, canvasRef, width } = useCanvas(square, (ctx, w) => {
    const size = square(w); ctx.translate((w - size) / 2, 0);
    drawDish(ctx, size, theme, shading, live.co, (i) => (filled ? filled(live.co, i) : !swims(live.co, i)));
  }, [live.time, live.co, shading, theme, filled]);
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={label} style={onPlace ? { cursor: 'crosshair' } : undefined}
        onClick={onPlace && ((e) => {
          const r = e.currentTarget.getBoundingClientRect(), size = square(width), [x, y] = dishScale(size).back(e.clientX - r.left - (width - size) / 2, e.clientY - r.top);
          if (Math.abs(x) <= HALF && Math.abs(y) <= HALF) onPlace(Math.round(x), Math.round(y));
        })} />
    </div>
  );
}

const CellKey = () => <span><i className="xmb-cell on" /> staying put <i className="xmb-cell" /> swimming</span>;

// ------------------------------------------------------------------ hook: food that can be moved

const NEXT_PLACES: [number, number][] = [[-80, 0], [80, 80], [0, -80], [100, 0]];
const NOTE_EVERY = 250;

export function DishFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<[number, number]>([100, 0]);
  const [moves, setMoves] = useState(0);
  const [met, setMet] = useState({ gathered: false, again: false });
  const [log, setLog] = useState<{ t: number[]; share: number[] }>({ t: [0], share: [1] });
  // What the figure notes as it runs: where the food is, and whether it has been moved away from the cells
  const now = useRef({ x: 100, y: 0, away: false, next: NOTE_EVERY });
  const share = (co: Colony) => mean(distances(co, now.current.x, now.current.y)) / evenDistance(now.current.x, now.current.y);
  const onTick = useCallback((co: Colony) => {
    const q = now.current;
    if (co.t < q.next && co.t > 0) return;
    if (co.t === 0) { q.next = NOTE_EVERY; q.away = false; setLog({ t: [0], share: [share(co)] }); return; }
    q.next = co.t + NOTE_EVERY;
    const v = share(co);
    setLog((l) => { const from = l.t.length > 240 ? 1 : 0; return { t: [...l.t.slice(from), co.t], share: [...l.share.slice(from), v] }; });
    if (v <= 0.8) setMet((m) => (m.gathered ? m : { ...m, gathered: true }));
    if (q.away && v <= 0.9) setMet((m) => (m.again ? m : { ...m, again: true }));
  }, []);
  const live = useColony(WORLDS.food, 'metabolism', box, { endless: true, onTick });
  const move = (x: number, y: number) => {
    now.current = { ...now.current, x, y, next: 0 };
    now.current.away = share(live.co) >= 1.1;
    live.setWorld(foodAt(x, y)); setPlace([x, y]); setMoves((m) => m + 1);
  };
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span className="xp-controls"><PlayButtons live={live} onRestart={() => live.restart(foodAt(...place), 'metabolism')} /></span>
        <span>A hundred cells that can’t sense food. They start evenly spread, and don’t affect the food or one another.</span>
      </div>}>
        <div ref={box} className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">The dish</h3>
            <Dish live={live} label="A dish of cells, shaded by food. Click to move the food." onPlace={move} />
            <div className="xp-panel-caption">
              <span><Swatch slot={CHEMICAL_COLOR.food}>food</Swatch> <CellKey /></span>
              <span>Click in the dish to put the food somewhere else, or <button className="btn small" onClick={() => move(...NEXT_PLACES[moves % NEXT_PLACES.length])}>Move the food</button></span>
            </div>
          </div>
          <div>
            <h3 className="xp-panel-title">Distance from the food</h3>
            <LineChart x={log.t} height={260} yRange={[0, 1.4]} legend={false} xLabel="time" yLabel="mean distance"
              series={[{ label: 'evenly spread', values: log.t.map(() => 1), color: theme.mutedMark, dash: [4, 4], width: 1.5 }, { label: 'cells', values: log.share, color: theme.series[0], width: 2.5 }]} />
            <div className="xp-panel-caption"><span>The cells’ mean distance from the food, where 1 (dashed) is that of cells spread evenly over the dish. Time {thousands(live.time)}. The paper’s trials last {thousands(TRIAL)}.</span></div>
          </div>
        </div>
      </Figure>
      <Goal done={met.gathered} hint="Give them time: it takes most of a trial, about twenty seconds.">Watch until the cells have gathered: a mean distance of 0.8 or less.</Goal>
      <Goal done={met.again} hint="Move it to the far side of the dish from where most cells are, and give them up to half a minute. The cells left without food have to starve a while before they swim.">Then move the food well away from them, and see whether they gather again: from above 1.1 to 0.9 or less.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 1. one cell

const VIEW = 40;

export function OneCellFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [food, setFood] = useState(0.5);
  const [starved, setStarved] = useState(false);
  const { s, time, c, playing, setPlaying, restart } = useLoneCell(food, box, useCallback(() => setStarved(true), []));
  const run = SPEED / tumbleRate(c);
  const { boxRef: traceBox, canvasRef: traceCanvas } = useCanvas(260, (ctx, w, h) => {
    const L = 40, R = w - 8, T = 8, B = h - 32, t1 = Math.max(CELL_WIN, time), x = linear(t1 - CELL_WIN, t1, L, R), y = linear(0, 12, B, T);
    drawYTicks(ctx, y, L - 5, [0, 4, 8, 12], theme.grid, theme.muted, L, R);
    drawXAxis(ctx, x, B, L, R, niceTicks(t1 - CELL_WIN, t1, w < 420 ? 3 : 5), theme.axis, theme.muted, 'time');
    ctx.strokeStyle = theme.series[CHEMICAL_COLOR.worth]; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(L, y(settled(food))); ctx.lineTo(R, y(settled(food))); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.beginPath(); ctx.rect(L, 0, R - L, h); ctx.clip();
    ctx.strokeStyle = theme.series[0]; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.beginPath(); s.t.forEach((t, k) => (k ? ctx.lineTo(x(t), y(s.c[k])) : ctx.moveTo(x(t), y(s.c[k])))); ctx.stroke(); ctx.restore();
  }, [time, s, food, theme]);
  const { boxRef: pathBox, canvasRef: pathCanvas } = useCanvas(260, (ctx, w, h) => {
    const n = s.t.length, k = Math.min(w, h) / VIEW, cx = n ? s.x[n - 1] : 0, cy = n ? s.y[n - 1] : 0, px = (v: number) => w / 2 + (v - cx) * k, py = (v: number) => h / 2 - (v - cy) * k;
    ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.globalAlpha = 0.62 * food; ctx.fillStyle = theme.series[CHEMICAL_COLOR.food]; ctx.fillRect(0, 0, w, h); ctx.restore();
    // A grid fixed to the dish, so that swimming shows
    ctx.strokeStyle = theme.axis; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath();
    for (let g = Math.ceil((cx - w / 2 / k) / 10) * 10; g < cx + w / 2 / k; g += 10) { ctx.moveTo(px(g), 0); ctx.lineTo(px(g), h); }
    for (let g = Math.ceil((cy - h / 2 / k) / 10) * 10; g < cy + h / 2 / k; g += 10) { ctx.moveTo(0, py(g)); ctx.lineTo(w, py(g)); }
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.beginPath();
    const from = Math.max(0, n - CELL_WIN / CELL_NOTE);
    for (let q = from; q < n; q++) { if (q > from) ctx.lineTo(px(s.x[q]), py(s.y[q])); else ctx.moveTo(px(s.x[q]), py(s.y[q])); }
    ctx.stroke(); ctx.beginPath(); ctx.arc(w / 2, h / 2, 5, 0, 2 * Math.PI); ctx.fillStyle = run > 5 ? theme.surface : theme.text; ctx.fill(); ctx.stroke();
  }, [time, s, food, theme]);
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span className="xp-controls">
          <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" onClick={restart}>Restart</button>
        </span>
        <span>One cell in a dish where food, both M and E, is <Scrub value={food} min={0} max={1} step={0.05} digits={2} label="food level" onChange={setFood} /> everywhere. Both panels show the last {CELL_WIN} time units.</span>
      </div>}>
        <div ref={box} className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Its catalyst</h3>
            <div ref={traceBox} className="canvas-box"><canvas ref={traceCanvas} role="img" aria-label="The cell’s catalyst over time, and the level it is heading for" /></div>
            <div className="xp-panel-caption"><span>Blue: the catalyst C in the cell, now <b className="num">{c.toFixed(2)}</b>. Dashed: the level it settles at where food is {food.toFixed(2)}, <b className="num">{settled(food).toFixed(1)}</b>.</span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Its path</h3>
            <div ref={pathBox} className="canvas-box"><canvas ref={pathCanvas} role="img" aria-label="The cell’s recent path through the dish" /></div>
            <div className="xp-panel-caption"><span>The view follows the cell. Grid lines are 10 units apart. With this much catalyst it swims <b className="num">{run < 1 ? run.toFixed(3) : run.toFixed(0)}</b> units between tumbles, on average.</span></div>
          </div>
        </div>
      </Figure>
      <Goal done={starved} hint="Let the catalyst climb above 2 first. Then set the food to 0 and wait: the catalyst has to run almost all the way down.">Feed the cell until it stays put, then take the food away and wait until it swims off.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 2. crossing the food, and other ways to steer

export function CrossingFigure() {
  const theme = useTheme();
  const [back, setBack] = useState(false);
  const { x, c, settled: worthThere } = data.crossing;
  const values = useMemo(() => (back ? [...c].reverse() : c), [back, c]);
  return (
    <Figure caption={<div className="xf-cap">
      <span className="xp-controls" role="group" aria-label="Direction">
        <button className="btn small" aria-pressed={!back} onClick={() => setBack(false)}>Swim rightward →</button>
        <button className="btn small" aria-pressed={back} onClick={() => setBack(true)}>← Swim leftward</button>
      </span>
      <span>A cell carried straight across food centered at 0, at swimming speed. Dashed: the catalyst it would settle at if it stayed at each place. Blue: the catalyst it has as it passes.</span>
    </div>}>
      <h3 className="xp-panel-title">Swimming across the food</h3>
      <LineChart x={x} height={260} yRange={[0, 12]} xLabel="position" yLabel="catalyst" legend={false}
        series={[{ label: 'if it stayed there', values: worthThere, color: theme.series[CHEMICAL_COLOR.worth], dash: [5, 4], width: 2 }, { label: 'as it passes', values, color: theme.series[0], width: 2.5 }]} />
    </Figure>
  );
}

const MANY = thousands(data.cells);
const caseOf = (w: WorldName, s: Steering = 'metabolism') => data.cases.find((c) => c.world === w && c.steering === s)!;

function CellMap({ map, top, label }: { map: number[]; top: number; label: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(square, (ctx, w) => { const size = square(w); ctx.translate((w - size) / 2, 0); drawMap(ctx, size, theme, map, top); }, [map, top, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

const STEERINGS: { id: Steering; name: string; what: string }[] = [
  { id: 'metabolism', name: 'Its metabolism', what: 'Each cell tumbles by its own catalyst.' },
  { id: 'sensor', name: 'A sensor', what: 'Each cell tumbles by the food level where it is, at that instant. Swimming cells that reach a wall slide along it, so many end up there.' },
  { id: 'memory', name: 'A sensor with a memory', what: 'Each cell tumbles by the food level it has met lately, averaged over about 200 time units.' },
];

export function SteeringFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  const st = STEERINGS[k], many = caseOf('food', st.id), d = many.distance[0];
  const live = useColony(WORLDS.food, st.id, box);
  return (
    <Figure wide caption={<div className="xf-cap">
      <span className="xp-controls" role="group" aria-label="What sets the tumbling">
        <PlayButtons live={live} onRestart={() => live.restart(WORLDS.food, st.id)} />
        {STEERINGS.map((s, i) => <button key={s.id} className="btn small" aria-pressed={i === k} onClick={() => { setK(i); live.restart(WORLDS.food, s.id); }}>{s.name}</button>)}
      </span>
      <span>{st.what} All three are set to tumble equally often once settled in one place.</span>
    </div>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The dish</h3>
          <Dish live={live} label="Cells steered in the chosen way, in a dish shaded by food" />
          <div className="xp-panel-caption"><span><Swatch slot={CHEMICAL_COLOR.food}>food</Swatch> <CellKey /></span><span>{live.over ? 'The end of the trial.' : <>Time {thousands(live.time)} of {thousands(TRIAL)}.</>}</span></div>
        </div>
        <div>
          <h3 className="xp-panel-title">{MANY} cells at the end</h3>
          <CellMap map={many.maps[2]} top={50} label={`Where ${MANY} cells are at the end of a trial`} />
          <div className="xp-panel-caption"><span>From {data.trials} trials run ahead of time; darker is more cells. Mean distance from the food: <b className="num">{d[0].mean.toFixed(0)}</b> units at the start, <b className="num">{d[2].mean.toFixed(0)}</b> at the end.</span></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3-5. the paper's other worlds

const MOMENTS = ['Start', 'Halfway', 'End'];
interface Setting { id: WorldName; name: string; what: string; keys: [number, string][]; add?: string }

function WorldFigure({ settings, startShade = 'chemicals', carriers = false, onTick, children }: { settings: Setting[]; startShade?: Shade; carriers?: boolean; onTick?: (co: Colony, id: WorldName) => void; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  const [moment, setMoment] = useState(2);
  const [shade, setShade] = useState<Shade>(startShade);
  const [only, setOnly] = useState(false);
  const set = settings[k], many = caseOf(set.id), split = 'carrying' in many ? many.carrying : undefined;
  const id = set.id;
  const live = useColony(WORLDS[id], 'metabolism', box, { onTick: useCallback((co: Colony) => onTick?.(co, id), [onTick, id]) });
  const filled = useCallback((co: Colony, i: number) => co.inside.M[i] >= 0.5, []);
  return (
    <Figure wide caption={<div className="xf-cap">
      <span className="xp-controls">
        <PlayButtons live={live} onRestart={() => live.restart(WORLDS[id], 'metabolism')} />
        {settings.length > 1 && <span className="xp-controls" role="group" aria-label="World">{settings.map((s, i) => <button key={s.id} className="btn small" aria-pressed={i === k} onClick={() => { setK(i); live.restart(WORLDS[s.id], 'metabolism'); }}>{s.name}</button>)}</span>}
      </span>
      <span>{set.what}</span>
      {children}
    </div>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The dish</h3>
          <Dish live={live} shade={shade} filled={carriers ? filled : undefined} label={`A dish of cells. ${set.what}`} />
          <div className="xp-panel-caption">
            <span>{shade === 'worth' ? <Swatch slot={CHEMICAL_COLOR.worth}>what a place is worth to a cell that stays there</Swatch> : set.keys.map(([slot, name]) => <Swatch key={slot} slot={slot}>{name}</Swatch>)}</span>
            <span>{carriers ? <><i className="xmb-cell on" /> carrying M <i className="xmb-cell" /> without</> : <CellKey />}</span>
            {!carriers && <label className="chip"><input type="checkbox" checked={shade === 'worth'} onChange={(e) => setShade(e.target.checked ? 'worth' : 'chemicals')} /> shade by what each place is worth to a cell</label>}
            <span className="xp-readout">{live.over ? 'The end of the trial.' : <>Time {thousands(live.time)} of {thousands(TRIAL)}.</>} {set.add && (live.added ? 'The poison is in.' : <button className="btn small" onClick={live.addNow}>{set.add}</button>)}</span>
          </div>
        </div>
        <div>
          <h3 className="xp-panel-title">{MANY} cells</h3>
          <CellMap map={only && split ? split.maps[moment] : many.maps[moment]} top={50} label={`Where ${MANY} cells are: ${MOMENTS[moment]}`} />
          <div className="xp-panel-caption">
            <span className="xp-controls" role="group" aria-label="When">{MOMENTS.map((m, i) => <button key={m} className="btn small" aria-pressed={i === moment} onClick={() => setMoment(i)}>{m}</button>)}</span>
            {split && <label className="chip"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> only cells carrying M</label>}
            <span>From {data.trials} trials run ahead of time; darker is more cells.{set.add ? ' The poison goes in just after halfway.' : ''}</span>
          </div>
        </div>
      </div>
    </Figure>
  );
}

const FOOD: [number, string] = [CHEMICAL_COLOR.food, 'food'], POISON: [number, string] = [CHEMICAL_COLOR.poison, 'poison'];
const COUNTS: Setting[] = [
  { id: 'plenty', name: 'Plenty of something else', what: 'The same food as before, and a second kind of food everywhere, at half the first’s peak.', keys: [FOOD, [CHEMICAL_COLOR.second, 'second food']] },
  { id: 'two', name: 'Two foods, one spoiled', what: 'A different food in each of two corners. Halfway through, a poison that binds the first food’s E goes in everywhere.', keys: [FOOD, [CHEMICAL_COLOR.second, 'second food'], POISON], add: 'Add the poison now' },
  { id: 'poison', name: 'Poison in the food', what: 'Food at half strength everywhere. Halfway through, the poison goes in around one place.', keys: [FOOD, POISON], add: 'Add the poison now' },
];

export function CountsFigure() {
  const [cleared, setCleared] = useState(false);
  const onTick = useCallback((co: Colony, id: WorldName) => { if (id === 'poison' && co.added && distances(co, 100, 0).filter((d) => d < 50).length <= 2) setCleared(true); }, []);
  return (
    <>
      <WorldFigure settings={COUNTS} onTick={onTick} />
      <Goal done={cleared} hint="Choose “Poison in the food”, add the poison, and let the trial run on. Cells there have to use up the catalyst they have first.">Clear all but two of the cells from within 50 units of the poison’s center.</Goal>
    </>
  );
}

const HISTORY: Setting[] = [{ id: 'history', name: '', what: 'M lies only in a strip along the left edge, and E only around the middle of the right edge. The cells start without M.', keys: [[CHEMICAL_COLOR.food, 'E'], [CHEMICAL_COLOR.apart, 'M']] }];
export function HistoryFigure() { return <WorldFigure settings={HISTORY} carriers />; }

const MIXTURE: Setting[] = [{ id: 'mixture', name: '', what: 'E increases to the right, M increases upward, and there is poison around one place in the upper right.', keys: [[CHEMICAL_COLOR.food, 'E'], [CHEMICAL_COLOR.apart, 'M'], POISON] }];
export function MixtureFigure() { return <WorldFigure settings={MIXTURE} startShade="worth" />; }
