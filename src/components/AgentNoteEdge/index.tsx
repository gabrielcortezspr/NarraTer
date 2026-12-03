import { memo } from "react";
import type { EdgeProps } from "@xyflow/react";
import { useQuill } from "@/lib/useQuill";

// Agent → note: a dotted line of ink (D36, docs/design.md "O grafo"), the way
// one points from the text to a note in the margin. A reference, not a
// conversation: it never animates; it darkens on hover.
function AgentNoteEdge({ id, source, target, selected }: EdgeProps) {
  // Written by the quill too (D42): from the name to the note, around the cards
  const { ready, d: edgePath, writing, pathRef } = useQuill(id, source, target);
  if (!ready) return null;

  return (
    <g>
      <path ref={pathRef} d={edgePath} stroke="transparent" strokeWidth={14} fill="none" />
      <path
        ref={pathRef}
        id={id}
        className={writing ? "narrater-ink narrater-dots-write" : "narrater-ink"}
        d={edgePath}
        stroke={selected ? "rgb(var(--ink-blue-rgb))" : "rgb(var(--ink-rgb))"}
        strokeWidth={2.2}
        strokeDasharray="0.1 6"
        strokeLinecap="round"
        fill="none"
        style={{ opacity: selected ? 1 : 0.45, transition: "opacity 200ms var(--ease)" }}
      />
    </g>
  );
}

export default memo(AgentNoteEdge);
