import { memo, useEffect, useState } from "react";
import type { EdgeProps } from "@xyflow/react";
import { useQuill } from "@/lib/useQuill";
import { useTerminalsStore } from "@/stores/terminals";
import { useCanvasStore } from "@/stores/canvas";
import { pairKey, useLedgerStore } from "@/stores/ledger";
import InkLine from "@/components/InkLine";
import { useActivityStore } from "@/stores/activity";

/** How an ask ends that turns its line red (D37). */
const FAILED_ANSWERS = new Set(["failed", "timeout", "cancelled", "exited"]);

// A "line of dialogue" between two characters (docs/design.md, "O grafo"),
// drawn in fountain-pen ink (D36) by the narrator's quill (src/lib/quill.ts,
// D42): from one name to the other, an arc around the cards in between.
// - entering the scene: the pen writes it from the first name to the second;
// - at rest: a hand-drawn ink line, no label;
// - an endpoint working: the ink is still wet (the pen colour breathes on it);
// - a line is spoken: the pen writes it from one end to the other, in its
//   colour, and the ink dries;
// - messages queued: a yellow chip with the count at the middle;
// - hover: the names of both ends ("A ↔ B").
function AgentPipeEdge({ id, source, target, selected }: EdgeProps) {
  const { ready, d: edgePath, mid, ink, bleed, writing, pathRef, midRef, inkRef, bleedRef } = useQuill(id, source, target);

  const pending = useTerminalsStore((s) => (s.queues[target] ?? []).length);
  const targetStatus = useTerminalsStore((s) => s.sessions[target]?.status);
  const sourceStatus = useTerminalsStore((s) => s.sessions[source]?.status);
  const working = targetStatus === "running" || sourceStatus === "running";
  // Red ink (D37): one of the two left the scene, or the latest line between
  // them failed (check failed, timed out, cut off) — until a new one succeeds
  const failed = useActivityStore((s) => {
    for (let i = s.events.length - 1; i >= 0; i--) {
      const e = s.events[i];
      if (e.kind !== "answer") continue;
      const pair = (e.terminal === source && e.peer === target) || (e.terminal === target && e.peer === source);
      if (pair) return FAILED_ANSWERS.has(e.status ?? "");
    }
    return false;
  });
  const tone = failed || targetStatus === "exited" || sourceStatus === "exited" ? "red" : "black";
  const names = useCanvasStore((s) => {
    const label = (nid: string) => {
      const n = s.nodes.find((x) => x.id === nid);
      return (n?.data as { label?: string } | undefined)?.label ?? "";
    };
    return `${label(source)} ↔ ${label(target)}`;
  });

  // A message travelled the route (ledger → the pair's lastActivity)
  const activity = useLedgerStore((s) => s.lastActivity[pairKey(source, target)]);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (!activity) return;
    setPulse((p) => p + 1);
  }, [activity]);
  const [pulsing, setPulsing] = useState(false);
  useEffect(() => {
    if (!pulse) return;
    setPulsing(true);
    const t = setTimeout(() => setPulsing(false), 1400); // the write animation (index.css)
    return () => clearTimeout(t);
  }, [pulse]);

  if (!ready) return null;
  const chipW = 26 + String(pending).length * 7;

  return (
    <g className="narrater-pipe">
      {/* Wide invisible path: easy to hover and click */}
      <path ref={pathRef} d={edgePath} stroke="transparent" strokeWidth={16} fill="none" />

      {/* The line itself, in ink */}
      <InkLine id={id} ink={ink} bleed={bleed} bleedRef={bleedRef} tone={tone} selected={selected} strength={0.8} wet={working && !pulsing} inkRef={inkRef} writing={writing} centre={edgePath} pathRef={pathRef} />

      {/* A line is spoken: the pen writes it end to end, then the ink dries */}
      {pulsing && (
        <g key={pulse} className="narrater-ink-write-group">
          {/* A soft halo of the pen's colour, so the writing reads over dark ink */}
          <path
            ref={pathRef}
            d={edgePath}
            pathLength={1}
            stroke="rgb(var(--ink-blue-rgb))"
            strokeWidth={9}
            strokeLinecap="round"
            fill="none"
            className="narrater-ink-write"
            style={{ filter: "blur(3px)", opacity: 0.35 }}
          />
          <path
            ref={pathRef}
            id={`${id}-write`}
            d={edgePath}
            pathLength={1}
            stroke="rgb(var(--ink-blue-rgb))"
            strokeWidth={4.6}
            strokeLinecap="round"
            fill="none"
            className="narrater-ink-write"
          />
          {/* The nib: a drop of ink running from one character to the other */}
          <circle r={4.5} fill="rgb(var(--ink-blue-rgb))" className="narrater-ink-nib">
            <animateMotion dur="715ms" fill="freeze" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines="0.2 0.8 0.2 1">
              <mpath href={`#${id}-write`} />
            </animateMotion>
          </circle>
        </g>
      )}

      {/* Queued messages: count chip at the middle */}
      {pending > 0 && (
        <g ref={midRef} transform={`translate(${mid.x},${mid.y})`}>
          <title>{`${pending} message${pending > 1 ? "s" : ""} waiting in the queue`}</title>
          <rect
            x={-chipW / 2}
            y={-10}
            width={chipW}
            height={20}
            rx={10}
            fill="rgb(var(--raised-rgb))"
            stroke="rgb(var(--queue-rgb) / 0.45)"
          />
          <circle cx={-chipW / 2 + 9} cy={0} r={3} fill="var(--queue)" />
          <text
            x={5}
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fontSize: 11, fill: "var(--queue)", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
          >
            {pending}
          </text>
        </g>
      )}

      {/* Hover: who talks to whom */}
      {pending === 0 && names.trim() !== "↔" && (
        <g ref={midRef} className="narrater-edge-label" transform={`translate(${mid.x},${mid.y})`}>
          <rect
            x={-(names.length * 3.3 + 12)}
            y={-11}
            width={names.length * 6.6 + 24}
            height={22}
            rx={11}
            fill="rgb(var(--raised-rgb))"
            stroke="var(--line-strong)"
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fontSize: 11, fill: "var(--text-2)", fontWeight: 500 }}
          >
            {names}
          </text>
        </g>
      )}
    </g>
  );
}

export default memo(AgentPipeEdge);
