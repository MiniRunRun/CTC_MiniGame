// The small pictures of plants (Thumbs.tsx), kept in this browser between visits: making them is most of the wait before
// the editor and the garden can be shown. Kept per version of the site (its script has a new name after every change; in
// development per day), so a plant that is drawn differently gets a new picture.
import type { PlantSpec } from "../plant/spec";
import type { Outline } from "./PlantStage";

const DB = "phytopia-thumbs", STORE = "pictures", MOST = 300;
const VERSION = import.meta.env.DEV ? `dev ${new Date().toDateString()}` : import.meta.url;
const kept = new Map<string, string>();
const open = () => new Promise<IDBDatabase>((yes, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => yes(r.result);
  r.onerror = () => no(r.error);
});
let there = false;
/** Are the kept pictures read yet? */
export const thumbsRead = () => there;
export const readThumbs: Promise<void> = (async () => {
  try {
    const store = (await open()).transaction(STORE, "readwrite").objectStore(STORE);
    await new Promise<void>((yes, no) => {
      const all = store.openCursor();
      let n = 0;
      all.onerror = () => no(all.error);
      all.onsuccess = () => {
        const c = all.result;
        if (!c) return yes();
        const { v, url } = c.value as { v: string; url: string };
        if (v === VERSION && n++ < MOST) kept.set(String(c.key), url);
        else c.delete();
        c.continue();
      };
    });
  } catch { /* private window: they are made again */ }
  // the presets' own, made beforehand (scripts/bake.mjs): a first visit has nothing to make. Not in development, where the
  // way plants are drawn changes all the time
  if (!import.meta.env.DEV && !new URLSearchParams(location.search).has("bake")) try { for (const [k, v] of Object.entries((await import("./baked.json")).default as Record<string, string>)) if (!kept.has(k)) kept.set(k, v); } catch { /* offline */ }
  there = true;
})();

const names = new WeakMap<PlantSpec, string>();
/** A name for a plant with exactly these settings. */
export function nameOf(spec: PlantSpec): string {
  let n = names.get(spec);
  if (!n) {
    const s = JSON.stringify(spec);
    let a = 5381, b = 52711;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (Math.imul(a, 33) ^ c) | 0; b = (Math.imul(b, 31) + c) | 0; }
    names.set(spec, n = `${s.length}:${a}:${b}`);
  }
  return n;
}
export const keptThumb = (spec: PlantSpec) => kept.get(nameOf(spec));
export const keepThumb = (spec: PlantSpec, url: string) => keep(nameOf(spec), url);
function keep(name: string, url: string) {
  kept.set(name, url);
  void open().then((db) => { db.transaction(STORE, "readwrite").objectStore(STORE).put({ v: VERSION, url }, name); }).catch(() => {});
}

// A plant's outline through a whole turn (PlantStage.tsx), kept beside its picture: `x y w h` and the filled fields, packed.
const at = (spec: PlantSpec, large: boolean) => `${large ? "large" : "small"} ${nameOf(spec)}`;
export function outlineOf(spec: PlantSpec, large: boolean): Outline | null {
  const s = kept.get(at(spec, large));
  if (!s) return null;
  const [x, y, w, h, bits] = s.split(" "), raw = atob(bits), full = new Uint8Array(raw.length * 8);
  for (let i = 0; i < full.length; i++) full[i] = (raw.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return { x: +x, y: +y, w: +w, h: +h, full };
}
export function keepOutline(spec: PlantSpec, large: boolean, o: Outline) {
  const raw = new Uint8Array(Math.ceil(o.full.length / 8));
  o.full.forEach((v, i) => { if (v) raw[i >> 3] |= 1 << (i & 7); });
  keep(at(spec, large), [o.x, o.y, o.w, o.h, btoa(String.fromCharCode(...raw))].join(" "));
}
