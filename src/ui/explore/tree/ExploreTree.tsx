// The home page's trees of explorables: each node is an animated icon and a short name; a tap opens a card with the
// question, what it builds on and leads to, and a link in. Visited explorables and met goals come from this
// browser's progress (../progress.ts).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { childrenOf, explorableById, leadsTo, trees, type ExplorableEntry } from '../catalog';
import { nodeStatus, readProgress, type NodeStatus, type Progress } from '../progress';
import { ExplorableIcon } from './icons';
import { layoutTree, NARROW, treeDepth, WIDE } from './layout';
import './tree.css';

const kids = (id: string) => childrenOf(id).map((e) => e.id);
const MAX_DEPTH = Math.max(...trees.map((t) => treeDepth(t.root, kids)));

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

function Tree({ root, title, blurb, progress, paused, onOpen }: {
  root: string; title: string; blurb: string; progress: Progress; paused: boolean; onOpen: (id: string) => void;
}) {
  const { ref, width } = useWidth();
  const { ref: seenRef, on } = useOnScreen<HTMLElement>();
  const layout = useMemo(() => (width ? layoutTree(root, kids, width, MAX_DEPTH) : null), [root, width]);
  const narrow = layout?.mode === 'narrow';
  const icon = narrow ? NARROW.icon : WIDE.icon;
  const markerId = `xt-arrow-${root}`;
  return (
    <section ref={seenRef} className={`xt-tree${paused || !on ? ' xt-paused' : ''}`} aria-labelledby={`xt-h-${root}`}>
      <div className="xt-tree-head">
        <h2 id={`xt-h-${root}`}>{title}</h2>
        <p>{blurb}</p>
      </div>
      <div ref={ref} className="xt-canvas" style={{ height: layout?.height ?? 0 }}>
        {layout && (
          <>
            <svg className="xt-edges" width={layout.width} height={layout.height} aria-hidden>
              <defs>
                <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M2 1L9 5L2 9" />
                </marker>
              </defs>
              {layout.edges.map((e) => <path key={e.to} d={e.d} markerEnd={`url(#${markerId})`} />)}
            </svg>
            <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {layout.nodes.map((n) => {
                const entry = explorableById.get(n.id)!;
                const s = nodeStatus(n.id, entry.requires, progress);
                const st = statusText(s, n.id === root);
                return (
                  <li key={n.id}>
                    <button type="button" aria-haspopup="dialog"
                      className={`xt-node${narrow ? ' narrow' : ''}${s.visited ? ' visited' : ''}${st.on ? ' next' : ''}`}
                      style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
                      aria-label={`${entry.title}${st.text ? `, ${st.text.replace('✓ ', '')}` : ''}`}
                      onClick={() => onOpen(n.id)}>
                      <span className="xt-icon-box" style={{ width: icon, height: icon }}><ExplorableIcon id={n.id} size={icon - 6} /></span>
                      <span className="xt-node-text">
                        <span className="xt-node-title">{entry.short}</span>
                        {st.text && <span className={`xt-node-status${st.on ? ' on' : ''}`}>{st.text}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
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
  const tree = e && trees.find((t) => t.root === rootOf(e.id));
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
              {tree && <div className="xt-card-kicker">{tree.title}</div>}
              <h2 id="xt-card-title">{e.title}</h2>
              {s?.visited && <div className="xt-card-status">{s.goalsSeen ? `Visited: ${s.goalsMet} of ${s.goalsSeen} goals met` : 'Visited'}</div>}
            </div>
          </div>
          <p className="q">{e.question}</p>
          <Chips label="Builds on" entries={e.requires.map((r) => explorableById.get(r)!)} onOpen={onOpen} />
          <Chips label="Leads to" entries={leadsTo(e.id)} onOpen={onOpen} />
          <div className="xt-actions">
            <a className="xt-start" href={`#/explore/${e.id}`}>{s?.visited ? 'Continue exploring →' : 'Start exploring →'}</a>
            {e.lab && <a className="xt-lab" href={`#/${e.lab}`}>Open the lab page</a>}
          </div>
        </div>
      )}
    </dialog>
  );
}

const rootOf = (id: string): string => {
  const e = explorableById.get(id);
  return e?.requires.length ? rootOf(e.requires[0]) : id;
};

export function ExploreTrees() {
  const [progress] = useState(() => readProgress());
  const [open, setOpen] = useState<string | null>(null);
  const onClose = useCallback(() => setOpen(null), []);
  return (
    <>
      {trees.map((t) => (
        <Tree key={t.root} {...t} progress={progress} paused={open !== null} onOpen={setOpen} />
      ))}
      <Card id={open} progress={progress} onOpen={setOpen} onClose={onClose} />
    </>
  );
}
