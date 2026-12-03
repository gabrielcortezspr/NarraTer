import { memo } from "react";
import type { EdgeProps } from "@xyflow/react";
import { useQuill } from "@/lib/useQuill";
import { NIB } from "@/lib/ink";
import InkLine from "@/components/InkLine";

// Plain connection (character ↔ portal, files, attachment…): a fine nib, lighter
// than a line of dialogue (D36), written by the same quill (D42); it animates
// only when it enters the scene.
function RopeEdge({ id, source, target, selected }: EdgeProps) {
  const { ready, d, ink, bleed, writing, pathRef, inkRef, bleedRef } = useQuill(id, source, target, NIB.fine);
  if (!ready) return null;
  return (
    <g>
      <path ref={pathRef} d={d} stroke="transparent" strokeWidth={14} fill="none" />
      <InkLine id={id} ink={ink} bleed={bleed} selected={selected} strength={0.42} inkRef={inkRef} bleedRef={bleedRef} writing={writing} centre={d} pathRef={pathRef} />
    </g>
  );
}

export default memo(RopeEdge);
