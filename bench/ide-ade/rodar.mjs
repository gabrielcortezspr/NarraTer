// Avaliação prática do TCC (D50, docs/pesquisa/ide-para-ade.md §5), variante autônoma no Windows.
//
// Uso: node bench/ide-ade/rodar.mjs BRACO REP      BRACO = b1 | b2 | b3 | b4
//   b1  terminal puro: Claude Code headless (-p)
//   b2  T3 Code: `t3 thread start --wait` (Claude pelo Agent SDK)
//   b3  Orca: `orca worktree create --agent claude --prompt` (Claude na TUI, num worktree do Orca)
//   b4  NarraTer: um terminal com Claude (D22), pedido como prompt inicial
//
// O mesmo pedido, o mesmo modelo e o mesmo modo de permissão em todos: sem aprovação (--dangerously-skip-permissions,
// ou bypassPermissions pelo SDK no T3, que é o padrão dele). Ninguém responde durante a rodada. Fim: a linha TAREFA CONCLUIDA no transcript do Claude, ou 40 min. Depois roda o placar
// (testes escondidos de bench/orquestracao/oculto) e conta os tokens no transcript, deduplicados por message.id.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.join(AQUI, "..", "orquestracao");
const RUNS = process.env.AVAL_RUNS ?? path.join(os.tmpdir(), "narrater-aval");
const MODELO = "claude-opus-5-5";
const LIMITE_S = Number(process.env.AVAL_LIMITE_S ?? 2400);
const FIM = "TAREFA CONCLUIDA";
const LOCAL = process.env.LOCALAPPDATA;
const CLAUDE = path.join(LOCAL, "Microsoft/WinGet/Packages/Anthropic.ClaudeCode_Microsoft.Winget.Source_8wekyb3d8bbwe/claude.exe");
const ORCA = path.join(LOCAL, "Programs/orca/resources/bin/orca.exe");
const T3 = process.env.AVAL_T3; // node_modules/.bin/t3.cmd de um `npm install t3@0.1.17`
const NARRATER = path.join(LOCAL, "NarraTer/narrater.exe");

// O texto de bench/orquestracao/rodar.py (TAREFA_ARMAZEM, abertura "solo"), sem citar nenhuma ferramenta;
// `py` no lugar de `python3`, que no Windows abre a loja.
const pedido = () =>
  "Você trabalha sozinho, sem equipe. " +
  "Projeto: o repositório Python na pasta atual. Tarefa: (1) implementar os quatro pedidos de docs/PEDIDOS.md; " +
  "(2) investigar e corrigir as quatro reclamações de docs/RECLAMACOES.md, seguindo REGRAS.md. " +
  "Critério de pronto: todos os testes passam (py -m unittest discover -s tests -t .) e cada " +
  "funcionalidade nova e cada correção tem testes. " +
  "Ninguém vai responder perguntas durante o trabalho: decida com base nos documentos. Quando terminar e tiver " +
  `confirmado os testes, escreva uma última mensagem com um resumo curto e a linha ${FIM}.`;

const env0 = () => {
  const e = { ...process.env };
  for (const k of Object.keys(e)) if (/^(CLAUDECODE|CLAUDE_CODE_|NARRATER_|ORCA_)/.test(k)) delete e[k];
  return e;
};
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", shell: /\.cmd$/i.test(cmd), ...opts });
const agora = () => Date.now() / 1000;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function prepara(braco, rep) {
  const run = path.join(RUNS, `${braco}-r${rep}`);
  fs.rmSync(run, { recursive: true, force: true });
  const work = path.join(run, "armazem");
  fs.cpSync(path.join(BENCH, "fixture/armazem"), work, { recursive: true, filter: (s) => !s.includes("__pycache__") });
  // O Orca está em "Use Claude's own settings": o modo sem aprovação vai na configuração do projeto, que está no
  // commit e por isso também chega ao worktree que o Orca cria
  fs.mkdirSync(path.join(work, ".claude"));
  fs.writeFileSync(path.join(work, ".claude/settings.json"), JSON.stringify({ permissions: { defaultMode: "bypassPermissions" } }, null, 1));
  const g = (...a) => sh("git", ["-C", work, "-c", "user.name=bench", "-c", "user.email=bench@local", ...a]);
  g("init", "-q", "-b", "main");
  g("add", "-A");
  g("commit", "-qm", "fixture");
  fs.writeFileSync(path.join(run, "pedido.txt"), pedido());
  return { run, work };
}

