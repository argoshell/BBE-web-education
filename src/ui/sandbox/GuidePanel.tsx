// The sandbox's guide: what the open model is and what to try with it, and an exercise that goes through the views
// in the order of a dynamical analysis, from equations to an explanation.

import type { ReactNode } from 'react';
import type { LibraryEntry, ViewId } from '../../sim/sandbox/library/types';
import { explorables } from '../explore/catalog';
import { Rich } from '../explore/Rich';
import { Guide, type GuideStep } from '../labs/Guide';
import { labs } from '../labs/catalog';
import { VIEW_NAMES } from './views';

interface Props {
  entry: LibraryEntry | undefined;
  /** True if the text is no longer the entry's own. */
  edited: boolean;
  step: number;
  onStep: (k: number) => void;
  onShow: (view: ViewId) => void;
  onPrepare: (view: ViewId) => void;
  onLoad: (id: string) => void;
  has: (id: string) => boolean;
}

function From({ entry }: { entry: LibraryEntry }) {
  if (entry.from?.kind === 'explorable') {
    const e = explorables.find((x) => x.id === entry.from!.id);
    return e ? <>From the explorable <a href={`#/explore/${e.id}`}><Rich text={e.title} /></a>.</> : null;
  }
  if (entry.from?.kind === 'lab') {
    const l = labs.find((x) => x.id === entry.from!.id);
    return l ? <>From the lab <a href={`#/${l.id}`}><Rich text={l.name} /></a>.</> : null;
  }
  return entry.source ? <>Source: {entry.source}.</> : null;
}

/** What the open library entry is, and what to try with it. */
export function EntryNotes({ entry, edited, onShow }: { entry: LibraryEntry; edited: boolean; onShow: (view: ViewId) => void }) {
  return (
    <div className="sb-entry">
      <h2>{entry.title}</h2>
      <p>{entry.about}</p>
      <p className="small secondary"><From entry={entry} />{entry.from && entry.source ? <> Source: {entry.source}.</> : null}{entry.differs && <> <b>What differs:</b> {entry.differs}</>}</p>
      {edited && <p className="small muted">The text has been changed since it was opened, so what follows may no longer hold.</p>}
      <h3>Things to try</h3>
      <ol className="sb-try">
        {entry.tryIt.map((t, k) => (
          <li key={k}><button className="btn small" onClick={() => onShow(t.view)}>{VIEW_NAMES[t.view]}</button> {t.text}</li>
        ))}
      </ol>
    </div>
  );
}

const Answer = ({ children }: { children: ReactNode }) => <details><summary>What to expect</summary><p>{children}</p></details>;

