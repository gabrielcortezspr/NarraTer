// The lines between characters are written by the narrator's quill (D42,
// docs/design.md "O grafo"): from one name to the other, an arc in a single
// stroke, the way one links two names on a page. Not a rope: nothing hangs
// or sways (that was D18, and it read as a copy of Maestri's ropes).
//
// Every node has one point where the pen rests: the nib, at the top-left,
// next to its name (`NIB_AT`). A line leaves one nib and lands on the other,
// bowing to the side that keeps it off the cards in between. Pure functions:
// the edge hook (useQuill) owns the state.
import { segmentHitsRect, type Rect, type Vec } from "@/lib/rope";

/** Where the pen rests on every node, from its top-left corner. The
    character's name plate is laid out around this point (TerminalTile). */
export const NIB_AT = { x: 12, y: 17 } as const;
/** The band at the top of a node that holds its name (the plate). */
export const PLATE_H = 36;

export const nibOf = (r: Rect): Vec => ({ x: r.x + NIB_AT.x, y: r.y + NIB_AT.y });

/** The part of an end node a line must not cross: the node minus its plate. */
export const bodyOf = (r: Rect): Rect => ({ x: r.x, y: r.y + PLATE_H, w: r.w, h: Math.max(0, r.h - PLATE_H) });

const SAMPLES = 28;
/** What a segment of stroke under a card costs, in px of stroke length. */
const CROSS = 350;
const PAD = 14;

function cubic(a: Vec, c1: Vec, c2: Vec, b: Vec, t: number): Vec {
  const u = 1 - t;
  const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return { x: k0 * a.x + k1 * c1.x + k2 * c2.x + k3 * b.x, y: k0 * a.y + k1 * c1.y + k2 * c2.y + k3 * b.y };
}

/** The arc from `a` to `b` bowed by `bow` (signed, canvas units); with
    `bow2` of the other sign, an S (a line that slips between two cards). */
export function arc(a: Vec, b: Vec, bow: number, bow2: number = bow): Vec[] {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // The normal that points up the page (or left, for a vertical line)
  let nx = dy / len, ny = -dx / len;
  if (ny > 0 || (Math.abs(ny) < 1e-6 && nx > 0)) { nx = -nx; ny = -ny; }
  // A pen's arc: it leaves a little ahead of the name, peaks off-centre
  const c1 = { x: a.x + dx * 0.18 + nx * bow * 1.25, y: a.y + dy * 0.18 + ny * bow * 1.25 };
  const c2 = { x: a.x + dx * 0.78 + nx * bow2, y: a.y + dy * 0.78 + ny * bow2 };
  return Array.from({ length: SAMPLES }, (_, i) => cubic(a, c1, c2, b, i / (SAMPLES - 1)));
}

function hits(pts: Vec[], ends: Rect[], others: Rect[], enough = Infinity): number {
  let n = 0;
  for (let i = 0; i < pts.length - 1 && n < enough; i++) {
    // Other cards keep a margin; the two ends none, or a line could never
    // leave a nib that sits a few pixels from its own card's edge
    for (const r of others) if (segmentHitsRect(pts[i], pts[i + 1], r, PAD)) n++;
    for (const r of ends) if (segmentHitsRect(pts[i], pts[i + 1], r, -2)) n++;
  }
  return n;
}

/**
 * The line from node `from` to node `to`: from nib to nib, bowed up the page
 * as little as it can while staying off the cards (`others` are the other
 * nodes; the two ends count only below their plates). Deterministic: the
 * same layout always gives the same stroke.
 */
/** Is the card close enough to the stroke from `a` to `b` to matter? (the
    tallest arc stays inside this box) */
export function near(r: Rect, a: Vec, b: Vec): boolean {
  const reach = 40 + Math.hypot(b.x - a.x, b.y - a.y) * 0.9;
  return (
    r.x < Math.max(a.x, b.x) + reach && r.x + r.w > Math.min(a.x, b.x) - reach &&
    r.y < Math.max(a.y, b.y) + reach && r.y + r.h > Math.min(a.y, b.y) - reach
  );
}

function length(pts: Vec[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return l;
}

/** A curve from `a` to `b` that passes through `w` (a quadratic Bézier). */
export function through(a: Vec, w: Vec, b: Vec): Vec[] {
  const c = { x: 2 * w.x - (a.x + b.x) / 2, y: 2 * w.y - (a.y + b.y) / 2 };
  return Array.from({ length: SAMPLES }, (_, i) => {
    const t = i / (SAMPLES - 1), u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  });
}

/**
 * The line from node `from` to node `to`: from nib to nib, the shortest pen
 * stroke that stays off the cards (`others` are the other nodes; the two ends
 * count only below their plates). First a plain arc, bowed up the page; if
 * every gentle arc crosses a card, a stroke that slips past the corner of one
 * (between two cards), then a taller arc; and if all of them cross, the one
 * that crosses least: a line may pass behind a page, never loop the desk.
 * Deterministic: the same layout always gives the same stroke.
 */
export function quillLine(from: Rect, to: Rect, all: Rect[]): Vec[] {
  const a = nibOf(from), b = nibOf(to);
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  // Only the cards near the stroke matter (the tallest arc stays in this box):
  // in a scene of 30 characters, testing them all made dragging drop frames
  const others = all.filter((r) => near(r, a, b));
  const ends = [bodyOf(from), bodyOf(to)];
  let best: Vec[] | null = null;
  let bestScore = Infinity;
  const consider = (pts: Vec[], cost: number) => {
    // Every bit of stroke under a card costs as much as 350 px of ink around
    // it: a line may slip behind a page rather than loop around the desk
    // (stop counting once it can't beat the best so far)
    const score = hits(pts, ends, others, Math.floor(bestScore / CROSS) + 1) * CROSS + length(pts) + cost;
    if (score < bestScore) { bestScore = score; best = pts; }
  };
  // Bows up the page, down, and the two S shapes
  const shapes: Array<[number, number, number]> = [[1, 1, 0], [-1, -1, 40], [1, -1, 70], [-1, 1, 70]];
  const bows = (ks: number[]) => {
    for (const k of ks) for (const [s1, s2, cost] of shapes) {
      const h = 24 + dist * k;
      consider(arc(a, b, s1 * h, s2 * h), cost);
    }
  };
  bows([0.16, 0.28, 0.42]);
  if (bestScore < CROSS) return best!;
  // Past the corner of a card: through the gap next to it
  const m = PAD + 10;
  for (const r of [...others, ...ends]) {
    for (const w of [
      { x: r.x - m, y: r.y - m }, { x: r.x + r.w + m, y: r.y - m },
      { x: r.x - m, y: r.y + r.h + m }, { x: r.x + r.w + m, y: r.y + r.h + m },
    ]) consider(through(a, w, b), 60);
  }
  if (bestScore < CROSS) return best!;
  bows([0.6]);
  return best ?? arc(a, b, 24 + dist * 0.16);
}
