import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff, Lock, Plus, Trash2, X } from "lucide-react";
import { open as pickFile } from "@tauri-apps/plugin-dialog";
import { useMeStore } from "@/stores/me";
import { useWorkspacesStore } from "@/stores/workspaces";
import { toast } from "@/stores/toasts";
import { WORDS } from "@/lib/narrative";
import { KIND_ICON } from "@/components/MeTile";
import {
  meAddFile, meChangePassword, meCreate, meDelete, mePreview, meReveal, meSave, meUnlock,
  type MeItem, type MeItemInput, type MeKind,
} from "@/lib/tauri";

// Me (D48): the page where the user keeps their own information for every
// agent. Facts and files can be public (any agent of an allowed scene) or
// private (agents connected to Me); secrets and accounts are always secret:
// agents use them (typed into a site's password field, or handed to one
// command) after the user allows it, and never read them.

const KIND_WORD: Record<MeKind, string> = { fact: "Fact", file: "File", secret: "Secret", account: "Account" };
const KIND_HINT: Record<MeKind, string> = {
  fact: "Address, phone, ID number, sizes, preferences…",
  file: "CV, portfolio, photos, scanned documents",
  secret: "API keys, tokens, card numbers — used, never shown",
  account: "A site's username and password — typed only on that site",
};

const field =
  "w-full bg-surface-2 border border-line rounded-lg px-2.5 py-1.5 text-[13px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent/60";
const label = "block text-2xs text-ink-muted font-semibold uppercase tracking-[0.08em] mb-1";
const button =
  "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium border border-line text-ink-2 hover:text-ink hover:bg-hover disabled:opacity-50 transition-colors";
const primary =
  "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium bg-accent text-on-accent hover:opacity-90 disabled:opacity-50 transition-opacity";

function size(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
}

/** Who may see it, in words. */
function reach(i: MeItem): string {
  const where = !i.scenes ? "every scene" : i.scenes.length === 0 ? "no scene" : i.scenes.join(", ");
  const who = i.level === "public" ? "any agent" : i.level === "private" ? "connected agents" : "connected agents, asking you each time";
  return `${who} · ${where}`;
}

