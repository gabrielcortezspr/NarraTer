import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { KeyRound } from "lucide-react";
import { useMeStore } from "@/stores/me";
import { WORDS } from "@/lib/narrative";

// An agent wants to use something from Me (D48): type a password on a site,
// hand a secret to one command, or keep a new fact. Nothing happens until the
// user answers here; an unanswered request ends by itself after two minutes.
// "Allow for this scene" exists only for typing a password on its own site.

const ACTION: Record<string, string> = {
  fill: "type",
  run: "hand to a command",
  suggest: "keep in Me",
};

export default function MeAsks() {
  const asks = useMeStore((s) => s.asks);
  const decide = useMeStore((s) => s.decide);
  const reduceMotion = useReducedMotion();

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 flex flex-col gap-2 w-[460px] max-w-[calc(100%-32px)] pointer-events-none">
      <AnimatePresence>
        {asks.slice(0, 3).map((a) => (
          <motion.div
            key={a.id}
            role="alertdialog"
            aria-label={`${a.agent} ${WORDS.meAsks} ${a.item}`}
            initial={reduceMotion ? false : { y: -8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.12 } }}
            className="pointer-events-auto rounded-[14px] bg-surface border border-warn/50 shadow-float p-3.5 flex flex-col gap-2"
          >
            <div className="flex items-start gap-2.5">
              <KeyRound size={15} className="mt-0.5 shrink-0 text-warn-text" />
              <div className="min-w-0 flex-1">
                <div className="font-serif text-[15px] text-ink leading-snug">
                  <span className="font-semibold">{a.agent}</span>{" "}
                  <span className="italic text-ink-2">{WORDS.meAsks}</span>{" "}
                  <span className="font-semibold">{a.item}</span>
                  {a.action !== "suggest" && <span className="text-ink-2"> ({ACTION[a.action]})</span>}
                </div>
                <div className="mt-1 font-mono text-[12px] text-ink-2 break-words whitespace-pre-wrap">{a.detail}</div>
                <div className="mt-1 text-[12px] text-ink-muted">
                  in {a.scene}
                  {a.action === "run" && " · the command gets the value; its output is checked for it"}
                  {a.action === "fill" && " · only into a password field on that site"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                onClick={() => void decide(a.id, "deny")}
                className="h-8 px-3 rounded-lg text-[13px] font-medium border border-line text-ink-2 hover:text-ink hover:bg-hover transition-colors"
              >
                {WORDS.meDeny}
              </button>
              {a.scene_option && (
                <button
                  onClick={() => void decide(a.id, "scene")}
                  title={`Don't ask again while NarraTer is open, for ${a.item} in ${a.scene}`}
                  className="h-8 px-3 rounded-lg text-[13px] font-medium border border-line text-ink-2 hover:text-ink hover:bg-hover transition-colors"
                >
                  {WORDS.meAllowScene}
                </button>
              )}
              <button
                onClick={() => void decide(a.id, "once")}
                className="h-8 px-3 rounded-lg text-[13px] font-medium bg-accent text-on-accent hover:opacity-90 transition-opacity"
              >
                {a.action === "suggest" ? "Keep it" : WORDS.meAllowOnce}
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {asks.length > 3 && (
        <div className="pointer-events-auto self-center px-3 py-1 rounded-full bg-surface border border-line text-[12px] text-ink-2 shadow-float">
          and {asks.length - 3} more waiting
        </div>
      )}
    </div>
  );
}
