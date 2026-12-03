import { useEffect, useRef } from "react";
import { WRITE_DELAY_MS, WRITE_MS } from "@/lib/useQuill";

// A connection drawn in fountain-pen ink (D36, docs/design.md "O grafo"):
// the nib's outline filled with ink, a soft bleed into the paper under it.
// Its paths are registered with the quill (refs), which redraws them when the
// nodes move; `ink` is only the first frame.
//
// A line entering the scene (D42) is written by the pen: a mask uncovers the
// ink from the first name to the second while a drop of ink, the nib, runs
// ahead of it.
/** The three inks (D37): black at rest, red when the conversation failed;
    blue is the pen at work (the wet overlay, a line being written). */
export type InkTone = "black" | "red";

interface Props {
  id: string;
  tone?: InkTone;
  ink: string;
  /** The wider outline under the ink: the bleed into the paper (no filter) */
  bleed: string;
  selected?: boolean;
  /** Ink strength at rest (0..1): the main lines are darker than the fine ones */
  strength: number;
  /** A character at either end is working: the ink is still wet */
  wet?: boolean;
  /** The line is entering the scene: the pen writes it */
  writing?: boolean;
  /** The centre line (for the pen's path while writing) */
  centre?: string;
  inkRef: (el: SVGPathElement | null) => void;
  bleedRef: (el: SVGPathElement | null) => void;
  pathRef?: (el: SVGPathElement | null) => void;
}

/** The drop of ink at the pen's tip, running along the line as it is written. */
function PenNib({ lineId }: { lineId: string }) {
  const dot = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const t0 = performance.now() + WRITE_DELAY_MS;
    let raf = 0;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const tick = (now: number) => {
      const path = document.getElementById(lineId) as SVGPathElement | null;
      const el = dot.current;
      if (!el || !path) return;
      const t = Math.min(1, Math.max(0, (now - t0) / WRITE_MS));
      const p = path.getPointAtLength(ease(t) * path.getTotalLength());
      el.setAttribute("cx", p.x.toFixed(1));
      el.setAttribute("cy", p.y.toFixed(1));
      el.style.opacity = now < t0 ? "0" : t < 1 ? "1" : "0";
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lineId]);
  return <circle ref={dot} r={4.2} fill="rgb(var(--ink-blue-rgb))" style={{ opacity: 0, transition: "opacity 160ms" }} />;
}

export default function InkLine({ id, ink, bleed, tone = "black", selected, strength, wet, writing, centre, inkRef, bleedRef, pathRef }: Props) {
  const color = selected ? "rgb(var(--ink-blue-rgb))" : tone === "red" ? "rgb(var(--ink-red-rgb))" : "rgb(var(--ink-rgb))";
  const pen = writing && centre;
  return (
    <g>
      {pen && (
        <>
          <mask id={`${id}-pen`} maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000">
            <path
              ref={pathRef}
              id={`${id}-line`}
              d={centre}
              pathLength={1}
              className="narrater-pen-mask"
              style={{ animationDuration: `${WRITE_MS}ms`, animationDelay: `${WRITE_DELAY_MS}ms` }}
            />
          </mask>
        </>
      )}
      <g mask={pen ? `url(#${id}-pen)` : undefined}>
        {/* The ink bleeding a little into the paper */}
        <path ref={bleedRef} d={bleed} fill={color} style={{ opacity: strength * 0.12 }} />
        <path
          ref={inkRef}
          id={id}
          className="narrater-ink"
          d={ink}
          fill={color}
          style={{ opacity: selected ? 1 : strength, transition: "opacity 300ms var(--ease)" }}
        />
        {/* Fresh ink while it is written: the pen's blue, drying to black */}
        {pen && <path ref={inkRef} d={ink} fill="rgb(var(--ink-blue-rgb))" className="narrater-ink-drying" style={{ animationDelay: `${WRITE_DELAY_MS + WRITE_MS * 0.6}ms` }} />}
      </g>
      {pen && <PenNib lineId={`${id}-line`} />}
      {/* Still wet: the narrator's pen colour breathing over the stroke */}
      {wet && !selected && !pen && <path ref={inkRef} d={ink} fill="rgb(var(--ink-blue-rgb))" className="narrater-ink-wet" />}
    </g>
  );
}
