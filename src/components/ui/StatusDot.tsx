import type { SessionStatus } from "@/stores/terminals";
import { NARRATED } from "@/lib/narrative";

// State colours (docs/design.md): at work = the narrator's pen, ready = ok,
// waits for you = the bookmark (warn), entering = muted, left = danger.
// `label` is the narrated state; `tech` the plain term for tooltips.
export const STATUS_DOT: Record<SessionStatus, { color: string; label: string; tech: string }> = {
  spawning: { color: "var(--text-3)", label: NARRATED.spawning, tech: "starting" },
  running: { color: "var(--accent)", label: NARRATED.running, tech: "working" },
  idle: { color: "var(--ok)", label: NARRATED.idle, tech: "idle, accepts a prompt" },
  attention: { color: "var(--warn)", label: NARRATED.attention, tech: "needs input or permission" },
  exited: { color: "var(--danger)", label: NARRATED.exited, tech: "process exited" },
};

/** Small state light; breathes while the agent works, rings when it needs you. */
export default function StatusDot({ status }: { status: SessionStatus }) {
  const { color, label, tech } = STATUS_DOT[status];
  return (
    <span title={`${label} (${tech})`} className="relative shrink-0 flex items-center justify-center w-2.5 h-2.5">
      {status === "attention" && (
        <span className="absolute inset-0 rounded-full animate-ping" style={{ background: color, opacity: 0.35 }} />
      )}
      <span
        className={`relative rounded-full ${status === "running" ? "narrater-breathe" : ""}`}
        style={{ width: 7, height: 7, background: color, boxShadow: "none" }}
      />
    </span>
  );
}
