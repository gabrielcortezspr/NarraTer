import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInternalNode, useStore, type InternalNode } from "@xyflow/react";
import { midpoint, ropePath, type Rect, type Vec } from "@/lib/rope";
import { centreOf, near, quillLine } from "@/lib/quill";
import { inkOutline, seedOf, NIB, BLEED } from "@/lib/ink";
import { entering } from "@/lib/entrance";

// Draws the line of one connection with the narrator's quill (src/lib/quill.ts,
// D42): from one name to the other, around the cards in between. When a node
// moves, the stroke glides to its new place (a quick ease, no sway) and is
// written straight into the SVG elements registered with the refs (no React
// render per frame). A line that appears while the narrator watches is
// written in: `writing` is true for the time the pen takes (WRITE_MS).

const rectOf = (n: InternalNode | undefined): Rect | null => {
  if (!n) return null;
  const w = n.measured?.width ?? n.width ?? 0;
  const h = n.measured?.height ?? n.height ?? 0;
  if (!w || !h) return null;
  const p = n.internals.positionAbsolute;
  return { x: p.x, y: p.y, w, h };
};

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** How long the pen takes to write a new line, after the card it reaches has risen. */
export const WRITE_MS = 1100;
export const WRITE_DELAY_MS = 380;

export function useQuill(id: string, source: string, target: string, nib: number = NIB.dialogue) {
  const src = rectOf(useInternalNode(source));
  const tgt = rectOf(useInternalNode(target));

  // The boxes of the other nodes near this line, as a stable string key: it
  // re-renders only when one of them moves (a drag across the desk doesn't
  // recompute every line in the scene)
  const obstacleKey = useStore((s) => {
    const a = rectOf(s.nodeLookup.get(source));
    const b = rectOf(s.nodeLookup.get(target));
    if (!a || !b) return "";
    const na = centreOf(a), nb = centreOf(b);
    let key = "";
    s.nodeLookup.forEach((n) => {
      if (n.hidden || n.id === source || n.id === target) return;
      const r = rectOf(n);
      if (r && near(r, na, nb)) key += `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)};`;
    });
    return key;
  });
  const others = useMemo<Rect[]>(
    () =>
      obstacleKey
        .split(";")
        .filter(Boolean)
        .map((e) => {
          const [x, y, w, h] = e.split(",").map(Number);
          return { x, y, w, h };
        }),
    [obstacleKey]
  );

  const seed = useMemo(() => seedOf(`${source}|${target}`), [source, target]);
  const goal = useMemo(() => (src && tgt ? quillLine(src, tgt, others) : null), [
    src?.x, src?.y, src?.w, src?.h, tgt?.x, tgt?.y, tgt?.w, tgt?.h, others, // eslint-disable-line react-hooks/exhaustive-deps
  ]);

  const cur = useRef<Vec[] | null>(null);
  if (!cur.current && goal) cur.current = goal.map((p) => ({ ...p }));

  const paths = useRef(new Set<SVGPathElement>());
  const mids = useRef(new Set<SVGGElement>());
  const inks = useRef(new Set<SVGPathElement>());
  const bleeds = useRef(new Set<SVGPathElement>());
  const raf = useRef<number | null>(null);

  const draw = useCallback(() => {
    const pts = cur.current;
    if (!pts) return;
    const d = ropePath(pts);
    paths.current.forEach((el) => (el.isConnected ? el.setAttribute("d", d) : paths.current.delete(el)));
    const m = midpoint(pts);
    mids.current.forEach((el) =>
      el.isConnected ? el.setAttribute("transform", `translate(${m.x.toFixed(1)},${m.y.toFixed(1)})`) : mids.current.delete(el)
    );
    if (inks.current.size) {
      const o = inkOutline(pts, seed, nib);
      inks.current.forEach((el) => (el.isConnected ? el.setAttribute("d", o) : inks.current.delete(el)));
    }
    if (bleeds.current.size) {
      const o = inkOutline(pts, seed, nib + BLEED);
      bleeds.current.forEach((el) => (el.isConnected ? el.setAttribute("d", o) : bleeds.current.delete(el)));
    }
  }, [seed, nib]);

  // Glide the stroke to the new layout: an ease toward the goal, then sleep
  useEffect(() => {
    if (!goal || !cur.current) return;
    if (cur.current.length !== goal.length || reducedMotion()) {
      cur.current = goal.map((p) => ({ ...p }));
      draw();
      return;
    }
    const tick = () => {
      const pts = cur.current!;
      let moved = 0;
      for (let i = 0; i < pts.length; i++) {
        // The ends follow their nodes exactly; the middle catches up
        const k = i === 0 || i === pts.length - 1 ? 1 : 0.28;
        const dx = (goal[i].x - pts[i].x) * k, dy = (goal[i].y - pts[i].y) * k;
        pts[i].x += dx;
        pts[i].y += dy;
        moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
      }
      draw();
      raf.current = moved > 0.15 ? requestAnimationFrame(tick) : null;
    };
    if (raf.current != null) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  }, [goal, draw]);

  useEffect(() => () => { if (raf.current != null) cancelAnimationFrame(raf.current); }, []);

  // A line entering the scene now: the pen writes it (CSS, index.css)
  const [writing, setWriting] = useState(() => entering(`edge:${id}`));
  useEffect(() => {
    if (!writing) return;
    const t = window.setTimeout(() => setWriting(false), WRITE_DELAY_MS + WRITE_MS + 100);
    return () => window.clearTimeout(t);
  }, [writing]);

  const reg = (set: React.MutableRefObject<Set<SVGPathElement>>) => (el: SVGPathElement | null) => {
    if (el) set.current.add(el);
  };
  const pathRef = useCallback(reg(paths), []); // eslint-disable-line react-hooks/exhaustive-deps
  const inkRef = useCallback(reg(inks), []); // eslint-disable-line react-hooks/exhaustive-deps
  const bleedRef = useCallback(reg(bleeds), []); // eslint-disable-line react-hooks/exhaustive-deps
  const midRef = useCallback((el: SVGGElement | null) => { if (el) mids.current.add(el); }, []);

  const pts = cur.current;
  const d = pts ? ropePath(pts) : "";
  const mid = pts ? midpoint(pts) : { x: 0, y: 0 };
  const ink = pts ? inkOutline(pts, seed, nib) : "";
  const bleed = pts ? inkOutline(pts, seed, nib + BLEED) : "";
  return { ready: !!(src && tgt), d, mid, ink, bleed, writing, pathRef, midRef, inkRef, bleedRef };
}
