import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookOpen, CheckCircle2, X, XCircle } from "lucide-react";
import { useToastsStore } from "@/stores/toasts";
import type { ToastKind } from "@/stores/toasts";

const KIND_STYLE: Record<ToastKind, { color: string; icon: React.ReactNode }> = {
  error: { color: "var(--danger)", icon: <XCircle size={13} /> },
  warning: { color: "var(--warn)", icon: <AlertTriangle size={13} /> },
  success: { color: "var(--ok)", icon: <CheckCircle2 size={13} /> },
  story: { color: "var(--ok)", icon: <BookOpen size={14} /> },
};

/** Discreet toasts in the bottom-right corner; "story" ones are a character
    reporting back, in the narrator's voice (docs/design.md). */
export default function Toaster() {
  const toasts = useToastsStore((s) => s.toasts);
  const dismiss = useToastsStore((s) => s.dismiss);

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 items-end pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => {
          const style = KIND_STYLE[t.kind];
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className={`pointer-events-auto flex items-start gap-2.5 bg-surface border border-line rounded-xl shadow-float ${
                t.kind === "story" ? "max-w-[380px] px-4 py-3" : "max-w-[340px] px-3 py-2"
              }`}
            >
              <span className="shrink-0 mt-0.5" style={{ color: style.color }}>
                {style.icon}
              </span>
              {t.kind === "story" ? (
                <span className="flex flex-col gap-1 min-w-0">
                  <span className="font-serif text-[15px] text-ink">
                    <b className="font-semibold">{t.title}</b> <span className={`italic ${t.verb ? "text-warn-text" : "text-ok-text"}`}>{t.verb ?? "finished."}</span>
                  </span>
                  {t.text && <span className="font-serif italic text-[13.5px] text-ink-2 leading-snug break-words">{t.text}</span>}
                  {t.action && (
                    <button
                      onClick={() => { t.action!.run(); dismiss(t.id); }}
                      className="self-start mt-0.5 text-[12px] font-medium text-accent-text hover:underline"
                    >
                      {t.action.label}
                    </button>
                  )}
                </span>
              ) : (
                <span className="text-[12px] text-ink leading-snug break-words min-w-0">{t.text}</span>
              )}
              <button
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-ink-faint hover:text-ink transition-colors shrink-0 mt-px"
              >
                <X size={11} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
