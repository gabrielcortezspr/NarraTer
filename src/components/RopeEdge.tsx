import { memo } from "react";
import type { EdgeProps } from "@xyflow/react";
import { useRope } from "@/lib/useRope";
import { useEdgeStyle } from "@/lib/edgeStyle";
import EdgeBody from "@/components/EdgeBody";

// Plain connection (terminal ↔ portal, files, attachment…): the same rope
// physics as the agent edges (D18), never animated, drawn in the chosen style.
function RopeEdge({ id, source, target, selected }: EdgeProps) {
  const { ready, d, ink, a, b, pathRef, inkRef, endARef, endBRef } = useRope(source, target);
  const style = useEdgeStyle((s) => s.style);
  if (!ready) return null;
  return (
    <g>
      <path ref={pathRef} d={d} stroke="transparent" strokeWidth={14} fill="none" />
      <EdgeBody
        style={style}
        id={id}
        d={d}
        ink={ink}
        a={a}
        b={b}
        selected={selected}
        emphasis={selected ? 0.7 : 0.16}
        pathRef={pathRef}
        inkRef={inkRef}
        endARef={endARef}
        endBRef={endBRef}
      />
    </g>
  );
}

export default memo(RopeEdge);
