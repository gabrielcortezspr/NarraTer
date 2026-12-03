import type { ConnectionLineComponentProps } from "@xyflow/react";
import { arc } from "@/lib/quill";
import { ropePath } from "@/lib/rope";

// While the narrator drags a new line from one name to another (D42): the pen
// draws the same arc the line will have, in the pen's blue, not a dashed wire.
export default function QuillConnectionLine({ fromX, fromY, toX, toY }: ConnectionLineComponentProps) {
  const dist = Math.hypot(toX - fromX, toY - fromY);
  const d = ropePath(arc({ x: fromX, y: fromY }, { x: toX, y: toY }, 24 + dist * 0.16));
  return (
    <g>
      <path d={d} fill="none" stroke="rgb(var(--ink-blue-rgb))" strokeWidth={2.6} strokeLinecap="round" />
      <circle cx={toX} cy={toY} r={4.2} fill="rgb(var(--ink-blue-rgb))" />
    </g>
  );
}
