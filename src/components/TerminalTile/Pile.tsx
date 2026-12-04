import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { Plus, Radio, StickyNote, Trash2 } from "lucide-react";
import { useCanvasStore, type AppNode, type NoteNodeData } from "@/stores/canvas";
import { stuckNotes } from "@/lib/postits";
import { WORDS } from "@/lib/narrative";
import { entering } from "@/lib/entrance";
import { workChanges } from "@/lib/tauri";
import { ChangesTab } from "@/components/AgentPanel";
import DraftsTab from "@/components/AgentPanel/DraftsTab";

// The character's pile (D43, docs/design.md "A pilha do personagem"):
// - its notes are post-its stuck behind its page, the title peeking out under
//   the page; a click pulls one out to read and write, another puts it back;
// - the folded corner of the page turns it over: on the back, what changed in
//   its folder and its earlier drafts (the same as on its page, F6 and D41).

const sizeOf = (n: AppNode) => ({
  w: n.measured?.width ?? n.width ?? (n.style?.width as number) ?? 520,
  h: n.measured?.height ?? n.height ?? (n.style?.height as number) ?? 360,
});

/** The post-its stuck behind character `id`, in the order they were stuck. */
function useStuck(id: string): string[] {
  return useCanvasStore(
    useShallow((s) => {
      const owner = stuckNotes(s.nodes, s.edges);
      return [...owner].filter(([, t]) => t === id).map(([n]) => n);
    })
  );
}

export function PostIts({ id }: { id: string }) {
  const notes = useStuck(id);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (open && !notes.includes(open)) setOpen(null);
  }, [notes, open]);

  // A new post-it, stuck behind the character and open to be written
  const add = useCallback(() => {
    const st = useCanvasStore.getState();
    const me = st.nodes.find((n) => n.id === id);
    const noteId = st.addNoteNode(me ? { x: me.position.x + sizeOf(me).w + 40, y: me.position.y } : undefined, {
      label: "Note",
      content: "",
    });
    st.addEdge({ id: `edge-${crypto.randomUUID().slice(0, 8)}`, source: id, target: noteId, type: "agent-note" });
    setOpen(noteId);
  }, [id]);

  return (
    <>
      {/* Behind the page: only the titles show, under its bottom edge */}
      <div className="absolute right-5 top-full -mt-2.5 flex flex-row-reverse items-start gap-1.5" style={{ zIndex: -1 }}>
        {notes.map((n, i) => (
          <PostItTab key={n} noteId={n} tilt={i % 2 ? -1.6 : 1.4} open={open === n} onClick={() => setOpen(open === n ? null : n)} />
        ))}
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); add(); }}
          title="Stick a new note behind this character"
          aria-label="Stick a new note behind this character"
          className="nodrag h-[38px] pt-[12px] px-2.5 flex items-start gap-1 rounded-b-[4px] border border-dashed border-note-line text-note-text font-serif italic text-[13px] opacity-0 group-hover:opacity-100 hover:bg-note transition-opacity"
        >
          <Plus size={12} className="mt-[3px]" /> {WORDS.newPostIt}
        </button>
      </div>
      {open && <PostItSheet noteId={open} owner={id} onClose={() => setOpen(null)} />}
    </>
  );
}

const PostItTab = memo(function PostItTab({
  noteId, tilt, open, onClick,
}: { noteId: string; tilt: number; open: boolean; onClick: () => void }) {
  const d = useCanvasStore((s) => s.nodes.find((n) => n.id === noteId)?.data as NoteNodeData | undefined);
  // A note stuck now (an agent wrote one, the narrator drew a line) slides in
  const [enter] = useState(() => entering(noteId));
  if (!d) return null;
  const live = d.isAgentLive === true;
  return (
    <button
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={`${d.label} — ${open ? "put it back" : "pull it out"}${d.content ? `\n\n${d.content.slice(0, 200)}` : ""}`}
      aria-expanded={open}
      className={`nodrag w-[140px] h-[42px] pt-[13px] px-3 text-left rounded-b-[4px] bg-note border border-note-line shadow-tile transition-[translate] duration-200 hover:translate-y-[3px] ${
        open ? "translate-y-[3px]" : ""
      } ${live ? "ring-2 ring-accent/40" : ""} ${enter ? "narrater-enter" : ""}`}
      style={{ rotate: `${tilt}deg` }}
    >
      <span className="flex items-center gap-1 font-serif text-[13.5px] font-semibold text-ink truncate">
        <span className="font-normal text-note-text">##</span>
        <span className="truncate">{d.label}</span>
        {live && <Radio size={11} className="shrink-0 text-accent-text animate-pulse" />}
      </span>
    </button>
  );
});