export function GuidePanel({ entry, edited, step, onStep, onShow, onPrepare, onLoad, has }: Props) {
  const load = (id: string, label: string) => (has(id) ? <button className="btn small" onClick={() => onLoad(id)}>{label}</button> : null);
  const steps: (GuideStep & { view?: ViewId })[] = [
    { title: 'Write down what changes', body: <>
      <p>A model here is a few lines of text. Each state gets one line saying how it changes: <code>x&apos; = …</code> for a rate of change, or <code>x(t+1) = …</code> for a next value. Any name given a plain number is a parameter and gets a slider. Open <b>Model</b> to read and edit the text; the list of what the language understands is at its foot.</p>
      <p>Start from something small: {load('van-der-pol', 'Open the van der Pol oscillator')}</p>
      <p>Two states, x and y, and one parameter, mu. Before running anything: what does the term <code>mu*(1 - x^2)*y</code> do when x is small, and when x is large?</p>
      <Answer>It is a friction whose sign depends on x. For |x| below 1 it pushes y the way y is already going (energy in); above 1 it opposes y (energy out). So small swings should grow and large ones shrink.</Answer>
    </> },
    { title: 'Run it and look', view: 'series', body: <>
      <p><b>Over time</b> shows each state through one run. Read off what the run settles to: a rest, a rhythm, or neither. The table gives each quantity’s lowest and highest values and its period over the second half of the run.</p>
      <p>Change where the run starts (in <b>Parameters</b>, or by a click in the portrait) and see whether the ending changes.</p>
      <Answer>For the van der Pol oscillator every start but the origin ends on the same rhythm: x between about −2 and 2, period about 6.66 when mu is 1. One run is one start, though. The remaining views are about all starts at once.</Answer>
    </> },
    { title: 'Find where it can rest', view: 'equilibria', body: <>
      <p><b>Resting states</b> lists every point where nothing changes, found by Newton’s method from many starts, and says what happens beside each: its eigenvalues tell whether a small displacement dies away, grows, or turns.</p>
      <p>How many resting states does the oscillator have, and is it stable? Now lower mu below 0.</p>
      <Answer>One, at the origin, with eigenvalues mu/2 ± i·√(1 − mu²/4): an unstable spiral for mu above 0, a stable one below. The sign of mu decides whether the origin sheds trajectories or collects them.</Answer>
    </> },
    { title: 'See the whole flow at once', view: 'portrait', body: <>
      <p>The <b>Portrait</b> plots one state against another. The colored curves are nullclines: along each, one of the two states is not changing, so a resting state is wherever they cross. The arrows show which way every other point moves. Click to add runs from other starts.</p>
      <p>Add a run from inside the loop and one from far outside.</p>
      <Answer>Both wind onto the same closed curve: the limit cycle. The portrait is the explanation of the time series in step 2: the rhythm is not a property of one run but an object in the state space that draws runs in.</Answer>
    </> },
    { title: 'Turn a parameter until the picture changes', view: 'bifurcation', body: <>
      <p>Most changes of a parameter only bend the portrait. At special values its kind changes: resting states appear, vanish or lose their stability, rhythms are born. <b>Across a parameter</b> follows the resting states and rhythms along one parameter and names each such point.</p>
      <p>{load('fitzhugh-nagumo', 'Open the excitable cell')} Its parameter I is a steady input. Over what range of I does the cell fire repeatedly?</p>
      <Answer>Between two Hopf points, near I = 0.33 and I = 1.42. Below the first and above the second the resting state is stable and the cell is quiet. Click on a lettered point to put the parameter exactly there, then look at the portrait again.</Answer>
    </> },
    { title: 'Measure the rhythm', view: 'rhythm', body: <>
      <p><b>Rhythm</b> finds the limit cycle exactly (by Newton’s method on “come back to where you started”) and reports its period and its multipliers: the factors by which a small displacement from the cycle is multiplied after one turn. All below 1 in size (but for the one that is always 1) means the rhythm is stable.</p>
      <p>Set I = 0.5 for the excitable cell. How firmly is its rhythm held?</p>
      <Answer>Its second multiplier is tiny: after one turn, a displacement off the cycle is all but gone. A multiplier near 1 would mean a rhythm that takes many turns to recover from a push, the sign that a change of kind is near.</Answer>
    </> },
    { title: 'Ask which starts end where', view: 'basins', body: <>
      <p>When a system has more than one place to end, the state space is divided between them. <b>Basins</b> runs the model from a grid of starts and colors each by its ending.</p>
      <p>{load('double-well', 'Open the two wells')} Then compare the picture with the dotted curves in the portrait.</p>
      <Answer>The boundary between the two colors is exactly the pair of curves that lead into the saddle. A saddle attracts nothing in the long run, yet it organizes everything: which side of its incoming curves a start is on decides its fate.</Answer>
    </> },
    { title: 'Ask whether it can be predicted', view: 'chaos', body: <>
      <p>Some systems end on neither a rest nor a rhythm. <b>Predictability</b> measures the Lyapunov exponents (the average rates at which nearby states separate) and runs the model twice from starts a hundred-millionth apart.</p>
      <p>{load('lorenz', 'Open the Lorenz system')} How long until the two runs have nothing to do with each other?</p>
      <Answer>The largest exponent is about 0.9, so the distance grows tenfold every 2.5 time units or so: after about 23 units an error of 10⁻⁸ is as large as the attractor. The system is fully determined and still cannot be predicted far ahead.</Answer>
    </> },
    { title: 'Say it in words', body: <>
      <p>An analysis is finished when it can be told as a sentence of this shape: <i>the system has these attractors; starts in this region go to each; as this parameter passes this value, this attractor appears, vanishes or changes kind, and that is why the behavior changes.</i></p>
      <p>Now do it for a model of this site. The library holds the circuits behind the labs and the systems of the explorables, written out as equations, each with things to try. Or write your own model and work through the views in the same order.</p>
    </> },
  ];
  const view = steps[Math.min(step, steps.length - 1)].view;
  const go = (k: number) => { onStep(k); const v = steps[k]?.view; if (v) onPrepare(v); };
  return (
    <>
      {entry && <EntryNotes entry={entry} edited={edited} onShow={onShow} />}
      <Guide title="From equations to an explanation" note="Nine steps, about 20 minutes. Each step uses one view."
        intro={<p>The views of this page are the tools of a dynamical analysis, in the order they are usually reached for. This exercise goes through them once, on systems whose answers are known.</p>}
        steps={steps} step={step} onStep={go}
        viewName={view ? VIEW_NAMES[view] : undefined} onShowView={view ? () => onShow(view) : undefined}
        footer={<p className="small muted" style={{ marginTop: 12 }}>The order follows the standard practice of dynamical systems analysis, as in Strogatz’s <i>Nonlinear Dynamics and Chaos</i> and as Beer applies it to evolved agents.</p>} />
    </>
  );
}