// Transcripts do Claude cuja cwd está dentro de `pasta`, escritos depois de `desde`
function transcripts(pasta, desde) {
  const raiz = path.join(os.homedir(), ".claude/projects");
  const alvo = pasta.replace(/\\/g, "/").toLowerCase();
  const achados = [];
  const visita = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) visita(p);
      else if (e.name.endsWith(".jsonl") && fs.statSync(p).mtimeMs / 1000 >= desde) {
        const cabeca = fs.readFileSync(p, "utf8").slice(0, 20000);
        const m = cabeca.match(/"cwd":"((?:[^"\\]|\\.)*)"/);
        if (m && JSON.parse(`"${m[1]}"`).replace(/\\/g, "/").toLowerCase().startsWith(alvo)) achados.push(p);
      }
    }
  };
  visita(raiz);
  return achados;
}

function leTranscripts(arqs) {
  const porId = new Map();
  let fimEm = null, ultimoTexto = "", ultimaEm = 0;
  for (const a of arqs) {
    for (const linha of fs.readFileSync(a, "utf8").split("\n")) {
      if (!linha.trim()) continue;
      let j;
      try { j = JSON.parse(linha); } catch { continue; }
      const msg = j.message;
      if (j.type !== "assistant" || !msg) continue;
      if (msg.id && msg.usage) porId.set(msg.id, msg.usage);
      const textos = Array.isArray(msg.content) ? msg.content.filter((b) => b.type === "text").map((b) => b.text) : [];
      if (!j.isSidechain && textos.some((t) => t.includes(FIM))) fimEm = Date.parse(j.timestamp) / 1000;
      if (!j.isSidechain && textos.length) [ultimoTexto, ultimaEm] = [textos.at(-1), Date.parse(j.timestamp) / 1000];
    }
  }
  const t = { entrada: 0, cache_criado: 0, cache_lido: 0, saida: 0, mensagens: porId.size };
  for (const u of porId.values()) {
    t.entrada += u.input_tokens ?? 0;
    t.cache_criado += u.cache_creation_input_tokens ?? 0;
    t.cache_lido += u.cache_read_input_tokens ?? 0;
    t.saida += u.output_tokens ?? 0;
  }
  t.processados = t.entrada + t.cache_criado + t.cache_lido;
  return { tokens: t, fimEm, ultimoTexto, ultimaEm };
}

async function esperaFim(pasta, inicio, extra = () => false) {
  while (agora() - inicio < LIMITE_S) {
    await espera(10000);
    const { fimEm, ultimoTexto, ultimaEm } = leTranscripts(transcripts(pasta, inicio - 5));
    if (fimEm) return { motivo: "concluiu", fimEm };
    // Erro da API sem retomada: o agente fica ocioso e ninguém responde; a rodada acaba como falha
    if (/^API Error/.test(ultimoTexto) && agora() - ultimaEm > 120) return { motivo: "erro de API", fimEm: ultimaEm };
    if (extra()) return { motivo: "processo saiu", fimEm: agora() };
  }
  return { motivo: "tempo esgotado", fimEm: agora() };
}

