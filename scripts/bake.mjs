// Makes src/play/baked.json: the small picture and the outline of every preset, so a first visit doesn't have to make them
// (thumbStore.ts). Run `npm run build && npm run bake && npm run build` after changing a preset or how plants are drawn:
// a changed preset without it is only made in the visitor's browser, but a changed way of drawing would show old pictures.
// Opens its own Chrome with an empty profile; needs Google Chrome on this computer.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";

const server = await preview({ preview: { port: 4199, host: "127.0.0.1" } }), port = 9300 + Math.floor(Math.random() * 90);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--use-angle=metal", "--enable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bake-"))}`, "--window-size=1440,900", "--no-first-run", "about:blank"], { stdio: "ignore" });
let tab;
for (let i = 0; i < 80 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* not up yet */ } await wait(200); }
const ws = new WebSocket(tab.webSocketDebuggerUrl), asked = new Map();
await new Promise((r) => { ws.onopen = r; });
let id = 0;
ws.onmessage = (m) => { const d = JSON.parse(m.data); asked.get(d.id)?.(d.result); asked.delete(d.id); };
const send = (method, params = {}) => new Promise((r) => { asked.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (code) => (await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true })).result?.value;
const until = async (code, s = 60) => { for (let i = 0; i < s * 5; i++) { if (await run(`return !!(${code})`)) return; await wait(200); } console.warn("waited too long for", code); };
const click = (what) => run(`[...document.querySelectorAll("button, a")].find((b) => (b.textContent.trim().replace(/\\s+/g, " ") === ${JSON.stringify(what)} || b.getAttribute("aria-label") === ${JSON.stringify(what)}))?.click()`);
const count = () => run(`const db = await new Promise((r) => { const q = indexedDB.open("phytopia-thumbs", 1); q.onsuccess = () => r(q.result); }); const s = db.transaction("pictures").objectStore("pictures"); const n = await new Promise((r) => { const q = s.count(); q.onsuccess = () => r(q.result); }); db.close(); return n;`);

async function open() { // the cover, then the row
  await send("Page.navigate", { url: "http://127.0.0.1:4199/?bake" });
  await until(`document.querySelector(".pl-title-screen canvas")`);
  await wait(3000);
  await run(`document.querySelector(".pl-title-screen").click()`);
  await until(`document.querySelector(".pl-one-plant.ready")`);
}
await open();
const first = await run(`return document.querySelector(".pl-one-name").textContent`);
for (let i = 0; i < 60; i++) { // every plant of the row, large
  await click("Next flower");
  await wait(300);
  await until(`document.querySelector(".pl-one-plant.ready")`);
  if ((await run(`return document.querySelector(".pl-one-name").textContent`)) === first) break;
}
const settle = async () => { for (let n = -1, same = 0; same < 4;) { const now = await count(); same = now === n ? same + 1 : 0; n = now; await wait(2000); } };
for (const way of ["Menu", "Gallery", "Plants"]) { await click(way); await wait(2500); } // the sheet: the small outlines
await until(`document.querySelector(".pl-index-page.shown")`, 120);
await open(); // the sheet has no way back to the row
await until(`document.querySelector(".pl-one-plant.ready")`);
await click("✎ Edit"); // the editor: the small pictures
await wait(6000); await settle();
const out = await run(`
  const db = await new Promise((r) => { const q = indexedDB.open("phytopia-thumbs", 1); q.onsuccess = () => r(q.result); }), s = db.transaction("pictures").objectStore("pictures");
  const all = (q) => new Promise((r) => { q.onsuccess = () => r(q.result); }), [keys, values] = await Promise.all([all(s.getAllKeys()), all(s.getAll())]), out = {};
  for (let i = 0; i < keys.length; i++) {
    let v = values[i].url;
    if (v.startsWith("data:")) { const im = new Image(); im.src = v; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").drawImage(im, 0, 0); v = c.toDataURL("image/webp", 0.95); }
    out[keys[i]] = v;
  }
  return out;`);
const keys = Object.keys(out ?? {}), kinds = { pictures: keys.filter((k) => !/^(large|small) /.test(k)).length, large: keys.filter((k) => k.startsWith("large ")).length, small: keys.filter((k) => k.startsWith("small ")).length };
if (keys.length) writeFileSync("src/play/baked.json", JSON.stringify(out, Object.keys(out).sort(), 0) + "\n");
console.log(kinds);
chrome.kill();
await server.close();
process.exit(keys.length ? 0 : 1);