/** A post-it pulled out from behind the page: read it, write it, put it back. */
function PostItSheet({ noteId, owner, onClose }: { noteId: string; owner: string; onClose: () => void }) {
  const d = useCanvasStore((s) => s.nodes.find((n) => n.id === noteId)?.data as NoteNodeData | undefined);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const [title, setTitle] = useState(d?.label ?? "Note");
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setTitle(d?.label ?? "Note"), [d?.label]);
  useEffect(() => {
    if (!d?.content) textRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);
  // An agent writing follows the tail, like the note on the desk
  useEffect(() => {
    if (d?.isAgentLive && textRef.current) textRef.current.scrollTop = textRef.current.scrollHeight;
  }, [d?.content, d?.isAgentLive]);
  if (!d) return null;

  const leaveOnDesk = () => {
    const st = useCanvasStore.getState();
    const me = st.nodes.find((n) => n.id === owner);
    if (me) st.moveNode(noteId, { x: me.position.x + sizeOf(me).w + 48, y: me.position.y + 24 });
    st.updateNodeData(noteId, { loose: true });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-label={`Note: ${d.label}`}
      className="nodrag nowheel absolute right-4 bottom-3 z-20 w-[min(320px,calc(100%-32px))] h-[min(260px,calc(100%-56px))] flex flex-col bg-note border border-note-line shadow-float narrater-postit-out"
      style={{ borderRadius: "4px 14px 14px 14px", rotate: "-0.6deg" }}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
    >
      <div className="flex items-center gap-2 px-3 py-2 shrink-0 border-b border-note-line">
        <StickyNote size={13} className="text-note-text shrink-0" />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => updateNodeData(noteId, { label: title.trim() || "Note" })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          aria-label="Note title"
          className="flex-1 min-w-0 bg-transparent font-serif text-[14.5px] font-semibold text-ink outline-none"
        />
        {d.isAgentLive === true && (
          <span className="flex items-center gap-1 font-serif italic text-[12px] text-accent-text animate-pulse">
            <Radio size={11} /> being written
          </span>
        )}
        <button
          onClick={() => useCanvasStore.getState().removeNode(noteId)}
          title="Throw the note away"
          aria-label="Throw the note away"
          className="p-0.5 rounded text-ink-muted hover:text-danger-text transition-colors"
        >
          <Trash2 size={12} />
        </button>
      </div>
      <textarea
        ref={textRef}
        value={d.content}
        onChange={(e) => updateNodeData(noteId, { content: e.target.value })}
        placeholder="Write in the margin…"
        className="flex-1 resize-none bg-transparent text-ink font-serif text-[14.5px] px-4 pt-1 pb-2 outline-none placeholder-ink-faint"
        style={{
          lineHeight: "24px",
          backgroundImage: "linear-gradient(var(--note-rule) 1px, transparent 1px)",
          backgroundSize: "100% 24px",
          backgroundPosition: "0 23px",
          backgroundAttachment: "local",
        }}
      />
      <div className="flex items-center gap-1 px-2 py-1.5 shrink-0 border-t border-note-line">
        <button
          onClick={leaveOnDesk}
          title="Take it from behind the page and leave it on the desk, with its dotted line"
          className="h-7 px-2.5 rounded-md text-[12px] text-note-text hover:bg-hover transition-colors"
        >
          {WORDS.leaveOnDesk}
        </button>
        <span className="flex-1" />
        <button
          onClick={onClose}
          className="h-7 px-3 rounded-md text-[12px] font-medium text-ink bg-surface/70 border border-note-line hover:bg-surface transition-colors"
        >
          {WORDS.putBack}
        </button>
      </div>
    </div>
  );
}

/** How many files changed in the character's folder (git), re-read when a turn ends. */
export function useChangedCount(id: string, status: string): number {
  const [count, setCount] = useState(0);
  const running = status === "running";
  useEffect(() => {
    if (running) return;
    let live = true;
    workChanges(id)
      .then((c) => live && setCount(c.repo ? c.files.length : 0))
      .catch(() => live && setCount(0));
    return () => { live = false; };
  }, [id, running]);
  return count;
}

/** The folded corner: turns the page over (and back). */
export function DogEar({ turned, changed, onTurn }: { turned: boolean; changed: number; onTurn: () => void }) {
  return (
    <button
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onTurn(); }}
      title={turned ? "Turn the page back to its screen" : "Turn the page over: what changed and the earlier drafts"}
      aria-label={turned ? "Turn the page back" : "Turn the page over"}
      className="nodrag group/ear absolute right-0 bottom-0 z-[15] flex items-end gap-1.5 pl-2"
    >
      <span
        className={`mb-1 flex items-center gap-1.5 font-serif italic text-[12.5px] text-ink-muted transition-opacity ${
          turned ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        {turned ? WORDS.turnBack : WORDS.history}
        {!turned && changed > 0 && (
          <span className="not-italic font-sans text-2xs font-medium text-ink rounded px-1.5 bg-highlight">
            {changed} changed
          </span>
        )}
      </span>
      <span
        className="block w-[22px] h-[22px] rounded-tl-[5px] group-hover/ear:w-[28px] group-hover/ear:h-[28px] transition-all"
        style={{
          background: "linear-gradient(135deg, transparent 50%, var(--surface-2) 50%)",
          boxShadow: "-1px -1px 2px rgb(var(--text-rgb) / 0.12)",
        }}
      />
    </button>
  );
}

/** The back of the page: what changed in its folder, and its earlier drafts. */
export function Verso({ id, status, name }: { id: string; status: string; name: string }) {
  return (
    <div className="nodrag nowheel absolute inset-0 z-10 flex flex-col bg-surface overflow-y-auto pb-8" onMouseDown={(e) => e.stopPropagation()}>
      <div className="px-5 pt-3 pb-1 text-2xs font-semibold uppercase tracking-[0.08em] text-ink-muted select-none">
        {WORDS.pageChanges}
      </div>
      <ChangesTab id={id} status={status} />
      <div className="px-5 pt-4 pb-1 text-2xs font-semibold uppercase tracking-[0.08em] text-ink-muted select-none border-t border-line">
        {WORDS.pageDrafts}
      </div>
      <DraftsTab id={id} status={status} name={name} />
    </div>
  );
}
