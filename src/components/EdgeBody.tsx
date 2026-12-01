import type { EdgeStyle } from "@/lib/edgeStyle";
import type { Vec } from "@/lib/rope";

// The body of a connection in the chosen style (src/lib/edgeStyle.ts,
// PROTOTYPE). Every path is registered with the rope (refs) so the physics
// redraws it on each frame; `d`, `ink`, `a`, `b` are only the first frame.
interface Props {
  style: EdgeStyle;
  id: string;
  d: string;
  ink: string;
  a: Vec;
  b: Vec;
  selected?: boolean;
  /** 0..1: how lit the line is at rest/working/pulsing (rope opacity) */
  emphasis: number;
  pathRef: (el: SVGPathElement | null) => void;
  inkRef: (el: SVGPathElement | null) => void;
  endARef: (el: SVGGElement | null) => void;
  endBRef: (el: SVGGElement | null) => void;
}

export default function EdgeBody({ style, id, d, ink, a, b, selected, emphasis, pathRef, inkRef, endARef, endBRef }: Props) {
  if (style === "ink") {
    // A fountain-pen trail: the ink bleeds a little into the paper (a soft,
    // wider copy under it), the nib's outline is filled with ink
    const color = selected ? "var(--accent)" : "rgb(var(--text-rgb))";
    return (
      <g>
        <path ref={inkRef} d={ink} fill={color} style={{ opacity: 0.12, filter: "blur(1.2px)" }} />
        <path
          ref={inkRef}
          id={id}
          d={ink}
          fill={color}
          style={{ opacity: Math.min(1, 0.62 + emphasis * 0.5), transition: "opacity 300ms var(--ease)" }}
        />
      </g>
    );
  }
  if (style === "string") {
    // Red twine pinned to the board: a soft shadow on the paper, the twine,
    // its twist (light fibres), and a pin at each end
    const pin = (ref: (el: SVGGElement | null) => void, p: Vec) => (
      <g ref={ref} transform={`translate(${p.x},${p.y})`}>
        <circle cx={2} cy={3} r={8} fill="rgb(var(--text-rgb) / 0.22)" style={{ filter: "blur(1.5px)" }} />
        <circle r={7.5} fill="rgb(var(--pin-rgb))" />
        <circle cx={-2.2} cy={-2.4} r={2.4} fill="rgb(var(--surface-rgb) / 0.7)" />
      </g>
    );
    return (
      <g>
        <path
          ref={pathRef}
          d={d}
          fill="none"
          stroke="rgb(var(--text-rgb) / 0.2)"
          strokeWidth={4.5}
          strokeLinecap="round"
          transform="translate(2 4)"
          style={{ filter: "blur(2px)" }}
        />
        <path
          ref={pathRef}
          id={id}
          d={d}
          fill="none"
          stroke={selected ? "var(--accent)" : "rgb(var(--string-rgb))"}
          strokeWidth={4}
          strokeLinecap="round"
        />
        <path
          ref={pathRef}
          d={d}
          fill="none"
          stroke="rgb(var(--surface-rgb) / 0.35)"
          strokeWidth={4}
          strokeDasharray="1.5 3.5"
        />
        {pin(endARef, a)}
        {pin(endBRef, b)}
      </g>
    );
  }
  // The quiet rope (D18), as it is today
  return (
    <path
      ref={pathRef}
      id={id}
      className="narrater-edge-line"
      d={d}
      stroke={selected ? "var(--accent)" : "rgb(var(--text-rgb))"}
      strokeWidth={1.5}
      strokeLinecap="round"
      fill="none"
      style={{ opacity: emphasis, transition: "opacity 300ms var(--ease), stroke 150ms" }}
    />
  );
}
