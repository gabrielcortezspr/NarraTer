// A connection drawn in fountain-pen ink (D36, docs/design.md "O grafo"):
// the nib's outline filled with ink, a soft bleed into the paper under it.
// Its paths are registered with the rope (refs), which redraws them on every
// frame of the physics; `ink` is only the first frame.
interface Props {
  id: string;
  ink: string;
  selected?: boolean;
  /** Ink strength at rest (0..1): the main lines are darker than the fine ones */
  strength: number;
  /** A character at either end is working: the ink is still wet */
  wet?: boolean;
  inkRef: (el: SVGPathElement | null) => void;
}

export default function InkLine({ id, ink, selected, strength, wet, inkRef }: Props) {
  const color = selected ? "var(--accent)" : "rgb(var(--text-rgb))";
  return (
    <g>
      {/* The ink bleeding a little into the paper */}
      <path ref={inkRef} d={ink} fill={color} style={{ opacity: strength * 0.16, filter: "blur(1.2px)" }} />
      <path
        ref={inkRef}
        id={id}
        className="narrater-ink"
        d={ink}
        fill={color}
        style={{ opacity: selected ? 1 : strength, transition: "opacity 300ms var(--ease)" }}
      />
      {/* Still wet: the narrator's pen colour breathing over the stroke */}
      {wet && !selected && <path ref={inkRef} d={ink} fill="var(--accent)" className="narrater-ink-wet" />}
    </g>
  );
}
