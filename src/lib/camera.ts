// The camera moves like a person looking up from the page (D42): it eases out,
// travels and eases in, instead of a straight slide that whips across the desk.
// The path is van Wijk & Nuij's "smooth and efficient zooming and panning"
// (the one d3's interpolateZoom uses): for a far target it widens the view a
// little on the way, so the narrator keeps their bearings.
import type { ReactFlowInstance, Viewport } from "@xyflow/react";

/** How much the view widens on the way (√2 is d3's default; lower is calmer). */
const RHO = 1.25;

type View = [cx: number, cy: number, w: number];

function path(p0: View, p1: View): { at: (t: number) => View; S: number } {
  const [ux0, uy0, w0] = p0;
  const [ux1, uy1, w1] = p1;
  const dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy;
  const r2 = RHO * RHO, r4 = r2 * r2;
  if (d2 < 1e-6) {
    const S = Math.log(w1 / w0) / RHO;
    return { S: Math.abs(S), at: (t) => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(RHO * t * S)] };
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1);
  const q0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const q1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (q1 - q0) / RHO;
  return {
    S: Math.abs(S),
    at: (t) => {
      const s = t * S;
      const c0 = Math.cosh(q0);
      const u = (w0 / (r2 * d1)) * (c0 * Math.tanh(RHO * s + q0) - Math.sinh(q0));
      return [ux0 + u * dx, uy0 + u * dy, (w0 * c0) / Math.cosh(RHO * s + q0)];
    },
  };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let flight = 0;

function paneSize(): { W: number; H: number } {
  const el = document.querySelector(".react-flow") as HTMLElement | null;
  const r = el?.getBoundingClientRect();
  return { W: r?.width || window.innerWidth, H: r?.height || window.innerHeight };
}

/** The view that frames these nodes (or null if none is on the desk). */
export function framingOf(rf: ReactFlowInstance, ids: string[], padding = 0.22, maxZoom = 1): Viewport | null {
  const nodes = ids.map((id) => rf.getNode(id)).filter((n): n is NonNullable<typeof n> => !!n);
  if (nodes.length === 0) return null;
  const b = rf.getNodesBounds(nodes);
  const { W, H } = paneSize();
  const zoom = Math.min(maxZoom, W / (b.width * (1 + 2 * padding)), H / (b.height * (1 + 2 * padding)));
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  return { x: W / 2 - cx * zoom, y: H / 2 - cy * zoom, zoom };
}

/** Is `to` already roughly what the narrator sees? (then don't move) */
export function closeEnough(from: Viewport, to: Viewport): boolean {
  const { W, H } = paneSize();
  const c = (v: Viewport) => [(W / 2 - v.x) / v.zoom, (H / 2 - v.y) / v.zoom];
  const [ax, ay] = c(from), [bx, by] = c(to);
  const off = Math.hypot(ax - bx, ay - by) * from.zoom;
  return off < Math.min(W, H) * 0.08 && Math.abs(Math.log(from.zoom / to.zoom)) < 0.18;
}

/** Are all these nodes already on screen, at a zoom where they read? */
export function allInView(rf: ReactFlowInstance, ids: string[], minZoom = 0.55): boolean {
  const v = rf.getViewport();
  if (v.zoom < minZoom) return false;
  const { W, H } = paneSize();
  const x0 = -v.x / v.zoom, y0 = -v.y / v.zoom, x1 = x0 + W / v.zoom, y1 = y0 + H / v.zoom;
  return ids.every((id) => {
    const n = rf.getInternalNode(id);
    if (!n) return true;
    const p = n.internals.positionAbsolute;
    const w = n.measured?.width ?? 0, h = n.measured?.height ?? 0;
    return p.x >= x0 && p.y >= y0 && p.x + w <= x1 && p.y + h <= y1;
  });
}

/** Fly the camera to `to`. A newer flight cancels this one; so does the narrator's hand (onMoveStart). */
export function glide(rf: ReactFlowInstance, to: Viewport, opts: { minMs?: number; maxMs?: number } = {}): Promise<void> {
  const id = ++flight;
  const from = rf.getViewport();
  const { W, H } = paneSize();
  const view = (v: Viewport): View => [(W / 2 - v.x) / v.zoom, (H / 2 - v.y) / v.zoom, W / v.zoom];
  const p = path(view(from), view(to));
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const ms = reduced ? 0 : Math.min(opts.maxMs ?? 2000, Math.max(opts.minMs ?? 900, p.S * 650));
  if (!ms) {
    rf.setViewport(to);
    return Promise.resolve();
  }
  const t0 = performance.now();
  return new Promise((done) => {
    const tick = (now: number) => {
      if (id !== flight) return done();
      const t = Math.min(1, (now - t0) / ms);
      const [cx, cy, w] = t < 1 ? p.at(ease(t)) : view(to);
      const zoom = W / w;
      rf.setViewport({ x: W / 2 - cx * zoom, y: H / 2 - cy * zoom, zoom });
      if (t < 1) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
}

/** The narrator took the camera: any flight in the air stops where it is. */
export function landNow() {
  flight++;
}
