import { Terminal, Bot, Code2, Wrench, Sparkles, Braces, type LucideIcon } from "lucide-react";
import { isWindows } from "@/lib/platform";

// Agent presets as data. The communication protocol is the same for every
// one of them (CLI + skill + screen-state), so a preset only says how to
// launch the program and how to show it.
export type AgentType = "shell" | "claude" | "codex" | "gemini" | "opencode" | "custom";

// Identity colours (docs/design.md, "Identidade dos agentes"): CSS tokens with a
// Day and a Night value, shown only on the agent icon and initial, never as state. Hues stay clear
// of the state colours where the vendor's brand allows.
export interface AgentPreset {
  label: string;
  description: string;
  color: string;
  Icon: LucideIcon;
  /** Program launched (custom terminals bring their own command). */
  command?: string;
  /** Flag that bypasses the agent's permission prompts, when it has one. */
  skipPermissionsArgs?: string[];
  /** Flag that picks the model (`--model sonnet`), when the CLI has one. */
  modelFlag?: string;
  /** Models offered as choices (the CLI's own aliases, so they follow its latest version).
   * Anything else is typed under "Other". */
  models?: ModelChoice[];
}

export interface ModelChoice {
  /** Value passed to the model flag. */
  id: string;
  label: string;
  hint: string;
}

export const AGENT_PRESETS: Record<AgentType, AgentPreset> = {
  shell: {
    label: "Shell",
    description: isWindows ? "PowerShell — default terminal" : "bash / zsh / fish — default terminal",
    color: "var(--agent-shell)",
    Icon: Terminal,
  },
  claude: {
    label: "Claude Code",
    description: "Anthropic's coding agent",
    color: "var(--agent-claude)",
    Icon: Bot,
    command: "claude",
    skipPermissionsArgs: ["--dangerously-skip-permissions"],
    modelFlag: "--model",
    // Claude Code's aliases always point at the latest model of each family (`claude --help`)
    models: [
      { id: "opus", label: "Opus", hint: "most capable" },
      { id: "sonnet", label: "Sonnet", hint: "balanced" },
      { id: "haiku", label: "Haiku", hint: "fastest, cheapest" },
      { id: "fable", label: "Fable", hint: "Claude's newest family" },
    ],
  },
  codex: {
    label: "Codex",
    description: "OpenAI's coding agent",
    color: "var(--agent-codex)",
    Icon: Code2,
    command: "codex",
    skipPermissionsArgs: ["--dangerously-bypass-approvals-and-sandbox"],
    modelFlag: "--model",
  },
  gemini: {
    label: "Gemini CLI",
    description: "Google's coding agent",
    color: "var(--agent-gemini)",
    Icon: Sparkles,
    command: "gemini",
    skipPermissionsArgs: ["--yolo"],
    modelFlag: "--model",
  },
  opencode: {
    label: "OpenCode",
    description: "Open-source coding agent",
    color: "var(--agent-opencode)",
    Icon: Braces,
    command: "opencode",
    modelFlag: "--model",
  },
  custom: {
    label: "Custom",
    description: "Any command (aider, qwen, agy…)",
    color: "var(--agent-custom)",
    Icon: Wrench,
  },
};

export const AGENT_ORDER: AgentType[] = ["shell", "claude", "codex", "gemini", "opencode", "custom"];

/** Unknown types from older scenes fall back to the custom preset. */
export function presetOf(type: string | undefined): AgentPreset {
  return AGENT_PRESETS[(type ?? "shell") as AgentType] ?? AGENT_PRESETS.custom;
}

export interface SpawnSpec {
  command: string;
  args?: string[];
}

/**
 * How to launch an agent. Deliberately free of protocol plumbing: no system
 * prompt, no MCP config, no hooks — agents learn NarraTer from the installed
 * skill and their role files, and talk through the `narrater` CLI.
 */
export function getSpawnSpec(
  agentType: AgentType,
  customCommand?: string,
  skipPermissions?: boolean,
  orchestrator?: boolean,
  model?: string,
): SpawnSpec {
  if (agentType === "shell") return { command: "/bin/bash" };
  if (agentType === "custom") return { command: customCommand?.trim() || "/bin/bash" };

  const preset = AGENT_PRESETS[agentType];
  const args: string[] = [];
  if (agentType === "claude") {
    // Pre-approve the narrater CLI so teammates can talk without a prompt
    args.push("--allowedTools", "Bash(narrater:*)");
    // Delegate-only role: no file-editing tools (deny rules also cover
    // subagents). Bash stays — `narrater` runs through it.
    if (orchestrator) args.push("--disallowedTools", "Edit", "Write", "NotebookEdit");
  }
  if (skipPermissions && preset.skipPermissionsArgs) args.push(...preset.skipPermissionsArgs);
  // The model is launch configuration, like the permission flag — not protocol (D01)
  const chosen = normalizeModel(agentType, model);
  if (chosen && preset.modelFlag) args.push(preset.modelFlag, chosen);
  return { command: preset.command ?? agentType, args };
}

/**
 * The model as the CLI expects it. A model typed by hand like "Opus 5.5" became
 * `--model Opus 5.5`, which the CLI rejects: a known family name followed by a
 * version maps to that family's alias (the alias already means the latest).
 * Anything else passes through untouched — the CLI is the judge of full names.
 */
export function normalizeModel(agentType: AgentType, model?: string): string | undefined {
  const raw = model?.trim();
  if (!raw) return undefined;
  const choices = AGENT_PRESETS[agentType]?.models ?? [];
  const lower = raw.toLowerCase();
  const exact = choices.find((c) => c.id === lower || c.label.toLowerCase() === lower);
  if (exact) return exact.id;
  const family = choices.find((c) => new RegExp(`^(claude[- ])?${c.id}[- ]?v?[0-9][0-9.\\-]*$`).test(lower));
  if (family && /\s/.test(raw)) return family.id;
  return raw;
}
