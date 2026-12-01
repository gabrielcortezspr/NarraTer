// The connections are drawn as fountain-pen ink on the narrator's desk (D36):
// a filled outline whose width varies like a nib's (it lands, thins, lifts),
// computed along the rope's points (src/lib/rope.ts, D18) with perfect-freehand.
import { getStroke } from "perfect-freehand";
import type { Vec } from "@/lib/rope";

/** Nibs, from the main line to the faintest one (docs/design.md, "O grafo"). */
export const NIB = {
  /** A line of dialogue between two characters */
  dialogue: 4.6,
  /** A plain connection: character ↔ portal, files, attachment */
  fine: 2.8,
} as const;

/** How much wider the bleed outline is than the nib (the ink spreading). */
export const BLEED = 2.2;

/** A stable number in [0, 1) per edge, so each stroke has its own hand. */
export function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

function lengthOf(pts: Vec[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return l;
}

/** The nib's outline along the rope: full where the pen lands, thinner in the
    middle, a slow wobble of pressure, a taper where it lifts. The dip and the
    taper follow the length, so a short line doesn't become a needle. */
export function inkOutline(pts: Vec[], seed: number, size: number = NIB.dialogue): string {
  if (pts.length < 2) return "";
  const n = pts.length;
  const len = lengthOf(pts);
  // Short lines: less dip in the middle (a short stroke is drawn evenly)
  const dip = Math.min(0.4, len / 900);
  const input = pts.map((p, i) => {
    const t = i / (n - 1);
    const base = 0.92 - dip * Math.sin(Math.PI * t) + 0.08 * t;
    const wobble = 0.08 * Math.sin(t * Math.PI * (2 + seed * 3) + seed * 6.28);
    return [p.x, p.y, Math.min(1, Math.max(0.25, base + wobble))];
  });
  const outline = getStroke(input, {
    size,
    thinning: 0.6,
    smoothing: 0.6,
    streamline: 0.2,
    simulatePressure: false,
    // The pen lands full (no taper at the start), lifts with a taper
    start: { taper: 0, cap: true },
    end: { taper: Math.min(22, len * 0.12), cap: true },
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
