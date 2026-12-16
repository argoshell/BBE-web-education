// The home page's map of explorables: numbered steps to start on, then the branches after the last step, in any order
// (./layout.ts). Each node is an animated icon and a short name; a tap opens a card with the question, what it builds on
// and leads to, and a link in. Visited explorables and met goals come from this browser's progress (../progress.ts).
// What follows an explorable in a branch folds away, and stays folded (./folds.ts).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { alsoSteps, childrenOf, explorableById, homeMap, leadsTo, type ExplorableEntry } from '../catalog';
import { nodeStatus, readProgress, type NodeStatus, type Progress } from '../progress';
import { descendants, readFolds, shownChildren, writeFolds } from './folds';
import { Rich } from '../Rich';
import { labById } from '../../labs/catalog';
import { ExplorableIcon } from './icons';
import { layoutBranches, layoutStart, NARROW, startPath, WIDE, type HeightOf, type Metrics, type NodeBox, type SectionLayout } from './layout';
import './tree.css';

const kids = (id: string) => childrenOf(id).map((e) => e.id);
const PATH = startPath(homeMap.root, kids);
const BRANCHES = kids(PATH[PATH.length - 1]);
const onPath = new Set(PATH);
/** Branches fold after any explorable with children; the steps don't. */
const foldable = (id: string) => !onPath.has(id) && kids(id).length > 0;
/** The steps that an explorable in the branches also builds on, for the legend: in order, each once. */
const MARKED_STEPS = [...new Set(BRANCHES.flatMap((b) => [b, ...descendants(b, kids)]).flatMap((id) => alsoSteps(id, PATH)))].sort((a, b) => a - b);

function statusText(s: NodeStatus, isRoot: boolean): { text: string; on: boolean } {
  if (s.visited) return { text: s.goalsSeen ? `✓ ${s.goalsMet} of ${s.goalsSeen} goals` : '✓ Visited', on: false };
  if (s.next) return { text: 'Next', on: true };
  if (isRoot) return { text: 'Start here', on: true };
  return { text: '', on: false };
}

/** Width of an element, followed as it changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/** Whether an element is on screen (icons animate only then). */
function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, on };
}

// Text measured as the browser will set it, so that a row grows to fit a name that wraps
let measurer: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string, font: string): number {
  if (measurer === undefined) measurer = document.createElement('canvas').getContext('2d');
  if (!measurer) return 0;
  measurer.font = font;
  return measurer.measureText(text).width;
}
/** Lines a name takes, wrapped at spaces in a box this wide (a word wider than the box is broken). */
function lineCount(text: string, avail: number, font: string): number {
  let lines = 1, line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (!line || textWidth(next, font) <= avail) { line = next; continue; }
    lines += 1; line = word;
  }
  // Words too wide for the box break inside themselves
  for (const word of text.split(' ')) lines += Math.max(0, Math.ceil(textWidth(word, font) / avail) - 1);
  return lines;
}

/** A section of the map: a heading, a line on what it holds, and its nodes; icons pause off screen and behind the card. */
function Section({ id, title, blurb, paused, children }: { id: string; title: string; blurb: string; paused: boolean; children: ReactNode }) {
  const { ref, on } = useOnScreen<HTMLElement>();
  return (
    <section ref={ref} className={`xt-tree${paused || !on ? ' xt-paused' : ''}`} aria-labelledby={`xt-h-${id}`}>
      <div className="xt-tree-head">
        <h2 id={`xt-h-${id}`}>{title}</h2>
        <p><Rich text={blurb} /></p>
      </div>
      {children}
    </section>
  );
}

