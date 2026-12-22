// Capturas do front real com o backend falso (mock.js), de Dia e de Noite.
//
//   npm run ui:shot                 # → <temp>/narrater-ui/{dia,noite,historia,personagem,cena-vazia,premissa,mudancas}.png
//   npm run ui:shot -- ./saida      # outro diretório
//
// Sobe o Vite numa porta livre, abre o Chromium do Playwright em 1600×960,
// injeta mock.js e o tema, e tira as fotos. Serve para conferir uma mudança de
// front sem compilar o Tauri (a skill `front` manda usar antes de entregar).
// Precisa do Playwright (global ou local) com o Chromium instalado.
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const net = require("net");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  try {
    ({ chromium } = require(path.join(require("child_process").execSync("npm root -g").toString().trim(), "playwright")));
  } catch {
    console.error("Playwright não encontrado: npm i -g playwright && npx playwright install chromium");
    process.exit(1);
  }
}

const root = path.resolve(__dirname, "../..");
const out = path.resolve(process.argv[2] || path.join(require("os").tmpdir(), "narrater-ui"));
// Windows: npx is npx.cmd (needs a shell), and there are no process groups:
// npx → cmd → vite escape a kill of the shell, so the server is found by its port
const win = process.platform === "win32";
const stopVite = (vite, port) => {
  if (!win) {
    try { process.kill(-vite.pid); } catch { vite.kill(); }
    return;
  }
  const { spawnSync } = require("child_process");
  const netstat = spawnSync("netstat", ["-ano", "-p", "TCP"]).stdout.toString();
  const pids = netstat.split("\n").filter((l) => l.includes(`:${port} `) && /LISTENING/.test(l)).map((l) => l.trim().split(/\s+/).pop());
  for (const pid of [String(vite.pid), ...pids]) spawnSync("taskkill", ["/pid", pid, "/T", "/F"]);
};
fs.mkdirSync(out, { recursive: true });

const freePort = () =>
  new Promise((res) => {
    const s = net.createServer();
    s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); });
  });

(async () => {
  const port = await freePort();
  const viteCmd = ["npx", "vite", "--port", String(port), "--strictPort"];
  const vite = win
    ? spawn(viteCmd.join(" "), { cwd: root, stdio: "ignore", shell: true })
    : spawn(viteCmd[0], viteCmd.slice(1), { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) {
    try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  // A fake camera (D43): the camera page shows a test picture instead of an error
  // Playwright's own Chromium; without it, the Chrome or Edge already installed
  const launchArgs = { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] };
  let browser;
  for (const channel of [undefined, "chrome", "msedge"]) {
    try { browser = await chromium.launch({ ...launchArgs, channel }); break; } catch (e) { if (channel === "msedge") throw e; }
  }
  const errors = [];
  // `act`: "story" opens the story so far; a function drives the page (clicks)
  const shoot = async (name, theme, act) => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    await page.addInitScript((t) => { try { localStorage.setItem("narrater.theme", t); } catch {} }, theme);
    if (act === "empty") await page.addInitScript(() => { window.__MOCK_EMPTY = true; });
    if (name.startsWith("me-pede")) await page.addInitScript(() => { window.__MOCK_ME_ASK = true; });
    await page.addInitScript({ path: path.join(__dirname, "mock.js") });
    await page.goto(url);
    await page.waitForTimeout(3000);
    if (act === "story") { await page.keyboard.press("Control+j"); await page.waitForTimeout(1000); }
    else if (typeof act === "function") { await act(page); await page.waitForTimeout(1000); }
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    await page.close();
  };
  try {
    await shoot("dia", "day");
    await shoot("noite", "night");
    await shoot("historia", "day", "story");
    // The character's page (F6): Dev's story, then what it changed
    const openDev = (p) => p.getByRole("button", { name: "Open Dev's details" }).click();
    await shoot("personagem", "day", openDev);
    // Setting the scene from a premise (D35): the empty scene, and the premise page
    await shoot("cena-vazia", "day", "empty");
    await shoot("cena-vazia-noite", "night", "empty");
    await shoot("premissa", "day", (p) => p.getByRole("button", { name: /^Goal/ }).first().click());
    await shoot("mudancas", "night", async (p) => { await openDev(p); await p.getByRole("tab", { name: "Changes" }).click(); });
    await shoot("espiar", "day", (p) => p.getByRole("button", { name: "Reviewer needs you: open details", exact: true }).hover());
    await shoot("espiar-noite", "night", (p) => p.getByRole("button", { name: "Dev is working: open details", exact: true }).hover());
    await shoot("rascunhos", "day", async (p) => {
      await openDev(p); await p.getByRole("tab", { name: "Earlier versions" }).click(); await p.waitForTimeout(400);
      await p.getByRole("button", { name: /Dev began a turn.*apply the coupon/ }).click(); await p.waitForTimeout(400);
      await p.getByRole("button", { name: "Restore the whole scene to here" }).click();
    });
    // The pile (D43): a post-it pulled out, the page turned over, the shelf pulled onto the desk
    await shoot("postit", "day", (p) => p.locator("button[title^=\"Equipe\"]").first().evaluate((e) => e.click()));
    await shoot("verso", "night", (p) => p.getByRole("button", { name: "Flip to history" }).first().evaluate((e) => e.click()));
    await shoot("prateleira", "day", async (p) => {
      const cam = p.locator("aside").getByRole("button", { name: /^Camera/ }).first();
      const b = await cam.boundingBox();
      await p.mouse.move(b.x + 20, b.y + 8); await p.mouse.down();
      await p.mouse.move(600, 700, { steps: 8 }); await p.mouse.move(640, 720, { steps: 4 });
      await p.mouse.up();
    });
    // Me (D48): the panel, an item open, and an agent asking to type a password
    await shoot("me", "day", (p) => p.locator("aside").getByRole("button", { name: /^Me\b/ }).first().click());
    await shoot("me-noite", "night", async (p) => {
      await p.locator("aside").getByRole("button", { name: /^Me\b/ }).first().click(); await p.waitForTimeout(300);
      await p.getByRole("button", { name: /^LinkedIn/ }).first().click();
    });
    await shoot("me-pede", "day");
    await shoot("me-pede-noite", "night");
  } finally {
    await browser.close();
    stopVite(vite, port);
  }
  console.log(`Capturas em ${out}: dia.png, noite.png, historia.png, personagem.png, cena-vazia.png, cena-vazia-noite.png, premissa.png, mudancas.png`);
  if (errors.length) { console.log("Erros na página:\n" + errors.join("\n")); process.exitCode = 1; }
})();
