import { memo } from "react";
import type { EdgeProps } from "@xyflow/react";
import { useRope } from "@/lib/useRope";
import { NIB } from "@/lib/ink";
import InkLine from "@/components/InkLine";

// Plain connection (character ↔ portal, files, attachment…): a fine nib, lighter
// than a line of dialogue (D36), on the same rope physics (D18), never animated.
function RopeEdge({ id, source, target, selected }: EdgeProps) {
  const { ready, d, ink, bleed, pathRef, inkRef, bleedRef } = useRope(source, target, NIB.fine);
  if (!ready) return null;
  return (
    <g>
      <path ref={pathRef} d={d} stroke="transparent" strokeWidth={14} fill="none" />
      <InkLine id={id} ink={ink} bleed={bleed} selected={selected} strength={0.42} inkRef={inkRef} bleedRef={bleedRef} />
    </g>
  );
}

export default memo(RopeEdge);
