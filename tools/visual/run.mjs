// Visual regression runner (docs/STYLE_PATTERN_REFACTOR_PLAN.md §3). From the project root:
//   node tools/visual/run.mjs baseline        draw every case into tools/visual/baseline/ (+ programs.json)
//   node tools/visual/run.mjs check           draw again and compare with the baseline: pixels and shader text
//   node tools/visual/run.mjs check style-    only cases whose name starts with "style-"
// Uses the system Google Chrome, headless, its own throwaway profile; serves the project with Vite (dev) on 127.0.0.1.
// A check writes the differing cases' pictures and red difference maps to tools/visual/out/ (not committed).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const [mode = "check", prefix = ""] = process.argv.slice(2);
const TOL = Number(process.env.VISUAL_TOL ?? 0); // per-channel difference allowed (0 = exact)
const dir = "tools/visual", baseDir = join(dir, "baseline"), outDir = join(dir, "out");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 4190, DEBUG = 9400 + Math.floor(Math.random() * 90);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await createServer({ server: { port: PORT, host: "127.0.0.1", strictPort: true }, logLevel: "error" });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), "visual-"));
const chrome = spawn(CHROME, ["--headless=new", "--use-angle=metal", "--force-device-scale-factor=1", `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, "--window-size=400,400", "about:blank"], { stdio: "ignore" });
let tab;
for (let i = 0; i < 100 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find((x) => x.type === "page"); } catch {} await wait(200); }
const ws = new WebSocket(tab.webSocketDebuggerUrl), pending = new Map(); let id = 0;
await new Promise((r) => (ws.onopen = r));
const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); pending.get(d.id)?.(d.result); pending.delete(d.id); };
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
await send("Runtime.enable");
await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/tools/visual/render.html` });
for (let i = 0; i < 150; i++) { if ((await run("document.title").catch(() => "")) === "ready") break; await wait(200); }

const names = (await run("visual.cases()")).filter((n) => n.startsWith(prefix));
const programsFile = join(baseDir, "programs.json");
const basePrograms = existsSync(programsFile) ? JSON.parse(readFileSync(programsFile, "utf8")) : {};
const programs = mode === "baseline" ? { ...basePrograms } : {};
if (mode === "baseline") mkdirSync(baseDir, { recursive: true });
else { rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true }); }
const failed = [];
for (const n of names) {
  const r = await run(`visual.draw(${JSON.stringify(n)})`);
  programs[n] = r.programs;
  const png = Buffer.from(r.png.split(",")[1], "base64");
  if (mode === "baseline") { writeFileSync(join(baseDir, `${n}.png`), png); continue; }
  const baseFile = join(baseDir, `${n}.png`);
  if (!existsSync(baseFile)) { failed.push(`${n}: no baseline`); continue; }
  const d = await run(`visual.diff("/tools/visual/baseline/${n}.png?${Date.now()}", ${JSON.stringify(r.png)}, ${TOL})`);
  const sameText = JSON.stringify(basePrograms[n] ?? []) === JSON.stringify(r.programs);
  if (d.changed || !sameText) {
    failed.push(`${n}: ${d.changed} px differ (max ${d.max})${sameText ? "" : ", shader text changed"}`);
    writeFileSync(join(outDir, `${n}.png`), png);
    if (d.heat) writeFileSync(join(outDir, `${n}.diff.png`), Buffer.from(d.heat.split(",")[1], "base64"));
  }
}
if (mode === "baseline") writeFileSync(programsFile, JSON.stringify(programs, null, 1) + "\n");
console.log(`${mode}: ${names.length} cases${mode === "check" ? `, ${failed.length} differ` : " written"}${errors.length ? `, ${errors.length} page errors` : ""}`);
for (const f of failed) console.log("  " + f);
for (const e of errors.slice(0, 5)) console.log("  error: " + e);
chrome.kill(); await server.close(); rmSync(profile, { recursive: true, force: true });
process.exit(failed.length || errors.length ? 1 : 0);
