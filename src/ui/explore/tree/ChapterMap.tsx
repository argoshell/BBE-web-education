// The home page's map of explorables, as chapters in the order of Beer's (2023) essay (docs/framing-review.md, F1). Each
// chapter is a panel with its claim, its explorables as outlines (./layout.ts) and the explorables proposed for it.
// Panels flow in columns on wide screens and one under another on phones. A node's corner shows what it builds on in
// earlier chapters (but CTRNNs, which most later chapters build on). A tap opens a card with the question, what it
// builds on and leads to, and a link in. Visited explorables and met goals come from this browser's progress
// (../progress.ts).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  chapterOf, chapterRoots, chapters, childrenInChapter, earlierPrereqs, explorableById, leadsTo, mapStart,
  type Chapter, type ExplorableEntry,
} from '../catalog';
import { nodeStatus, readProgress, type Progress } from '../progress';
import { Rich } from '../Rich';
import { labById } from '../../labs/catalog';
import { ExplorableIcon } from './icons';
import { layoutChapter, NARROW, WIDE, type HeightOf, type Metrics, type NodeBox, type SectionLayout, type TreeMode } from './layout';
import { lineCount, statusText, useOnScreen, useWidth } from './mapUtil';
import './tree.css';

/** Map widths below this lay out as on a phone. */
const NARROW_BELOW = 600;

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

/** An explorable that a node builds on, as a small still copy of its icon. */
function Mark({ id }: { id: string }) {
  return (
    <span className="xt-also-mark" title={`Builds on ${explorableById.get(id)!.short}, chapter ${chapterOf(id) + 1}`}>
      <ExplorableIcon id={id} size={20} />
    </span>
  );
}

function ChapterNode({ n, mode, progress, onOpen }: { n: NodeBox; mode: TreeMode; progress: Progress; onOpen: (id: string) => void }) {
  const entry = explorableById.get(n.id)!;
  const s = nodeStatus(n.id, entry.requires, progress);
  const st = statusText(s, n.id === mapStart);
  const narrow = mode === 'narrow';
  const icon = narrow ? NARROW.icon : WIDE.icon;
  const marks = earlierPrereqs(n.id);
  const label = [
    entry.title,
    ...(entry.draft ? ['draft'] : []),
    ...marks.map((r) => `builds on ${explorableById.get(r)!.short}`),
    ...(st.text ? [st.text.replace('✓ ', '')] : []),
  ].join(', ');
  return (
    <button type="button" aria-haspopup="dialog"
      className={`xt-node${narrow ? ' narrow' : ''}${s.visited ? ' visited' : ''}${st.on ? ' next' : ''}`}
      style={{ left: n.x, top: n.y, width: n.w, height: n.h }} aria-label={label} onClick={() => onOpen(n.id)}>
      <span className="xt-icon-box" style={{ width: icon, height: icon }}><ExplorableIcon id={n.id} size={icon - 6} /></span>
      <span className="xt-node-text">
        <span className="xt-node-title">{entry.short}</span>
        {st.text && <span className={`xt-node-status${st.on ? ' on' : ''}`}>{st.text}</span>}
      </span>
      {marks.length > 0 && (
        // Inside the node, so that a tap on it opens the card and a hover names what it builds on
        <span className="xt-also" aria-hidden>{marks.map((r) => <Mark key={r} id={r} />)}</span>
      )}
      {entry.draft && <span className="xt-draft" aria-hidden>Draft</span>}
    </button>
  );
}

function ChapterPanel({ c, num, mode, progress, paused, onOpen }: {
  c: Chapter; num: number; mode: TreeMode; progress: Progress; paused: boolean; onOpen: (id: string) => void;
}) {
  const { ref: seen, on } = useOnScreen<HTMLElement>();
  const { ref, width } = useWidth();
  const layout = useMemo(() => {
    if (!width) return null;
    const font = `600 14px ${getComputedStyle(document.body).fontFamily}`;
    // A node: 1px borders, padding, the icon and a gap; the name's lines are 17.5px and a status line adds
    // 1px + 16.8px (tree.css)
    const heightOf: HeightOf = (id: string, w: number, m: Metrics) => {
      const e = explorableById.get(id)!;
      const avail = w - 2 - 2 * m.pad - m.icon - m.gap;
      const status = statusText(nodeStatus(id, e.requires, progress), id === mapStart).text;
      return 2 + 2 * m.pad + lineCount(e.short, avail, font) * 17.5 + (status ? 17.8 : 0);
    };
    return layoutChapter(chapterRoots(c), childrenInChapter(c), width, mode, heightOf);
  }, [width, mode, c, progress]);
  return (
    // Icons pause off screen and behind the card
    <section ref={seen} className={`xc-chapter${paused || !on ? ' xt-paused' : ''}`} aria-labelledby={`xc-h-${c.id}`}>
      <div className="xc-head">
        <span className="xc-num" aria-hidden>{num}</span>
        <div>
          <div className="xc-kicker">Chapter {num} · Beer (2023) {c.essay}{c.with && ` · ${c.with}`}</div>
          <h2 id={`xc-h-${c.id}`}>{c.title}</h2>
          <p>{c.claim}</p>
        </div>
      </div>
      {c.members.length > 0 && (
        <div ref={ref}>
          <Canvas id={c.id} layout={layout}>{(n) => <ChapterNode n={n} mode={mode} progress={progress} onOpen={onOpen} />}</Canvas>
        </div>
      )}
      {c.planned.length > 0 && (
        <div className="xc-planned">
          <span className="xc-planned-label">Planned</span>
          {c.planned.map((p) => <span key={p} className="xc-ghost">{p}</span>)}
        </div>
      )}
    </section>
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
              <div className="xt-card-kicker">{e.draft && <span className="xp-draft">Draft</span>}<Rich text={e.source} /></div>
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
            {e.lab && <a className="xt-lab" href={`#/${e.lab}`}>Open the lab: <Rich text={labById(e.lab)?.name ?? e.lab} /> →</a>}
          </div>
        </div>
      )}
    </dialog>
  );
}

export function ChapterMap() {
  const [progress] = useState(() => readProgress());
  const [open, setOpen] = useState<string | null>(null);
  const { ref, width } = useWidth();
  const onClose = useCallback(() => setOpen(null), []);
  const mode: TreeMode = width && width < NARROW_BELOW ? 'narrow' : 'wide';
  return (
    <div ref={ref} className="xc-map">
      <div className="xc-chapters">
        {width > 0 && chapters.map((c, i) => (
          <ChapterPanel key={c.id} c={c} num={i + 1} mode={mode} progress={progress} paused={open !== null} onOpen={setOpen} />
        ))}
      </div>
      <p className="xt-legend">
        <span>
          <span className="xt-also-mark" aria-hidden><ExplorableIcon id="ashby3" size={20} /></span>
          on a corner: it builds on that explorable, from an earlier chapter
        </span>
        <span><span className="xc-ghost">Dashed</span> proposed for the chapter, not built yet</span>
      </p>
      <Card id={open} progress={progress} onOpen={setOpen} onClose={onClose} />
    </div>
  );
}
