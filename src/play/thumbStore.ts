// The small pictures of plants (Thumbs.tsx), kept in this browser between visits: making them is most of the wait before
// the editor and the garden can be shown. Kept per version of the site (its script has a new name after every change; in
// development per day), so a plant that is drawn differently gets a new picture.
import type { PlantSpec } from "../plant/spec";

const DB = "phytopia-thumbs", STORE = "pictures", MOST = 150;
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
export function keepThumb(spec: PlantSpec, url: string) {
  const name = nameOf(spec);
  kept.set(name, url);
  void open().then((db) => { db.transaction(STORE, "readwrite").objectStore(STORE).put({ v: VERSION, url }, name); }).catch(() => {});
}
