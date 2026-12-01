import { useEffect, useState } from "react";
import { Feather, FolderOpen, ShieldOff } from "lucide-react";
import { AGENT_PRESETS, type AgentType } from "@/lib/agents";
import { WORDS } from "@/lib/narrative";
import { sceneFolder, stageScene } from "@/lib/staging";
import { useWorkspacesStore } from "@/stores/workspaces";
import { toast } from "@/stores/toasts";
import ModelPicker from "@/components/ui/ModelPicker";

// The narrator writes the premise; the Director (an agent of their choice)
// casts the scene and begins (D35). Used on the empty canvas and on the
// premise page of a scene that has no Director yet.

const DIRECTORS: AgentType[] = ["claude", "codex", "gemini", "opencode"];
const LAST_KEY = "narrater.director";

function lastChoice(): { agentType: AgentType; model: string } {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}");
    if (DIRECTORS.includes(v.agentType)) return { agentType: v.agentType, model: typeof v.model === "string" ? v.model : "" };
  } catch {
    /* nothing remembered */
  }
  return { agentType: "claude", model: "" };
}

export default function StageForm({
  scene,
  position,
  compact,
  onStaged,
}: {
  scene: string;
  position: () => { x: number; y: number };
  /** Inside the premise page (narrower, no folder hint). */
  compact?: boolean;
  onStaged?: () => void;
}) {
  const sceneDir = useWorkspacesStore((s) => s.layout.scenes[scene]?.dir ?? null);
  const [premise, setPremise] = useState("");
  const [agentType, setAgentType] = useState<AgentType>(() => lastChoice().agentType);
  const [model, setModel] = useState(() => lastChoice().model);
  const [dir, setDir] = useState(sceneDir ?? sceneFolder(scene));
  const [skip, setSkip] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => setDir(sceneDir ?? sceneFolder(scene)), [scene, sceneDir]);

  const preset = AGENT_PRESETS[agentType];
  const submit = async () => {
    if (!premise.trim() || busy) return;
    setBusy(true);
    try {
      await stageScene({ scene, premise, agentType, model, dir: dir.trim() || sceneFolder(scene), skipPermissions: skip, position: position() });
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify({ agentType, model }));
      } catch {
        /* not remembered */
      }
      setPremise("");
      onStaged?.();
    } catch (e) {
      toast.error(`Could not set the scene: ${e}`);
    } finally {
      setBusy(false);
    }
  };

  const chip = (active: boolean) =>
    `flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${
      active ? "bg-surface-2 border-line-strong text-ink" : "border-line text-ink-2 hover:text-ink hover:border-line-strong"
    }`;

  return (
    <div className={`flex flex-col gap-3 text-left ${compact ? "" : "w-[520px] max-w-[calc(100vw-32px)] p-5 rounded-[14px] bg-surface border border-line shadow-tile"}`}>
      <label className="block">
        <span className="block font-serif text-[17px] text-ink">{WORDS.premiseAsk}</span>
        <span className="block text-xs text-ink-muted mt-0.5">{WORDS.premiseHint}</span>
        <textarea
          value={premise}
          onChange={(e) => setPremise(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
          }}
          rows={compact ? 4 : 3}
          placeholder="Keep my LinkedIn profile up to date with what I'm building…"
          className="mt-2 w-full resize-none bg-term border border-line-strong text-ink text-[13px] rounded-lg px-3 py-2
            focus:outline-none focus:border-accent placeholder-ink-faint"
          autoFocus={!compact}
        />
      </label>

      <div>
        <span className="block text-xs text-ink-2 mb-1.5">{WORDS.director}</span>
        <div className="flex gap-1.5 flex-wrap">
          {DIRECTORS.map((t) => {
            const p = AGENT_PRESETS[t];
            return (
              <button key={t} type="button" className={chip(agentType === t)} onClick={() => { setAgentType(t); setModel(""); }}>
                <span style={{ color: p.color }}><p.Icon size={12} /></span>
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {preset.modelFlag && (
        <div>
          <span className="block text-xs text-ink-2 mb-1.5">Model</span>
          <ModelPicker key={agentType} agentType={agentType} value={model} onChange={setModel} />
        </div>
      )}

      <label className="block">
        <span className="flex items-center gap-1.5 text-xs text-ink-2 mb-1.5">
          <FolderOpen size={12} /> Folder
        </span>
        <input
          type="text"
          value={dir}
          onChange={(e) => setDir(e.target.value)}
          className="w-full bg-term border border-line-strong text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-accent font-mono"
        />
      </label>

      {preset.skipPermissionsArgs && (
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} className="mt-0.5 accent-[var(--warn)]" />
          <span className="text-xs text-ink-2 leading-snug">
            <span className="inline-flex items-center gap-1 font-medium"><ShieldOff size={12} /> Act without asking</span>
            {" "}— the cast runs <code className="font-mono">{preset.skipPermissionsArgs.join(" ")}</code> in this folder.
          </span>
        </label>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!premise.trim() || busy}
        className="self-start flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium text-on-accent bg-accent hover:bg-accent-dim
          disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        title="Ctrl+Enter"
      >
        <Feather size={14} /> {busy ? "Setting the scene…" : WORDS.setScene}
      </button>
    </div>
  );
}
