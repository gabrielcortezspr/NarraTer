// Imagens e o tour animado do README, tirados do front real com o backend falso (mock.js).
//
//   node bench/ui/readme-media.cjs        # → docs/img/{canvas-day,canvas-night,goal,activity,details}.png e tour.gif
//
// Mesmo arranjo do ui:shot (Vite numa porta livre, Chromium do Playwright, mock.js), mais
// a gravação de vídeo do Playwright convertida em GIF pelo ffmpeg (paleta própria, 12 fps).
const { spawn, execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const net = require("net");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require(path.join(execFileSync("npm", ["root", "-g"]).toString().trim(), "playwright")));
}

const root = path.resolve(__dirname, "../..");
const out = path.join(root, "docs/img");
fs.mkdirSync(out, { recursive: true });
const W = 1600, H = 960;

const freePort = () =>
  new Promise((res) => {
    const s = net.createServer();
    s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); });
  });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const port = await freePort();
  const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) {
    try { await fetch(url); break; } catch { await wait(500); }
  }
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });

  const open = async (theme, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, ...(opts.video ? { recordVideo: { dir: opts.video, size: { width: W, height: H } } } : {}) });
    const page = await ctx.newPage();
    await page.addInitScript((t) => { try { localStorage.setItem("narrater.theme", t); } catch {} }, theme);
    if (opts.empty) await page.addInitScript(() => { window.__MOCK_EMPTY = true; });
    await page.addInitScript({ path: path.join(__dirname, "mock.js") });
    await page.goto(url);
    await page.waitForTimeout(2500);
    // The "finished" notice covers a corner: put it away for the stills
    if (!opts.keepToast) for (const b of await page.getByRole("button", { name: "Dismiss notification" }).all()) await b.click().catch(() => {});
    await page.waitForTimeout(400);
    return { ctx, page };
  };
  const still = async (name, theme, act, opts) => {
    const { ctx, page } = await open(theme, opts);
    if (act) { await act(page); await page.waitForTimeout(900); }
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    await ctx.close();
  };
  const openDev = (p) => p.getByRole("button", { name: "Open Dev's details" }).click();

  try {
    await still("canvas-day", "day");
    await still("canvas-night", "night");
    await still("goal", "day", null, { empty: true });
    await still("activity", "night", async (p) => { await p.keyboard.press("Control+j"); });
    await still("details", "day", async (p) => { await openDev(p); await p.getByRole("tab", { name: "Changes" }).click(); });

    // The tour: peek at an agent, read Activity, open an agent's details, turn the lamp on
    const vdir = fs.mkdtempSync("/tmp/narrater-tour-");
    const { ctx, page } = await open("day", { video: vdir, keepToast: true });
    const slow = async (loc) => {
      const b = await loc.boundingBox();
      if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
      await wait(250);
    };
    await wait(1200);
    const reviewer = page.getByRole("button", { name: "Reviewer needs you: open details", exact: true });
    await slow(reviewer); await wait(1600);
    await page.getByRole("button", { name: "Dismiss notification" }).first().click().catch(() => {});
    await page.keyboard.press("Control+j"); await wait(2200);
    await page.keyboard.press("Control+j"); await wait(600);
    const dev = page.getByRole("button", { name: "Open Dev's details" });
    await slow(dev); await dev.click(); await wait(1600);
    for (const tab of ["Changes", "Earlier versions"]) {
      const t = page.getByRole("tab", { name: tab });
      await slow(t); await t.click(); await wait(1500);
    }
    await page.keyboard.press("Escape"); await wait(500);
    const night = page.getByRole("radio", { name: /Night/ }).or(page.getByRole("button", { name: /^Night/ })).first();
    await slow(night); await night.click(); await wait(2200);
    const video = await page.video().path();
    await ctx.close();

    const gif = path.join(out, "tour.gif");
    const vf = "fps=10,scale=1000:-1:flags=lanczos";
    const pal = path.join(vdir, "pal.png");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "1.5", "-i", video, "-vf", `${vf},palettegen=max_colors=160:stats_mode=diff`, pal]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "1.5", "-i", video, "-i", pal, "-lavfi", `${vf}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, gif]);
    fs.rmSync(vdir, { recursive: true, force: true });
    console.log(`README: ${fs.readdirSync(out).join(", ")} em ${out}`);
  } finally {
    await browser.close();
    try { process.kill(-vite.pid); } catch { vite.kill(); }
  }
})();
