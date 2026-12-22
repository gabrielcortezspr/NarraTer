// Builds the `narrater-cli` binary and stages it where Tauri's externalBin
// expects it (src-tauri/binaries/narrater-cli-<target triple>[.exe]), so the
// Windows installer ships it next to the app, which copies it to ~/.local/bin.
//   node scripts/stage-cli.cjs debug|release
//
// Building the CLI runs the package's build script, which already checks
// that the staged file exists: a placeholder goes there first.
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const release = process.argv[2] === "release";
const root = path.join(__dirname, "..", "src-tauri");
const triple = execSync("rustc -vV").toString().match(/^host: (.+)$/m)[1].trim();
const ext = process.platform === "win32" ? ".exe" : "";
const staged = path.join(root, "binaries", `narrater-cli-${triple}${ext}`);
fs.mkdirSync(path.dirname(staged), { recursive: true });
if (!fs.existsSync(staged)) fs.writeFileSync(staged, "");

execSync(`cargo build ${release ? "--release " : ""}--manifest-path src-tauri/Cargo.toml --bin narrater-cli`, {
  cwd: path.join(root, ".."),
  stdio: "inherit",
});
const built = path.join(root, "target", release ? "release" : "debug", `narrater-cli${ext}`);
fs.copyFileSync(built, staged);
console.log(`staged ${built} for ${triple}`);
