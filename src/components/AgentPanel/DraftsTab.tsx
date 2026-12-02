import { useCallback, useEffect, useState } from "react";
import { RotateCw, Undo2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useCanvasStore } from "@/stores/canvas";
import { toast } from "@/stores/toasts";
import { WORDS } from "@/lib/narrative";
import { draftsChanges, draftsList, draftsRestore, draftsRestoreScene, type ChangedFile, type Draft, type DraftsView } from "@/lib/tauri";
import { Empty, FileList } from "./index";

// Earlier drafts (D41, backlog I4): the character's folder as it was when each
// of its turns began, kept by the app in a git of its own outside the folder.
// A draft can be opened (what that turn changed) and returned to; the whole
// scene can go back to the same moment, for a cast that went the wrong way.
// Only files go back: what left the desk and the agent's memory don't, and
// the page says so before anything happens.

function ago(ts: number): string {
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(ts).toLocaleString();
}

export default function DraftsTab({ id, status, name }: { id: string; status: string; name: string }) {
  const [view, setView] = useState<DraftsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    draftsList(id)
      .then((v) => { setView(v); setError(null); })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [id]);

  // On open, and when a turn starts or ends (a new draft, new changes)
  useEffect(load, [load, status]);

  return (
    <div className="flex flex-col">
      <div className="px-5 py-2.5 flex items-center gap-2 border-b border-line text-[12px] text-ink-muted">
        <span className="font-mono truncate flex-1" title={view?.dir}>{view?.dir ?? "…"}</span>
        <button
          onClick={load}
          title="Read the drafts again"
          aria-label="Read the drafts again"
          className="p-1 rounded-md hover:bg-hover hover:text-ink transition-colors"
        >
          <RotateCw size={12} className={loading ? "animate-spin" : ""} />
        </button>
      </div>
      <p className="px-5 pt-3 pb-1 font-serif italic text-[13px] text-ink-muted leading-snug">{WORDS.draftsLimit}</p>
      {error ? (
        <Empty>Can't read the drafts: {error}</Empty>
      ) : !view ? null : view.unavailable ? (
        <Empty>No drafts here: {view.unavailable}.</Empty>
      ) : view.drafts.length === 0 ? (
        <Empty>No drafts yet. When {name} begins a turn, the folder is kept as it was.</Empty>
      ) : (
        <ol className="py-1">
          {view.drafts.map((d, i) => (
            <DraftRow
              key={d.id}
              id={id}
              d={d}
              newest={i === 0}
              open={open === d.id}
              onToggle={() => setOpen(open === d.id ? null : d.id)}
              busy={status === "running" || status === "attention"}
              onReturned={() => { setOpen(null); load(); }}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function DraftRow({
  id, d, newest, open, onToggle, busy, onReturned,
}: {
  id: string; d: Draft; newest: boolean; open: boolean; onToggle: () => void; busy: boolean; onReturned: () => void;
}) {
  const [files, setFiles] = useState<ChangedFile[] | null>(null);
  const [confirm, setConfirm] = useState<"one" | "scene" | null>(null);
  const [working, setWorking] = useState(false);
  const cast = useCanvasStore(useShallow((s) => s.nodes.filter((n) => n.type === "terminal").map((n) => n.id)));

  useEffect(() => {
    if (!open) { setConfirm(null); return; }
    draftsChanges(id, d.id).then(setFiles).catch(() => setFiles([]));
  }, [open, id, d.id]);

  const kept = d.terminal === "";
  // A line from another character arrives framed "[narrater from X]: …"
  const framed = /^\[narrater from (.+?)\]:\s*/.exec(d.reason);
  const said = framed ? d.reason.slice(framed[0].length) : d.reason;
  const go = async () => {
    setWorking(true);
    try {
      const msg = confirm === "scene" ? await draftsRestoreScene(cast, d.ts) : await draftsRestore(id, d.id);
      toast.success(msg);
      onReturned();
    } catch (e) {
      toast.error(String(e));
    } finally {
      setWorking(false);
      setConfirm(null);
    }
  };

  return (
    <li className="border-b border-line last:border-b-0">
      <button onClick={onToggle} aria-expanded={open} className="w-full text-left px-5 py-2.5 hover:bg-hover transition-colors">
        <div className="flex items-baseline gap-2">
          <span className="font-serif text-[15px] text-ink truncate">
            {kept ? "Kept by the narrator's desk" : `${d.label} began a turn`}
          </span>
          <span className="ml-auto shrink-0 text-[12px] text-ink-muted tabular-nums" title={new Date(d.ts).toLocaleString()}>
            {ago(d.ts)}
          </span>
        </div>
        {d.reason && (
          <div className="mt-0.5 font-serif italic text-[13.5px] text-ink-2 line-clamp-2">
            {kept ? d.reason : `“${said}”`}
            {framed && <span className="not-italic font-sans text-[12px] text-ink-muted"> · asked by {framed[1]}</span>}
          </div>
        )}
      </button>
      {open && (
        <div className="pb-3">
          <div className="px-5 pt-1 text-2xs uppercase tracking-[0.08em] text-ink-muted">
            {newest ? "Changed since this draft" : "What this turn changed"}
          </div>
          {files === null ? null : files.length === 0 ? (
            <p className="px-5 py-2 font-serif italic text-[13.5px] text-ink-muted">Nothing changed.</p>
          ) : (
            <FileList files={files} />
          )}
          {confirm ? (
            <div className="mx-5 mt-1 p-3 rounded-lg bg-warn/10 border border-warn/40">
              <p className="font-serif text-[14px] text-ink leading-snug">
                {confirm === "scene"
                  ? "Every character's folder goes back to how it was at this moment."
                  : "The folder goes back to how it was in this draft."}{" "}
                What's there now is kept as a draft first, so you can come back.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  onClick={go}
                  disabled={working}
                  className="h-8 px-3 rounded-md bg-accent text-on-accent text-[13px] font-medium hover:bg-accent-dim disabled:opacity-60 transition-colors"
                >
                  {working ? "Returning…" : "Return"}
                </button>
                <button
                  onClick={() => setConfirm(null)}
                  className="h-8 px-3 rounded-md border border-line text-ink-2 text-[13px] hover:bg-hover hover:text-ink transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="px-5 mt-1 flex flex-wrap gap-2">
              <button
                onClick={() => setConfirm("one")}
                disabled={busy}
                title={busy ? "Wait until the turn ends" : "Put the files back as they were in this draft"}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-line text-ink-2 text-[13px] hover:bg-hover hover:text-ink disabled:opacity-60 transition-colors"
              >
                <Undo2 size={13} /> {WORDS.returnToDraft}
              </button>
              {cast.length > 1 && (
                <button
                  onClick={() => setConfirm("scene")}
                  title="Every character of this scene goes back to its draft from this moment"
                  className="h-8 px-3 rounded-md border border-line text-ink-2 text-[13px] hover:bg-hover hover:text-ink transition-colors"
                >
                  {WORDS.returnScene}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