export default function MePanel() {
  const open = useMeStore((s) => s.open);
  const setOpen = useMeStore((s) => s.setOpen);
  const status = useMeStore((s) => s.status);
  const items = useMeStore((s) => s.items);
  const refresh = useMeStore((s) => s.refresh);
  const lock = useMeStore((s) => s.lock);
  const reduceMotion = useReducedMotion();
  const [editing, setEditing] = useState<MeItemInput | null>(null);

  useEffect(() => {
    if (open) void refresh().catch(() => {});
    else setEditing(null);
  }, [open, refresh]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="me-panel"
          aria-label={WORDS.me}
          initial={reduceMotion ? false : { x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { x: 24, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          className="absolute top-0 right-0 h-full w-[420px] z-30 flex flex-col bg-surface border-l border-line shadow-float"
        >
          <div className="px-5 pt-5 pb-3 flex items-start gap-3 shrink-0">
            <div className="flex-1 min-w-0">
              <div className="font-serif text-[22px] font-semibold text-ink leading-tight">{WORDS.me}</div>
              <div className="font-serif italic text-[13.5px] text-ink-2 mt-0.5">{WORDS.meHint}</div>
            </div>
            {status.unlocked && (
              <button
                onClick={() => void lock()}
                title="Lock Me: agents can't read anything until you unlock it again"
                aria-label="Lock Me"
                className="shrink-0 p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-hover transition-colors"
              >
                <Lock size={15} />
              </button>
            )}
            <button
              onClick={() => setOpen(false)}
              aria-label="Close Me"
              className="shrink-0 p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-hover transition-colors"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-5">
            {!status.exists ? (
              <Create onDone={refresh} />
            ) : !status.unlocked ? (
              <Unlock onDone={refresh} />
            ) : editing ? (
              <Editor
                draft={editing}
                item={items.find((i) => i.id === editing.id)}
                onClose={() => setEditing(null)}
                onSaved={() => { setEditing(null); void refresh(); }}
              />
            ) : (
              <Items items={items} onEdit={setEditing} onChanged={refresh} />
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Create({ onDone }: { onDone: () => Promise<void> }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (pw !== again) return toast.error("The two passwords differ.");
    setBusy(true);
    try {
      await meCreate(pw);
      setPw("");
      setAgain("");
      await onDone();
    } catch (e) {
      toast.error(`Couldn't create Me: ${e}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex flex-col gap-3">
      <p className="font-serif text-[14px] text-ink-2 leading-relaxed">
        Keep your facts, files and passwords here once, and every agent — Claude, Codex, Gemini or any other — can use them
        instead of asking again. Everything is encrypted with a password only you know.
      </p>
      <div>
        <label className={label} htmlFor="me-pw">Password</label>
        <input id="me-pw" type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} className={field} autoComplete="new-password" />
      </div>
      <div>
        <label className={label} htmlFor="me-pw2">Again</label>
        <input id="me-pw2" type="password" value={again} onChange={(e) => setAgain(e.target.value)} className={field} autoComplete="new-password" />
      </div>
      <p className="text-[12px] text-ink-muted leading-relaxed">
        At least 8 characters. It can't be recovered: if you forget it, what's in Me is lost. Agents never see it; you type
        it once each time NarraTer opens.
      </p>
      <div>
        <button type="submit" disabled={busy || pw.length < 8} className={primary}>
          {busy ? "Creating…" : "Create Me"}
        </button>
      </div>
    </form>
  );
}

function Unlock({ onDone }: { onDone: () => Promise<void> }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await meUnlock(pw);
      setPw("");
      setWrong(false);
      await onDone();
    } catch {
      setWrong(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex flex-col gap-3">
      <p className="flex items-center gap-2 font-serif italic text-[14px] text-ink-2">
        <Lock size={14} /> Locked. Agents can't read anything until you unlock it.
      </p>
      <div>
        <label className={label} htmlFor="me-unlock">Password</label>
        <input id="me-unlock" type="password" autoFocus value={pw} onChange={(e) => { setPw(e.target.value); setWrong(false); }} className={field} autoComplete="current-password" />
        {wrong && <p className="mt-1 text-[12px] text-danger-text">Wrong password.</p>}
      </div>
      <div>
        <button type="submit" disabled={busy || !pw} className={primary}>
          {busy ? "Unlocking…" : WORDS.meUnlock}
        </button>
      </div>
    </form>
  );
}

function Items({ items, onEdit, onChanged }: { items: MeItem[]; onEdit: (d: MeItemInput) => void; onChanged: () => Promise<void> }) {
  const scene = useWorkspacesStore((s) => s.current);
  const [changing, setChanging] = useState(false);
  const blank = (kind: MeKind): MeItemInput => ({
    name: "",
    kind,
    // Private things start in this scene only; a public fact goes everywhere
    private: kind !== "fact",
    value: "",
    username: "",
    domain: "",
    about: "",
    scenes: kind === "fact" ? null : [scene],
  });
  const addFile = async () => {
    const path = await pickFile({ multiple: false, directory: false, title: "Add a file to Me" }).catch(() => null);
    if (typeof path !== "string") return;
    try {
      const it = await meAddFile(path, true, [scene]);
      await onChanged();
      onEdit({ ...it, value: undefined });
    } catch (e) {
      toast.error(`Couldn't add the file: ${e}`);
    }
  };
  const groups: MeKind[] = ["fact", "file", "account", "secret"];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className={label}>Add</div>
        <div className="grid grid-cols-2 gap-1.5">
          {groups.map((k) => {
            const Icon = KIND_ICON[k];
            return (
              <button
                key={k}
                onClick={() => (k === "file" ? void addFile() : onEdit(blank(k)))}
                title={KIND_HINT[k]}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-line text-left hover:bg-hover hover:border-line-strong transition-colors"
              >
                <Plus size={12} className="text-ink-muted shrink-0" />
                <Icon size={13} className="text-ink-2 shrink-0" />
                <span className="text-[13px] text-ink">{KIND_WORD[k]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="font-serif italic text-[14px] text-ink-2">
          Nothing here yet. Start with what agents keep asking you: your name, address, CV, the accounts they work on.
        </p>
      ) : (
        groups.map((k) => {
          const list = items.filter((i) => i.kind === k);
          if (!list.length) return null;
          return (
            <div key={k}>
              <div className={label}>{KIND_WORD[k]}s</div>
              <div className="flex flex-col">
                {list.map((i) => {
                  const Icon = KIND_ICON[i.kind];
                  return (
                    <button
                      key={i.id}
                      onClick={() => onEdit({ ...i, value: undefined })}
                      className="flex items-start gap-2.5 px-2 py-1.5 rounded-lg hover:bg-hover text-left min-w-0"
                    >
                      <Icon size={13} className="mt-1 shrink-0 text-ink-muted" />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-baseline gap-2 min-w-0">
                          <span className="font-serif text-[14px] font-semibold text-ink truncate">{i.name}</span>
                          <span className="truncate text-[12.5px] text-ink-2">
                            {i.kind === "fact" ? i.value : i.kind === "file" ? `${i.file_name} · ${size(i.size)}` : i.domain || (i.kind === "account" ? i.username : "")}
                          </span>
                        </span>
                        <span className="block text-[12px] text-ink-muted truncate">{reach(i)}</span>
                      </span>
                      <span className={`mt-1 shrink-0 text-2xs uppercase tracking-[0.08em] ${i.level === "public" ? "text-ink-muted" : "text-warn-text"}`}>
                        {i.level}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      <div className="pt-2 border-t border-line">
        {changing ? <ChangePassword onDone={() => setChanging(false)} /> : (
          <button onClick={() => setChanging(true)} className="text-[12.5px] text-ink-muted hover:text-ink underline-offset-2 hover:underline">
            Change the password
          </button>
        )}
      </div>
    </div>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [old, setOld] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await meChangePassword(old, next);
          toast.success("The password of Me changed.");
          onDone();
        } catch (err) {
          toast.error(`${err}`);
        } finally {
          setBusy(false);
        }
      }}
    >
      <input type="password" placeholder="Current password" aria-label="Current password" value={old} onChange={(e) => setOld(e.target.value)} className={field} autoComplete="current-password" />
      <input type="password" placeholder="New password (8+ characters)" aria-label="New password" value={next} onChange={(e) => setNext(e.target.value)} className={field} autoComplete="new-password" />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !old || next.length < 8} className={primary}>Change</button>
        <button type="button" onClick={onDone} className={button}>Cancel</button>
      </div>
    </form>
  );
}

function Editor({ draft, item, onClose, onSaved }: { draft: MeItemInput; item?: MeItem; onClose: () => void; onSaved: () => void }) {
  const scenes = useWorkspacesStore((s) => s.list);
  const [d, setD] = useState<MeItemInput>(draft);
  const [shown, setShown] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const set = (patch: Partial<MeItemInput>) => setD((x) => ({ ...x, ...patch }));
  const secretish = d.kind === "secret" || d.kind === "account";
  const Icon = KIND_ICON[d.kind];

  useEffect(() => {
    if (item?.kind === "file" && item.mime.startsWith("image/")) mePreview(item.id).then(setPreview).catch(() => {});
  }, [item]);

  const save = async () => {
    try {
      // An empty secret field keeps the stored value
      const value = secretish && !d.value && item?.has_value ? undefined : d.value;
      await meSave({ ...d, value });
      onSaved();
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const reveal = async () => {
    if (shown !== null) return setShown(null);
    if (!item) return;
    const v = await meReveal(item.id).catch(() => null);
    setShown(v);
    if (v !== null) window.setTimeout(() => setShown(null), 10000);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-ink-2">
        <Icon size={14} />
        <span className="text-[13px] font-medium">{KIND_WORD[d.kind]}</span>
        <span className="text-[12px] text-ink-muted truncate">{KIND_HINT[d.kind]}</span>
      </div>

      <div>
        <label className={label} htmlFor="me-name">Name</label>
        <input id="me-name" autoFocus={!d.id} value={d.name} onChange={(e) => set({ name: e.target.value })} className={field}
          placeholder={d.kind === "fact" ? "Address" : d.kind === "account" ? "LinkedIn" : d.kind === "secret" ? "GitHub token" : "CV"} />
      </div>

      {d.kind === "fact" && (
        <div>
          <label className={label} htmlFor="me-value">Value</label>
          <textarea id="me-value" rows={3} value={d.value ?? ""} onChange={(e) => set({ value: e.target.value })} className={`${field} resize-y`} />
        </div>
      )}

      {d.kind === "file" && item && (
        <div className="rounded-lg border border-line p-2.5 flex flex-col gap-2">
          <span className="font-mono text-[12px] text-ink-2 truncate">{item.file_name} · {size(item.size)}</span>
          {preview && <img src={preview} alt={item.name} className="max-h-48 object-contain rounded-md self-start" />}
        </div>
      )}

      {d.kind === "account" && (
        <div>
          <label className={label} htmlFor="me-user">Username or e-mail</label>
          <input id="me-user" value={d.username} onChange={(e) => set({ username: e.target.value })} className={field} autoComplete="off" />
        </div>
      )}

      {secretish && (
        <div>
          <label className={label} htmlFor="me-secret">{d.kind === "account" ? "Password" : "Secret"}</label>
          <div className="flex gap-1.5">
            <input
              id="me-secret"
              type={shown !== null ? "text" : "password"}
              value={shown ?? d.value ?? ""}
              readOnly={shown !== null}
              onChange={(e) => set({ value: e.target.value })}
              placeholder={item?.has_value ? "•••••••• (unchanged)" : ""}
              className={`${field} font-mono`}
              autoComplete="new-password"
            />
            {item?.has_value && (
              <button type="button" onClick={() => void reveal()} title={shown !== null ? "Hide" : "Show for 10 seconds"} aria-label={shown !== null ? "Hide" : "Show"} className={button}>
                {shown !== null ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            )}
          </div>
        </div>
      )}

      {secretish && (
        <div>
          <label className={label} htmlFor="me-site">Site</label>
          <input id="me-site" value={d.domain} onChange={(e) => set({ domain: e.target.value })} className={field} placeholder="linkedin.com" />
          <p className="mt-1 text-[12px] text-ink-muted">Agents can type it only into a password field on this site (https).{d.kind === "secret" ? " Leave empty for a key used by commands only." : ""}</p>
        </div>
      )}

      <div>
        <label className={label} htmlFor="me-about">What it's for (agents read this)</label>
        <input id="me-about" value={d.about} onChange={(e) => set({ about: e.target.value })} className={field} placeholder={d.kind === "file" ? "My CV in English, 2026" : "optional"} />
      </div>

      {!secretish && (
        <label className="flex items-start gap-2 text-[13px] text-ink-2">
          <input type="checkbox" checked={d.private} onChange={(e) => set({ private: e.target.checked })} className="mt-0.5 accent-accent" />
          <span>
            Private
            <span className="block text-[12px] text-ink-muted">Only agents connected to Me on the canvas can read it.</span>
          </span>
        </label>
      )}

      <div>
        <div className={label}>Scenes that can use it</div>
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          <input type="radio" checked={d.scenes === null} onChange={() => set({ scenes: null })} className="accent-accent" /> Every scene
        </label>
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          <input type="radio" checked={d.scenes !== null} onChange={() => set({ scenes: d.scenes ?? [] })} className="accent-accent" /> Only these
        </label>
        {d.scenes !== null && (
          <div className="mt-1 ml-5 flex flex-col gap-0.5 max-h-36 overflow-y-auto">
            {scenes.map((s) => (
              <label key={s} className="flex items-center gap-2 text-[13px] text-ink">
                <input
                  type="checkbox"
                  checked={d.scenes!.includes(s)}
                  onChange={(e) => set({ scenes: e.target.checked ? [...d.scenes!, s] : d.scenes!.filter((x) => x !== s) })}
                  className="accent-accent"
                />
                <span className="font-serif">{s}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button type="submit" disabled={!d.name.trim()} className={primary}>Save</button>
        <button type="button" onClick={onClose} className={button}>Cancel</button>
        <span className="flex-1" />
        {d.id && (confirming ? (
          <button
            type="button"
            onClick={async () => {
              await meDelete(d.id!).catch((e) => toast.error(`${e}`));
              onSaved();
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium border border-danger/50 text-danger-text hover:bg-danger/10"
          >
            <Trash2 size={13} /> Delete for good
          </button>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} title="Delete" aria-label="Delete" className={button}>
            <Trash2 size={13} />
          </button>
        ))}
      </div>
    </form>
  );
}