const BRACOS = {
  async b1({ run, work, inicio }) {
    const p = spawn(CLAUDE, ["-p", fs.readFileSync(path.join(run, "pedido.txt"), "utf8"), "--model", MODELO,
      "--dangerously-skip-permissions", "--output-format", "json"], { cwd: work, env: env0(), stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    let saiu = false;
    p.on("exit", () => (saiu = true));
    const r = await esperaFim(work, inicio, () => saiu);
    if (!saiu) p.kill();
    await espera(2000);
    fs.writeFileSync(path.join(run, "saida.json"), out);
    return { ...r, pasta: work };
  },

  async b2({ run, work, inicio }) {
    const base = path.join(run, "t3home");
    const porta = String(3790 + Math.floor(Math.random() * 100));
    const serve = spawn(T3, ["serve", "--base-dir", base, "--port", porta, "--no-browser", work],
      { cwd: work, env: env0(), shell: true, stdio: ["ignore", fs.openSync(path.join(run, "t3serve.log"), "w"), "pipe"] });
    await espera(8000);
    const add = sh(T3, ["project", "add", work, "--base-dir", base], { cwd: work, env: env0() });
    fs.writeFileSync(path.join(run, "t3project.log"), add.stdout + add.stderr);
    const th = spawn(T3, ["thread", "start", "--base-dir", base, "--provider", "claudeAgent", "--model", MODELO,
      "--wait", "--json", work, "-"], { cwd: work, env: env0(), shell: true, stdio: ["pipe", "pipe", "pipe"] });
    th.stdin.end(fs.readFileSync(path.join(run, "pedido.txt"), "utf8"));
    let out = "";
    th.stdout.on("data", (d) => (out += d));
    th.stderr.on("data", (d) => (out += d));
    let saiu = false;
    th.on("exit", () => (saiu = true));
    const r = await esperaFim(work, inicio, () => saiu);
    fs.writeFileSync(path.join(run, "t3thread.json"), out);
    if (!saiu) sh("taskkill", ["/PID", String(th.pid), "/T", "/F"]);
    sh("taskkill", ["/PID", String(serve.pid), "/T", "/F"]);
    return { ...r, pasta: work };
  },

  async b3({ run, work, inicio }) {
    const nome = path.basename(run);
    const add = sh(ORCA, ["repo", "add", "--path", work, "--json"], { env: env0() });
    fs.writeFileSync(path.join(run, "orca-repo.log"), add.stdout + add.stderr);
    // O worktree é do Orca; o Claude sobe num terminal do Orca com a mesma linha dos outros braços. O
    // `--agent claude` usaria a permissão do Claude configurada no Orca ("own settings", que pede aprovação),
    // e essa escolha só se muda pela interface dele.
    const c = sh(ORCA, ["worktree", "create", "--name", nome, "--repo", `path:${work}`, "--no-parent", "--json"], { env: env0() });
    fs.writeFileSync(path.join(run, "orca-create.json"), c.stdout + c.stderr);
    const m = (c.stdout + c.stderr).match(/"path"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const pasta = m ? JSON.parse(`"${m[1]}"`) : null;
    if (!pasta) return { motivo: "orca não criou o worktree", fimEm: agora(), pasta: work };
    const cmd = `& '${CLAUDE}' --dangerously-skip-permissions --model ${MODELO} (Get-Content -Raw -Encoding UTF8 '${path.join(run, "pedido.txt")}')`;
    const t = sh(ORCA, ["terminal", "create", "--worktree", `path:${pasta}`, "--shell", "powershell.exe", "--title", "Claude",
      "--command", cmd, "--json"], { env: env0() });
    fs.writeFileSync(path.join(run, "orca-terminal.json"), t.stdout + t.stderr);
    // Na TUI, o Claude pergunta se confia na pasta nova (o `--agent` do Orca e o NarraTer já marcam a pasta) e o modo
    // sem aprovação abre um aviso uma vez por máquina; o operador aceita os dois (a segunda opção de cada menu)
    const term = (t.stdout.match(/term_[0-9a-f-]+/) ?? [])[0];
    for (let i = 0; term && i < 30; i++) {
      await espera(3000);
      const tela = sh(ORCA, ["terminal", "read", "--terminal", term], { env: env0() }).stdout;
      if (/Yes, I trust this folder|Yes, I accept/.test(tela)) {
        sh(ORCA, ["terminal", "send", "--terminal", term, "--text", "\x1b[B"], { env: env0() });
        await espera(500);
        sh(ORCA, ["terminal", "send", "--terminal", term, "--text", "\r"], { env: env0() });
        fs.appendFileSync(path.join(run, "aceitou-aviso"), `${new Date().toISOString()} ${/trust/.test(tela) ? "pasta" : "bypass"}
`);
        continue;
      }
      if (/esc to interrupt|Esc to interrupt/i.test(tela)) break;
    }
    const r = await esperaFim(pasta, inicio);
    const ps = sh(ORCA, ["worktree", "ps", "--json"], { env: env0() });
    fs.writeFileSync(path.join(run, "orca-ps.json"), ps.stdout);
    return { ...r, pasta, depois: () => sh(ORCA, ["worktree", "rm", "--worktree", `path:${pasta}`, "--force", "--delete-branch"], { env: env0() }) };
  },

  async b4({ run, work, inicio }) {
    const cfg = path.join(process.env.APPDATA, "narrater");
    const cenas = path.join(cfg, "scenes");
    const guarda = path.join(RUNS, "narrater-scenes-backup");
    if (!fs.existsSync(guarda)) fs.cpSync(cenas, guarda, { recursive: true });
    fs.rmSync(cenas, { recursive: true, force: true });
    fs.mkdirSync(cenas);
    fs.writeFileSync(path.join(cenas, "default.json"), JSON.stringify({
      nodes: [{ id: "terminal-dev", node_type: "terminal", x: 0, y: 0, width: 760, height: 520, agent_type: "claude",
        label: "Dev", cwd: work, skip_permissions: true, model: MODELO }],
      edges: [],
    }, null, 1));
    sh("taskkill", ["/IM", "narrater.exe", "/F"]);
    await espera(1500);
    // O wrapper `claude.cmd` entrega o pedido como prompt inicial (como o `--prompt` do Orca)
    const e = env0();
    e.PATH = `${path.join(AQUI, "claude-wrap")};${e.PATH}`;
    e.AVAL_CLAUDE = CLAUDE;
    e.AVAL_PEDIDO = path.join(run, "pedido.txt");
    const app = spawn(NARRATER, [], { env: e, detached: true, stdio: "ignore" });
    app.unref();
    const r = await esperaFim(work, inicio);
    sh("taskkill", ["/IM", "narrater.exe", "/F"]);
    await espera(1500);
    fs.rmSync(cenas, { recursive: true, force: true });
    fs.cpSync(guarda, cenas, { recursive: true });
    return { ...r, pasta: work };
  },
};

async function main() {
  const [braco, rep = "1"] = process.argv.slice(2);
  if (!BRACOS[braco]) throw new Error(`braço desconhecido: ${braco}`);
  const { run, work } = prepara(braco, rep);
  const inicio = agora();
  console.log(`[${braco}-r${rep}] começou em ${new Date().toISOString()} → ${run}`);
  const r = await BRACOS[braco]({ run, work, inicio });
  const { tokens } = leTranscripts(transcripts(r.pasta, inicio - 5));
  const placar = sh("py", [path.join(BENCH, "oculto/placar.py"), r.pasta, "test_armazem"]);
  fs.writeFileSync(path.join(run, "placar.json"), placar.stdout);
  fs.writeFileSync(path.join(run, "diff.patch"), sh("git", ["-C", r.pasta, "diff", "HEAD"]).stdout);
  let p = {};
  try { p = JSON.parse(placar.stdout); } catch {}
  const resumo = {
    braco, rep: Number(rep), motivo: r.motivo, inicio, fim: r.fimEm, duracao_s: Math.round(r.fimEm - inicio),
    pasta: r.pasta, oculto_ok: p.oculto_ok, oculto_total: p.oculto_total, proprios_ok: p.proprios_ok,
    proprios_total: p.proprios_total, tokens, transcripts: transcripts(r.pasta, inicio - 5).length, modelo: MODELO,
  };
  fs.writeFileSync(path.join(run, "rodada.json"), JSON.stringify(resumo, null, 1));
  r.depois?.(); // o Orca fecha o terminal e apaga o worktree depois do placar e do diff
  console.log(JSON.stringify(resumo));
}

main().catch((e) => { console.error(e); process.exit(1); });
