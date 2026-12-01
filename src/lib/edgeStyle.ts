// How the connections between characters are drawn (PROTOTYPE, two candidates
// for the user to compare; docs/decisoes.md records the choice):
//   "rope"   the current quiet rope (D18): a thin, faint stroke;
//   "ink"    a fountain-pen trail: a filled outline whose width varies like a
//            nib's (lands, thins, lifts), dark ink at rest, wet accent ink when
//            a line of dialogue crosses it;
//   "string" a red twine on a cork board: pinned at both ends, twisted, with a
//            shadow on the paper.
// The rope physics (src/lib/rope.ts) is the same for all three; only the look
// changes. The choice lives in localStorage while it is a prototype.
import { create } from "zustand";
import { getStroke } from "perfect-freehand";
import type { Vec } from "@/lib/rope";

export type EdgeStyle = "rope" | "ink" | "string";
const KEY = "narrater.edgeStyle";

function read(): EdgeStyle {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "rope" || v === "ink" || v === "string") return v;
  } catch {
    /* no storage: the default */
  }
  return "rope";
}

export const useEdgeStyle = create<{ style: EdgeStyle; set: (s: EdgeStyle) => void }>((set) => ({
  style: read(),
  set: (style) => {
    try {
      localStorage.setItem(KEY, style);
    } catch {
      /* this session only */
    }
    set({ style });
  },
}));

/** A stable number in [0, 1) per edge, so each pen stroke has its own hand. */
export function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

/** The nib's outline along the rope's points: wider where the pen lands and
    lifts, a slow wobble in between (pressure), as a hand-drawn line. */
export function inkOutline(pts: Vec[], seed: number, size = 5): string {
  if (pts.length < 2) return "";
  const n = pts.length;
  const input = pts.map((p, i) => {
    const t = i / (n - 1);
    // Lands heavy, thins in the middle, a little heavier before it lifts
    const base = 0.95 - 0.55 * Math.sin(Math.PI * t) + 0.15 * t;
    const wobble = 0.12 * Math.sin(t * Math.PI * (3 + seed * 3) + seed * 6.28);
    return [p.x, p.y, Math.min(1, Math.max(0.15, base + wobble))];
  });
  const outline = getStroke(input, {
    size,
    thinning: 0.7,
    smoothing: 0.6,
    streamline: 0.2,
    simulatePressure: false,
    start: { taper: 6, cap: true },
    end: { taper: 18, cap: true },
  });
  if (outline.length < 3) return "";
  const [first, ...rest] = outline;
  let d = `M ${first[0].toFixed(1)} ${first[1].toFixed(1)}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x0, y0] = rest[i];
    const [x1, y1] = rest[i + 1];
    d += ` Q ${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`;
  }
  return d + " Z";
}
