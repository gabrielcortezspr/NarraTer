// Cena de 30 personagens em grade (6×5) e 49 fios, para medir o custo dos fios de tinta (D38).
// Gerada a partir de mock.js; usada por bench/ui/perf-fios.cjs.
// Backend Tauri falso: renderiza o frontend REAL no navegador, sem o app, para
// conferir o visual (docs/design.md). Injetado antes da página pelo shot.cjs.
// Cena fixa: Narrador (Claude, Maestro), Dev (Codex, trabalhando), Reviewer
// (Claude, esperando por você), uma nota e um portal. Para outra cena, edite
// `scene` e `out` abaixo. Comandos desconhecidos devolvem [] (listas) ou null.
(() => {
  const cbs = new Map(); let next = 1;
  const listeners = {}; // event -> [handlerId]
  const W = "/home/gabriel/projetos/loja";
  const scene = {
    nodes: [
      { id: "T0", node_type: "terminal", x: 0, y: 0, width: 460, height: 300, agent_type: "claude", label: "T0", cwd: W },
      { id: "T1", node_type: "terminal", x: 700, y: 0, width: 460, height: 300, agent_type: "claude", label: "T1", cwd: W },
      { id: "T2", node_type: "terminal", x: 1400, y: 0, width: 460, height: 300, agent_type: "claude", label: "T2", cwd: W },
      { id: "T3", node_type: "terminal", x: 2100, y: 0, width: 460, height: 300, agent_type: "claude", label: "T3", cwd: W },
      { id: "T4", node_type: "terminal", x: 2800, y: 0, width: 460, height: 300, agent_type: "claude", label: "T4", cwd: W },
      { id: "T5", node_type: "terminal", x: 3500, y: 0, width: 460, height: 300, agent_type: "claude", label: "T5", cwd: W },
      { id: "T6", node_type: "terminal", x: 0, y: 520, width: 460, height: 300, agent_type: "claude", label: "T6", cwd: W },
      { id: "T7", node_type: "terminal", x: 700, y: 520, width: 460, height: 300, agent_type: "claude", label: "T7", cwd: W },
      { id: "T8", node_type: "terminal", x: 1400, y: 520, width: 460, height: 300, agent_type: "claude", label: "T8", cwd: W },
      { id: "T9", node_type: "terminal", x: 2100, y: 520, width: 460, height: 300, agent_type: "claude", label: "T9", cwd: W },
      { id: "T10", node_type: "terminal", x: 2800, y: 520, width: 460, height: 300, agent_type: "claude", label: "T10", cwd: W },
      { id: "T11", node_type: "terminal", x: 3500, y: 520, width: 460, height: 300, agent_type: "claude", label: "T11", cwd: W },
      { id: "T12", node_type: "terminal", x: 0, y: 1040, width: 460, height: 300, agent_type: "claude", label: "T12", cwd: W },
      { id: "T13", node_type: "terminal", x: 700, y: 1040, width: 460, height: 300, agent_type: "claude", label: "T13", cwd: W },
      { id: "T14", node_type: "terminal", x: 1400, y: 1040, width: 460, height: 300, agent_type: "claude", label: "T14", cwd: W },
      { id: "T15", node_type: "terminal", x: 2100, y: 1040, width: 460, height: 300, agent_type: "claude", label: "T15", cwd: W },
      { id: "T16", node_type: "terminal", x: 2800, y: 1040, width: 460, height: 300, agent_type: "claude", label: "T16", cwd: W },
      { id: "T17", node_type: "terminal", x: 3500, y: 1040, width: 460, height: 300, agent_type: "claude", label: "T17", cwd: W },
      { id: "T18", node_type: "terminal", x: 0, y: 1560, width: 460, height: 300, agent_type: "claude", label: "T18", cwd: W },
      { id: "T19", node_type: "terminal", x: 700, y: 1560, width: 460, height: 300, agent_type: "claude", label: "T19", cwd: W },
      { id: "T20", node_type: "terminal", x: 1400, y: 1560, width: 460, height: 300, agent_type: "claude", label: "T20", cwd: W },
      { id: "T21", node_type: "terminal", x: 2100, y: 1560, width: 460, height: 300, agent_type: "claude", label: "T21", cwd: W },
      { id: "T22", node_type: "terminal", x: 2800, y: 1560, width: 460, height: 300, agent_type: "claude", label: "T22", cwd: W },
      { id: "T23", node_type: "terminal", x: 3500, y: 1560, width: 460, height: 300, agent_type: "claude", label: "T23", cwd: W },
      { id: "T24", node_type: "terminal", x: 0, y: 2080, width: 460, height: 300, agent_type: "claude", label: "T24", cwd: W },
      { id: "T25", node_type: "terminal", x: 700, y: 2080, width: 460, height: 300, agent_type: "claude", label: "T25", cwd: W },
      { id: "T26", node_type: "terminal", x: 1400, y: 2080, width: 460, height: 300, agent_type: "claude", label: "T26", cwd: W },
      { id: "T27", node_type: "terminal", x: 2100, y: 2080, width: 460, height: 300, agent_type: "claude", label: "T27", cwd: W },
      { id: "T28", node_type: "terminal", x: 2800, y: 2080, width: 460, height: 300, agent_type: "claude", label: "T28", cwd: W },
      { id: "T29", node_type: "terminal", x: 3500, y: 2080, width: 460, height: 300, agent_type: "claude", label: "T29", cwd: W }],
    edges: [
      { id: "h0", source: "T0", target: "T1", edge_type: "agent-pipe" },
      { id: "v0", source: "T0", target: "T6", edge_type: "agent-pipe" },
      { id: "h1", source: "T1", target: "T2", edge_type: "agent-pipe" },
      { id: "v1", source: "T1", target: "T7", edge_type: "agent-pipe" },
      { id: "h2", source: "T2", target: "T3", edge_type: "agent-pipe" },
      { id: "v2", source: "T2", target: "T8", edge_type: "agent-pipe" },
      { id: "h3", source: "T3", target: "T4", edge_type: "agent-pipe" },
      { id: "v3", source: "T3", target: "T9", edge_type: "agent-pipe" },
      { id: "h4", source: "T4", target: "T5", edge_type: "agent-pipe" },
      { id: "v4", source: "T4", target: "T10", edge_type: "agent-pipe" },
      { id: "v5", source: "T5", target: "T11", edge_type: "agent-pipe" },
      { id: "h6", source: "T6", target: "T7", edge_type: "agent-pipe" },
      { id: "v6", source: "T6", target: "T12", edge_type: "agent-pipe" },
      { id: "h7", source: "T7", target: "T8", edge_type: "agent-pipe" },
      { id: "v7", source: "T7", target: "T13", edge_type: "agent-pipe" },
      { id: "h8", source: "T8", target: "T9", edge_type: "agent-pipe" },
      { id: "v8", source: "T8", target: "T14", edge_type: "agent-pipe" },
      { id: "h9", source: "T9", target: "T10", edge_type: "agent-pipe" },
      { id: "v9", source: "T9", target: "T15", edge_type: "agent-pipe" },
      { id: "h10", source: "T10", target: "T11", edge_type: "agent-pipe" },
      { id: "v10", source: "T10", target: "T16", edge_type: "agent-pipe" },
      { id: "v11", source: "T11", target: "T17", edge_type: "agent-pipe" },
      { id: "h12", source: "T12", target: "T13", edge_type: "agent-pipe" },
      { id: "v12", source: "T12", target: "T18", edge_type: "agent-pipe" },
      { id: "h13", source: "T13", target: "T14", edge_type: "agent-pipe" },
      { id: "v13", source: "T13", target: "T19", edge_type: "agent-pipe" },
      { id: "h14", source: "T14", target: "T15", edge_type: "agent-pipe" },
      { id: "v14", source: "T14", target: "T20", edge_type: "agent-pipe" },
      { id: "h15", source: "T15", target: "T16", edge_type: "agent-pipe" },
      { id: "v15", source: "T15", target: "T21", edge_type: "agent-pipe" },
      { id: "h16", source: "T16", target: "T17", edge_type: "agent-pipe" },
      { id: "v16", source: "T16", target: "T22", edge_type: "agent-pipe" },
      { id: "v17", source: "T17", target: "T23", edge_type: "agent-pipe" },
      { id: "h18", source: "T18", target: "T19", edge_type: "agent-pipe" },
      { id: "v18", source: "T18", target: "T24", edge_type: "agent-pipe" },
      { id: "h19", source: "T19", target: "T20", edge_type: "agent-pipe" },
      { id: "v19", source: "T19", target: "T25", edge_type: "agent-pipe" },
      { id: "h20", source: "T20", target: "T21", edge_type: "agent-pipe" },
      { id: "v20", source: "T20", target: "T26", edge_type: "agent-pipe" },
      { id: "h21", source: "T21", target: "T22", edge_type: "agent-pipe" },
      { id: "v21", source: "T21", target: "T27", edge_type: "agent-pipe" },
      { id: "h22", source: "T22", target: "T23", edge_type: "agent-pipe" },
      { id: "v22", source: "T22", target: "T28", edge_type: "agent-pipe" },
      { id: "v23", source: "T23", target: "T29", edge_type: "agent-pipe" },
      { id: "h24", source: "T24", target: "T25", edge_type: "agent-pipe" },
      { id: "h25", source: "T25", target: "T26", edge_type: "agent-pipe" },
      { id: "h26", source: "T26", target: "T27", edge_type: "agent-pipe" },
      { id: "h27", source: "T27", target: "T28", edge_type: "agent-pipe" },
      { id: "h28", source: "T28", target: "T29", edge_type: "agent-pipe" }],
  };
  const out = {
    "Narrador": "\x1b[1m✻ Claude Code\x1b[0m  opus · ~/projetos/loja\r\n\r\n> Adicione um carrinho com cupom de desconto\r\n\r\n● Vou delegar ao Dev e pedir revisão.\r\n  \x1b[2mnarrater ask Dev \"Implemente o carrinho...\" --check \"npm test\"\x1b[0m\r\n  ⎿ queued #12 → Dev\r\n",
    "Dev": "\x1b[1m>_ OpenAI Codex\x1b[0m (gpt-5)\r\n\r\n› [from Narrador] Implemente o carrinho com cupom\r\n\r\n• Editing src/cart.ts (+84 -3)\r\n• Running npm test\r\n  \x1b[32m✓ 18 passed\x1b[0m\r\n\r\n\x1b[2m◦ Working (42s • esc to interrupt)\x1b[0m\r\n",
    "Reviewer": "\x1b[1m✻ Claude Code\x1b[0m  sonnet\r\n\r\n> \x1b[2m(aguardando)\x1b[0m\r\n",
  };
  const resp = (cmd, args) => {
    switch (cmd) {
      case "plugin:event|listen": (listeners[args.event] ||= []).push(args.handler); return next++;
      case "plugin:event|unlisten": return null;
      // window.__MOCK_EMPTY: a new scene with nothing on it (the premise form, D35)
      case "load_scene": return window.__MOCK_EMPTY ? { nodes: [], edges: [] } : JSON.parse(JSON.stringify(scene));
      case "list_scenes": return ["default"];
      // What the front saves and the folder it creates (bench/e2e/premissa-cena.cjs reads them)
      case "save_scene": (window.__saves ||= []).push(JSON.parse(JSON.stringify(args))); return null;
      case "fs_make_dir": return args.path.replace(/^~/, "/home/narrador");
      case "workspaces_layout": return { groups: [], folders: [], scenes: { default: { dir: W } } };
      case "usage_snapshot": return { providers: [{ provider: "claude", windows: [{ label: "5h", used_percent: 34, resets_at: Date.now()/1000+7200 }, { label: "7d", used_percent: 61, resets_at: Date.now()/1000+86400*3 }] }], sessions: [] };
      case "work_changes": return { dir: W, repo: true, branch: "floor/cart", files: [
        { path: "src/cart.ts", status: "modified", added: 84, removed: 3 },
        { path: "src/coupon.ts", status: "added", added: 41, removed: 0 },
        { path: "src/cart.test.ts", status: "modified", added: 22, removed: 1 },
        { path: "notes/plano.md", status: "untracked", added: null, removed: null } ] };
      case "preferences_get": return { persistent_sessions: true, auto_teams: false };
      case "cost_list": case "drafts_list": return [];
      case "pty_spawn": setTimeout(() => window.__emit("pty_output", { id: args.id, data: out[args.id] || "$ " }), 400);
        // In the empty scene the new character keeps booting: its cue stays on the node (premissa-cena.cjs)
        if (!window.__MOCK_EMPTY) setTimeout(() => window.__emit("pty_status", { id: args.id, status: args.id === "Dev" ? "running" : args.id === "Reviewer" ? "attention" : "idle" }), 600);
        return args.id;
    }
    if (cmd === "activity_list") { const t = Date.now(); return [
  { ts: t - 9000, kind: "state", terminal: "Reviewer", label: "Reviewer", status: "attention" },
  { ts: t - 5000, kind: "answer", terminal: "Dev", label: "Dev", peer: "Narrador", peer_label: "Narrador", status: "done", ask: "ask-22", text: "Fixed the double coupon.\n\nAcceptance check passed: npm test" },
  { ts: t - 20000, kind: "answer", terminal: "Dev", label: "Dev", peer: "Narrador", peer_label: "Narrador", status: "failed", ask: "ask-21", text: "2 of 18 tests failed: cart.test.ts › coupon applies twice" },
  { ts: t - 60000, kind: "delivered", terminal: "Dev", label: "Dev", ask: "ask-21" },
  { ts: t - 61000, kind: "ask", terminal: "Narrador", label: "Narrador", peer: "Dev", peer_label: "Dev", ask: "ask-21", text: "Implemente o carrinho com cupom de desconto" },
  { ts: t - 90000, kind: "spawn", terminal: "Dev", label: "Dev" } ].reverse(); }
    if (/^(list_|load_|get_|routines_|links_|activity_)/.test(cmd)) return [];
    return null;
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
    transformCallback(cb, once) { const id = next++; cbs.set(id, (d) => { if (once) cbs.delete(id); return cb(d); }); return id; },
    unregisterCallback(id) { cbs.delete(id); },
    async invoke(cmd, args) { (window.__calls ||= []).push(cmd); return resp(cmd, args || {}); },
    convertFileSrc: (p) => p,
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  // Um personagem termina uma tarefa pouco depois de abrir (relato, D30)
  setTimeout(() => window.__emit("agent_activity", { ts: Date.now(), kind: "finished", terminal: "Narrador", label: "Narrador", detail: "took 3 min",
    text: "Reescrevi o Sobre e o título do seu perfil com foco em ADEs e agentes, e salvei. O antigo ficou numa nota, caso queira voltar." }), 1500);
  window.__emit = (event, payload) => (listeners[event] || []).forEach((h) => cbs.get(h)?.({ event, id: 0, payload }));
})();
