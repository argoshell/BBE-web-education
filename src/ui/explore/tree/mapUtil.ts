// Helpers for the home page's map (ChapterMap.tsx): a node's status line, an element's width and whether it is on
// screen, and how many lines a node's name takes.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NodeStatus } from '../progress';

export function statusText(s: NodeStatus, isRoot: boolean): { text: string; on: boolean } {
  if (s.visited) return { text: s.goalsSeen ? `✓ ${s.goalsMet} of ${s.goalsSeen} goals` : '✓ Visited', on: false };
  if (s.next) return { text: 'Next', on: true };
  if (isRoot) return { text: 'Start here', on: true };
  return { text: '', on: false };
}

/** Width of an element, followed as it changes. */
export function useWidth() {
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
export function useOnScreen<T extends Element>() {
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
export function lineCount(text: string, avail: number, font: string): number {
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
