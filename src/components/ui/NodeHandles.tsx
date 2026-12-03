import { Handle, Position } from "@xyflow/react";
import { NIB_AT } from "@/lib/quill";

// Where the pen rests on a node (D42): one point at the top-left, by its name.
// A line is dragged from there and drawn from name to name (src/lib/quill.ts),
// so every handle sits on that same point. The ids are the old four sides
// (D18): edges saved with one of them still find their handle.
const SIDES: Array<[Position, string]> = [
  [Position.Top, "top"],
  [Position.Right, "right"],
  [Position.Bottom, "bottom"],
  [Position.Left, "left"],
];

const AT = { left: NIB_AT.x, top: NIB_AT.y, right: "auto", bottom: "auto", transform: "translate(-50%, -50%)" } as const;

export default function NodeHandles() {
  return (
    <>
      {SIDES.map(([pos, side]) => (
        <Handle key={`s-${side}`} id={side} type="source" position={pos} className="narrater-handle" style={AT} />
      ))}
      {SIDES.map(([pos, side]) => (
        <Handle key={`t-${side}`} id={`${side}-in`} type="target" position={pos} className="narrater-handle" style={AT} />
      ))}
    </>
  );
}