/** Nodes over their connectors. */
function Canvas({ id, layout, children }: { id: string; layout: SectionLayout | null; children: (n: NodeBox) => ReactNode }) {
  const marker = `xt-arrow-${id}`;
  return (
    <div className="xt-canvas" style={{ height: layout?.height ?? 0 }}>
      {layout && (
        <>
          <svg className="xt-edges" width={layout.width} height={layout.height} aria-hidden>
            <defs>
              <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M2 1L9 5L2 9" />
              </marker>
            </defs>
            {layout.edges.map((e) => <path key={e.to} d={e.d} markerEnd={`url(#${marker})`} />)}
          </svg>
          <ul role="list" className="xt-nodes">
            {layout.nodes.map((n) => <li key={n.id}>{children(n)}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}

/** A step that a branch also builds on, as a small still copy of that step's icon. */
function StepMark({ step, title }: { step: number; title?: string }) {
  return <span className="xt-also-mark" title={title} aria-hidden><ExplorableIcon id={PATH[step - 1]} size={20} /></span>;
}

/** One explorable's node, with its step number on the path, or the steps it also builds on, and a fold knob. */
function MapNode({ n, narrow, progress, step, folded, onFold, onOpen }: {
  n: NodeBox; narrow: boolean; progress: Progress; step?: number;
  folded: Set<string>; onFold: (id: string, fold: boolean) => void; onOpen: (id: string) => void;
}) {
  const entry = explorableById.get(n.id)!;
  const s = nodeStatus(n.id, entry.requires, progress);
  const st = statusText(s, n.id === homeMap.root);
  const icon = narrow ? NARROW.icon : WIDE.icon;
  const also = alsoSteps(n.id, PATH);
  const below = foldable(n.id) ? descendants(n.id, kids) : [];
  const isFolded = folded.has(n.id);
  // A folded branch that holds a next explorable says so
  const nextInside = isFolded && below.some((k) => nodeStatus(k, explorableById.get(k)!.requires, progress).next);
  const many = below.length === 1 ? 'the explorable' : `the ${below.length} explorables`;
  const label = [
    step ? `Step ${step}: ${entry.title}` : entry.title,
    ...also.map((k) => `also builds on ${explorableById.get(PATH[k - 1])!.short}`),
    ...(st.text ? [st.text.replace('✓ ', '')] : []),
  ].join(', ');
  return (
    <>
      <button type="button" aria-haspopup="dialog"
        className={`xt-node${narrow ? ' narrow' : ''}${s.visited ? ' visited' : ''}${st.on ? ' next' : ''}${below.length ? ' has-kids' : ''}`}
        style={{ left: n.x, top: n.y, width: n.w, height: n.h }} aria-label={label} onClick={() => onOpen(n.id)}>
        <span className="xt-icon-box" style={{ width: icon, height: icon }}><ExplorableIcon id={n.id} size={icon - 6} /></span>
        <span className="xt-node-text">
          <span className="xt-node-title">{entry.short}</span>
          {st.text && <span className={`xt-node-status${st.on ? ' on' : ''}`}>{st.text}</span>}
        </span>
        {also.length > 0 && (
          // Inside the node, so that a tap on it opens the card and a hover names the step
          <span className="xt-also" aria-hidden>
            {also.map((k) => <StepMark key={k} step={k} title={`Also builds on ${explorableById.get(PATH[k - 1])!.short}`} />)}
          </span>
        )}
      </button>
      {step && <span className="xt-step" style={{ left: n.x, top: n.y }} aria-hidden>{step}</span>}
      {below.length > 0 && (
        // At the node's right end, where its branch leaves
        <button type="button" className={`xt-fold${isFolded ? ' folded' : ''}${nextInside ? ' on' : ''}`}
          style={{ left: n.x + n.w - 6, top: n.y + n.h / 2 }}
          aria-expanded={!isFolded}
          aria-label={`${isFolded ? 'Show' : 'Fold away'} ${many} after ${entry.short}`}
          title={`${isFolded ? 'Show' : 'Fold away'} ${many} after ${entry.short}`}
          onClick={() => onFold(n.id, !isFolded)}>
          {isFolded ? `+${below.length}` : <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M2.5 6h7" /></svg>}
        </button>
      )}
    </>
  );
}

function Chips({ label, entries, onOpen }: { label: string; entries: ExplorableEntry[]; onOpen: (id: string) => void }) {
  if (!entries.length) return null;
  return (
    <div className="xt-rel">
      <span>{label}</span>
      {entries.map((e) => (
        <button key={e.id} type="button" className="xt-chip" onClick={() => onOpen(e.id)}>
          <ExplorableIcon id={e.id} size={20} />{e.short}
        </button>
      ))}
    </div>
  );
}

/** The card for one explorable, as a modal dialog. */
function Card({ id, progress, onOpen, onClose }: { id: string | null; progress: Progress; onOpen: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (id && !d.open) d.showModal();
    if (!id && d.open) d.close();
  }, [id]);
  const e = id ? explorableById.get(id) : undefined;
  const s = e && nodeStatus(e.id, e.requires, progress);
  return (
    <dialog ref={ref} className="xt-dialog" aria-labelledby="xt-card-title" onClose={onClose}
      onClick={(ev) => { if (ev.target === ref.current) ref.current?.close(); }}>
      {e && (
        <div className="xt-card">
          <button type="button" className="xt-close" aria-label="Close" onClick={() => ref.current?.close()}>×</button>
          <div className="xt-card-top">
            <span className="xt-icon-box" style={{ width: 96, height: 96 }}><ExplorableIcon id={e.id} size={84} /></span>
            <div>
              <div className="xt-card-kicker"><Rich text={e.source} /></div>
              <h2 id="xt-card-title">{e.title}</h2>
              <p className="xt-card-sub"><Rich text={e.subtitle} /></p>
              {s?.visited && <div className="xt-card-status">{s.goalsSeen ? `Visited: ${s.goalsMet} of ${s.goalsSeen} goals met` : 'Visited'}</div>}
            </div>
          </div>
          <p className="q">{e.question}</p>
          <Chips label="Builds on" entries={e.requires.map((r) => explorableById.get(r)!)} onOpen={onOpen} />
          <Chips label="Leads to" entries={leadsTo(e.id)} onOpen={onOpen} />
          <div className="xt-actions">
            <a className="xt-start" href={`#/explore/${e.id}`}>{s?.visited ? 'Continue exploring →' : 'Start exploring →'}</a>
            {e.lab && <a className="xt-lab" href={`#/${e.lab}`}>Lab: <Rich text={labById(e.lab)?.name ?? e.lab} /></a>}
          </div>
        </div>
      )}
    </dialog>
  );
}

export function ExploreMap() {
  const [progress] = useState(() => readProgress());
  const [open, setOpen] = useState<string | null>(null);
  const [folded, setFolded] = useState(() => readFolds(foldable));
  const { ref, width } = useWidth();
  const onClose = useCallback(() => setOpen(null), []);
  const onFold = useCallback((id: string, fold: boolean) => {
    setFolded((f) => {
      const next = new Set(f);
      if (fold) next.add(id); else next.delete(id);
      writeFolds(next);
      return next;
    });
  }, []);
  const layouts = useMemo(() => {
    if (!width) return null;
    const font = `600 14px ${getComputedStyle(document.body).fontFamily}`;
    // A node: 1px borders, padding (more on the right beside a fold knob), the icon and a gap; the name's lines are
    // 17.5px and a status line adds 1px + 16.8px (tree.css)
    const heightOf: HeightOf = (id: string, w: number, m: Metrics) => {
      const e = explorableById.get(id)!;
      const avail = w - 2 - m.pad - (foldable(id) ? m.knob : m.pad) - m.icon - m.gap;
      const status = statusText(nodeStatus(id, e.requires, progress), id === homeMap.root).text;
      return 2 + 2 * m.pad + lineCount(e.short, avail, font) * 17.5 + (status ? 17.8 : 0);
    };
    return {
      start: layoutStart(PATH, width, heightOf),
      branches: layoutBranches(BRANCHES, shownChildren(folded, kids), width, heightOf, kids),
    };
  }, [width, folded, progress]);
  const paused = open !== null;
  const node = (narrow: boolean, step?: (id: string) => number) => (n: NodeBox) => (
    <MapNode n={n} narrow={narrow} progress={progress} step={step?.(n.id)} folded={folded} onFold={onFold} onOpen={setOpen} />
  );
  return (
    <div ref={ref} className="xt-map">
      <Section id="start" {...homeMap.start} paused={paused}>
        <Canvas id="start" layout={layouts?.start ?? null}>{node(layouts?.start.mode === 'narrow', (id) => PATH.indexOf(id) + 1)}</Canvas>
      </Section>
      <Section id="branches" {...homeMap.branches} paused={paused}>
        <Canvas id="branches" layout={layouts?.branches ?? null}>{node(layouts?.branches.mode === 'narrow')}</Canvas>
        {MARKED_STEPS.length > 0 && (
          <p className="xt-legend">
            {MARKED_STEPS.map((k) => (
              <span key={k}><StepMark step={k} /> also builds on step {k}, {explorableById.get(PATH[k - 1])!.short}</span>
            ))}
          </p>
        )}
      </Section>
      <Card id={open} progress={progress} onOpen={setOpen} onClose={onClose} />
    </div>
  );
}
