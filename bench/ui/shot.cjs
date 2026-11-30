// Capturas do front real com o backend falso (mock.js), de Dia e de Noite.
//
//   npm run ui:shot                 # → /tmp/narrater-ui/{dia,noite,historia}.png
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
const out = path.resolve(process.argv[2] || "/tmp/narrater-ui");
fs.mkdirSync(out, { recursive: true });

const freePort = () =>
  new Promise((res) => {
    const s = net.createServer();
    s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); });
  });

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) {
    try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  const browser = await chromium.launch();
  const errors = [];
  const shoot = async (name, theme, story) => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    await page.addInitScript((t) => { try { localStorage.setItem("narrater.theme", t); } catch {} }, theme);
    await page.addInitScript({ path: path.join(__dirname, "mock.js") });
    await page.goto(url);
    await page.waitForTimeout(3000);
    if (story) { await page.keyboard.press("Control+j"); await page.waitForTimeout(1000); }
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    await page.close();
  };
  try {
    await shoot("dia", "day");
    await shoot("noite", "night");
    await shoot("historia", "day", true);
  } finally {
    await browser.close();
    try { process.kill(-vite.pid); } catch { vite.kill(); }
  }
  console.log(`Capturas em ${out}: dia.png, noite.png, historia.png`);
  if (errors.length) { console.log("Erros na página:\n" + errors.join("\n")); process.exitCode = 1; }
})();
