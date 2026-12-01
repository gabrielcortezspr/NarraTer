import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Globe, SquarePen, X } from "lucide-react";
import { usePremiseStore } from "@/stores/premise";
import { useCanvasStore, type PortalNodeData, type TerminalNodeData } from "@/stores/canvas";
import { useTerminalsStore } from "@/stores/terminals";
import { useAgentPanelStore } from "@/stores/agentPanel";
import { useComposerStore } from "@/stores/composer";
import { presetOf } from "@/lib/agents";
import { NARRATED, WORDS } from "@/lib/narrative";
import { directorOf, redirectScene } from "@/lib/staging";
import { toast } from "@/stores/toasts";
import StatusDot from "@/components/ui/StatusDot";
import StageForm from "./StageForm";

// "The premise" (D35): the page where the narrator directs the scene as a
// whole instead of one character at a time. It shows what the scene is for,
// who the Director cast and what props (portals) are on the table, and takes
// a new direction. A scene without a Director gets the form to set one.

export default function PremisePanel() {
  const open = usePremiseStore((s) => s.open);
  const setOpen = usePremiseStore((s) => s.setOpen);
  const scene = useCanvasStore((s) => s.scene);
  const nodes = useCanvasStore((s) => s.nodes);
  const sessions = useTerminalsStore((s) => s.sessions);
  const reduceMotion = useReducedMotion();
  const [direction, setDirection] = useState("");

  const director = directorOf(nodes);
  const dd = director?.data as TerminalNodeData | undefined;
  const cast = nodes.filter((n) => n.type === "terminal");
  const portals = nodes.filter((n) => n.type === "portal");

  const besideCast = () => {
    if (!nodes.length) return { x: 0, y: 0 };
    const x = Math.min(...nodes.map((n) => n.position.x));
    const y = Math.min(...nodes.map((n) => n.position.y));
    return { x: x - 600, y };
  };

  const redirect = async () => {
    if (!director || !direction.trim()) return;
    try {
      await redirectScene(director.id, direction);
      setDirection("");
      toast.success(`${dd?.label ?? WORDS.director} has the new direction.`);
    } catch (e) {
      toast.error(`Could not reach the ${WORDS.director}: ${e}`);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="premise-panel"
          aria-label={WORDS.premise}
          initial={reduceMotion ? false : { x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { x: 24, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          className="absolute top-0 right-0 h-full w-[400px] z-30 flex flex-col bg-surface border-l border-line shadow-float"
        >
          <div className="px-5 pt-5 pb-3 flex items-start gap-3 shrink-0">
            <div className="flex-1 min-w-0">
              <div className="text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em]">{WORDS.scene} · {scene}</div>
              <div className="font-serif text-[22px] font-semibold text-ink leading-tight">{WORDS.premise}</div>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close the premise"
              className="shrink-0 p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-hover transition-colors"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-5">
            {!director || !dd ? (
              <>
                <p className="font-serif italic text-[14px] text-ink-2 mb-4">
                  This scene has no premise yet. Write one and a {WORDS.director.toLowerCase()} will cast it and begin.
                </p>
                <StageForm scene={scene} position={besideCast} compact />
              </>
            ) : (
              <>
                <blockquote className="font-serif text-[15px] leading-relaxed text-ink border-l-2 border-accent pl-3 whitespace-pre-wrap">
                  {dd.premise}
                </blockquote>
                {dd.cue && (
                  <p className="mt-2 font-serif italic text-[13px] text-ink-muted">
                    {dd.label} {NARRATED[sessions[director.id]?.status ?? "spawning"]}; the premise goes to them as soon as they are ready.
                  </p>
                )}

                <Section title={WORDS.cast}>
                  {cast.map((n) => {
                    const d = n.data as TerminalNodeData;
                    const status = sessions[n.id]?.status ?? "spawning";
                    return (
                      <button
                        key={n.id}
                        onClick={() => useAgentPanelStore.getState().open(n.id)}
                        title={`${d.label} ${NARRATED[status]} — open the character's page`}
                        className="w-full flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-hover text-left min-w-0"
                      >
                        <StatusDot status={status} />
                        <span className="font-serif text-[14px] font-semibold text-ink truncate shrink-0 max-w-[45%]">{d.label}</span>
                        <span className="font-serif italic text-[12.5px] text-ink-muted truncate">
                          {d.roleName ? `${d.roleName.toLowerCase()} · ` : ""}{presetOf(d.agentType).label}{d.model ? ` · ${d.model}` : ""}
                        </span>
                      </button>
                    );
                  })}
                </Section>

                <Section title="On the table">
                  {portals.length === 0 ? (
                    <p className="px-1.5 font-serif italic text-[13px] text-ink-muted">No portals yet.</p>
                  ) : (
                    portals.map((n) => {
                      const d = n.data as PortalNodeData;
                      return (
                        <div key={n.id} className="flex items-center gap-2 px-1.5 py-1 min-w-0">
                          <Globe size={13} className="text-ink-muted shrink-0" />
                          <span className="font-serif text-[14px] text-ink truncate shrink-0 max-w-[45%]">{d.label}</span>
                          <span className="font-mono text-xs text-ink-muted truncate">{d.url}</span>
                        </div>
                      );
                    })
                  )}
                </Section>

                <Section title={WORDS.redirect}>
                  <textarea
                    value={direction}
                    onChange={(e) => setDirection(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) redirect();
                    }}
                    rows={3}
                    placeholder="Also draft a post about the new release…"
                    className="w-full resize-none bg-term border border-line-strong text-ink text-[13px] rounded-lg px-3 py-2
                      focus:outline-none focus:border-accent placeholder-ink-faint"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      onClick={redirect}
                      disabled={!direction.trim()}
                      title="Replaces the premise and tells the Director (Ctrl+Enter)"
                      className="h-8 px-3 rounded-md bg-accent text-on-accent text-[13px] font-medium hover:bg-accent-dim disabled:opacity-50 transition-colors"
                    >
                      Redirect the scene
                    </button>
                    <button
                      onClick={() => useComposerStore.getState().open(director.id)}
                      className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-line text-ink-2 text-[13px] hover:bg-hover hover:text-ink transition-colors"
                    >
                      <SquarePen size={13} /> {WORDS.narrateTo} {dd.label}
                    </button>
                  </div>
                </Section>
              </>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <span className="block text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] px-1.5 pb-1.5 select-none">{title}</span>
      {children}
    </div>
  );
}
