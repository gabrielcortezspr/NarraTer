import { useState } from "react";
import { AGENT_PRESETS, type AgentType } from "@/lib/agents";

// Picks the model an agent runs: the CLI's default, one of its aliases as a
// chip, or a name typed under "Other". Typing was the only way before, and a
// typed "opus 5.5" made `claude --model "opus 5.5"` refuse to start.
export default function ModelPicker({
  agentType,
  value,
  onChange,
}: {
  agentType: AgentType;
  value: string;
  onChange: (model: string) => void;
}) {
  const preset = AGENT_PRESETS[agentType];
  const choices = preset.models ?? [];
  const known = !value || choices.some((c) => c.id === value);
  const [other, setOther] = useState(!known);
  if (!preset.modelFlag) return null;

  const chip = (active: boolean) =>
    `px-2.5 py-1 rounded-full text-xs border transition-colors ${
      active ? "bg-accent/10 border-accent text-accent-text" : "border-line text-ink-2 hover:text-ink hover:border-line-strong"
    }`;

  return (
    <div>
      <div className="flex gap-1.5 flex-wrap">
        <button type="button" className={chip(!value && !other)} onClick={() => { setOther(false); onChange(""); }}
          title={`No ${preset.modelFlag}: the CLI's own default`}>
          Default
        </button>
        {choices.map((c) => (
          <button key={c.id} type="button" className={chip(value === c.id && !other)} title={`${c.hint} · ${preset.modelFlag} ${c.id}`}
            onClick={() => { setOther(false); onChange(c.id); }}>
            {c.label}
          </button>
        ))}
        <button type="button" className={chip(other)} onClick={() => { setOther(true); if (known) onChange(""); }}>
          Other…
        </button>
      </div>
      {other && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`full model name · runs ${preset.command} ${preset.modelFlag} NAME`}
          className="mt-2 w-full bg-term border border-line-strong text-ink text-xs rounded-lg px-3 py-2
            focus:outline-none focus:border-accent font-mono placeholder-ink-faint"
          autoFocus
        />
      )}
    </div>
  );
}
