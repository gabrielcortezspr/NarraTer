// Backend Tauri falso: renderiza o frontend REAL no navegador, sem o app, para
// conferir o visual (docs/design.md). Injetado antes da página pelo shot.cjs.
// Cena fixa: Narrador (Claude, Lead), Dev (Codex, trabalhando), Reviewer
// (Claude, esperando por você), uma nota e um portal. Para outra cena, edite
// `scene` e `out` abaixo. Comandos desconhecidos devolvem [] (listas) ou null.
(() => {
  const cbs = new Map(); let next = 1;
  const listeners = {}; // event -> [handlerId]
  const W = "/home/gabriel/projetos/loja";
  const scene = {
    nodes: [
      { id: "Narrador", node_type: "terminal", x: 0, y: 0, width: 560, height: 360, agent_type: "claude", label: "Narrador", cwd: W, maestro: true, role_name: "lead",
        premise: "Add a shopping cart with discount coupons to the store, with tests, and keep the README current." },
      { id: "Dev", node_type: "terminal", x: 660, y: -40, width: 560, height: 360, agent_type: "codex", label: "Dev", cwd: W, role_name: "Developer" },
      { id: "Reviewer", node_type: "terminal", x: 660, y: 400, width: 560, height: 300, agent_type: "claude", label: "Reviewer", cwd: W, role_name: "Reviewer" },
      { id: "n1", node_type: "note", x: 0, y: 430, width: 300, height: 200, label: "Equipe", content: "## Equipe\nMotivo: revisor com contexto limpo.\n- Dev implementa\n- Reviewer revisa" },
      // A second post-it behind the Narrador, and a note left on the desk (D43)
      { id: "n2", node_type: "note", x: 0, y: 430, width: 300, height: 200, label: "Cupons", content: "## Cupons\nUm por pedido." },
      { id: "f1", node_type: "filetree", x: 0, y: 470, width: 460, height: 300, path: W, label: "loja", expanded_paths: [W + "/src"] },
      { id: "c1", node_type: "camera", x: 1320, y: 440, width: 420, height: 300, label: "Camera" },
      { id: "p1", node_type: "portal", x: 1320, y: -40, width: 520, height: 420, url: "http://localhost:5173", label: "App" },
      // Me (D48): the user's information, connected to the Lead
      { id: "me1", node_type: "me", x: -400, y: 60, width: 300, height: 230, label: "Me" },
    ],
    // Two acts besides the ground (floors): the sidebar lists them under the scene
    floors: [{ id: "cart", name: "Cart", branch: "cart" }, { id: "review", name: "Review", branch: "review" }],
    edges: [
      { id: "e1", source: "Narrador", target: "Dev", edge_type: "agent-pipe" },
      { id: "e2", source: "Dev", target: "Reviewer", edge_type: "agent-pipe" },
      { id: "e3", source: "Narrador", target: "n1", edge_type: "agent-note" },
      { id: "e4", source: "Dev", target: "p1", edge_type: "agent-pipe" },
      { id: "e5", source: "Narrador", target: "n2", edge_type: "agent-note" },
      { id: "e6", source: "Dev", target: "f1", edge_type: "agent-pipe" },
      { id: "e7", source: "Reviewer", target: "c1", edge_type: "agent-pipe" },
      { id: "e8", source: "Narrador", target: "me1" },
    ],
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
      // The folder on the desk (D43): the store's root and src/
      case "fs_list_dir": { const d = (n, dir) => ({ name: n, path: `${args.path.replace(/\/$/, "")}/${n}`, is_dir: dir });
        return args.path === W ? [d("notes", true), d("src", true), d("README.md", false), d("package.json", false)]
          : args.path === W + "/src" ? [d("cart.test.ts", false), d("cart.ts", false), d("coupon.ts", false), d("index.ts", false)] : []; }
      // The camera (D43): the frame a character asked for, and the bridge's answer
      case "camera_save_frame": (window.__frames ||= []).push(args.pngBase64.length); return `/tmp/narrater/camera/${args.label}.png`;
      // Desktop programs (D46): a fake page per command, and what was closed
      case "app_open": { const n = (window.__apps ||= []).push(args.command); return { url: `http://127.0.0.1:${41000 + n}/vnc.html`, program: args.command.split(" ")[0], via: "vnc" }; }
      case "app_close": (window.__appsClosed ||= []).push(args.url); return true;
      case "canvas_respond": (window.__responses ||= []).push(args); return null;
      case "work_changes": return { dir: W, repo: true, branch: "cart", files: [
        { path: "src/cart.ts", status: "modified", added: 84, removed: 3 },
        { path: "src/coupon.ts", status: "added", added: 41, removed: 0 },
        { path: "src/cart.test.ts", status: "modified", added: 22, removed: 1 },
        { path: "notes/plano.md", status: "untracked", added: null, removed: null } ] };
      // Earlier drafts (D41): three turns of Dev and one copy kept by the app
      case "drafts_list": { const t = Date.now(); return { dir: W, unavailable: null, drafts: [
        { id: "d4", ts: t - 2 * 60000, terminal: "", label: "the user", reason: "before restoring Dev" },
        { id: "d3", ts: t - 6 * 60000, terminal: "Dev", label: "Dev", reason: "[narrater from Lead]: apply the coupon before the tax and cover it with a test" },
        { id: "d2", ts: t - 18 * 60000, terminal: "Dev", label: "Dev", reason: "Add a cart total that sums the items" },
        { id: "d1", ts: t - 41 * 60000, terminal: "Dev", label: "Dev", reason: "Read the repository and say how the cart works" } ] }; }
      case "drafts_changes": return args.id === "d3" ? [
        { path: "src/coupon.ts", status: "added", added: 41, removed: null },
        { path: "src/cart.ts", status: "modified", added: 12, removed: 3 } ] : [];
      // What each turn cost (D40): Dev's last turns and the Narrador's report
      case "cost_list": { const t = Date.now(); const c = (terminal, ago, i, cw, cr, o, prompt) => ({ ts: t - ago, terminal, label: terminal, scene: "default", agent: "claude", model: "claude-sonnet-5-5", prompt, took_ms: 42000, tokens: { input: i, cache_write: cw, cache_read: cr, output: o }, calls: 6, for_agent: false, key: terminal + ago });
        return [c("Dev", 18 * 60000, 320, 21000, 240000, 3800, "Add a cart total"), c("Dev", 6 * 60000, 210, 9000, 410000, 5200, "apply the coupon"), c("Narrador", 0, 140, 12000, 88000, 1900, "Melhore o perfil")]; }
      // The peek (I8): the bottom of a character's screen
      case "pty_screen_tail": return args.id === "Reviewer"
        ? "● Bash(npm test -- cart)\n\n Do you want to proceed?\n ❯ 1. Yes\n   2. Yes, and don't ask again for npm test\n   3. No, and tell Claude what to do differently"
        : "● Editing src/cart.ts\n  ⎿  Updated src/cart.ts with 12 additions and 3 removals\n\n✻ Applying the coupon… (38s · esc to interrupt)";
      // Me (D48): unlocked, with a few things kept; values of secrets never come
      case "me_status": return { exists: true, unlocked: !window.__MOCK_ME_LOCKED, items: 6 };
      case "me_items": { const i = (id, name, kind, level, extra) => ({ id, name, kind, level, private: level !== "public", value: "", has_value: true, username: "", domain: "", about: "", file_name: "", mime: "", size: 0, scenes: null, updated: 0, ...extra });
        return [
          i("a", "Name", "fact", "public", { value: "Gabriel Cortez" }),
          i("b", "Address", "fact", "private", { value: "Rua das Flores 12, São Paulo", scenes: ["default"] }),
          i("c", "CV", "file", "private", { file_name: "cv-2026.pdf", mime: "application/pdf", size: 184320, about: "My CV in English" }),
          i("d", "Photo", "file", "public", { file_name: "me.jpg", mime: "image/jpeg", size: 412000 }),
          i("e", "LinkedIn", "account", "secret", { username: "gabriel@example.com", domain: "linkedin.com", scenes: ["default"] }),
          i("f", "GitHub token", "secret", "secret", { about: "for gh and the API" }),
        ]; }
      case "me_sync": (window.__meWired = args.wired); return null;
      case "me_decide": (window.__meDecided ||= []).push(args); return null;
      case "preferences_get": return { persistent_sessions: true, auto_teams: false };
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
  // An agent asks to type a password (D48): only when a capture asks for it
  if (window.__MOCK_ME_ASK) setTimeout(() => window.__emit("me_ask", { id: "ask-me-1", scene: "default", terminal: "Narrador", agent: "Narrador", item: "LinkedIn", kind: "account",
    action: "fill", detail: "type the password into 'LinkedIn' on linkedin.com", scene_option: true }), 1200);
  window.__emit = (event, payload) => (listeners[event] || []).forEach((h) => cbs.get(h)?.({ event, id: 0, payload }));
})();
