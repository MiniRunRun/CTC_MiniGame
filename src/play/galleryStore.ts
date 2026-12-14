// The player's saved pictures (Gallery.tsx). They are too big for localStorage, so they live in this browser's
// IndexedDB; the list is read once, when it is first needed.
import { create } from "zustand";

export interface Shot {
  id: string;
  /** When it was saved, ms. */
  at: number;
  /** Names of the flowers that stood in the garden. */
  flowers: string[];
  star: boolean;
  /** None: a garden kept without a picture, because another one was opened over it. */
  blob?: Blob;
  w: number;
  h: number;
  /** The garden itself (gardenSave.ts packGarden, as JSON), to go back to; not in pictures saved before 2026-12-13. */
  garden?: string;
  /** When that garden was last left, ms, if not when the picture was saved: it goes on from there (garden/away.ts). */
  left?: number;
}

const STORE = "pictures";
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("phytopia-gallery", 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
let db: Promise<IDBDatabase> | null = null;
/** One transaction; resolves once it is safely written. */
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await (db ??= open())).transaction(STORE, mode);
  const req = work(t.objectStore(STORE));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(req ? req.result : undefined);
    t.onerror = t.onabort = () => no(t.error);
  });
}

interface GalleryState {
  /** Newest first; null = not read yet. */
  shots: Shot[] | null;
  load: () => Promise<void>;
  add: (s: Omit<Shot, "id" | "at" | "star">) => Promise<string>;
  /** The garden of a picture as it is now, and with `blob` (and `at`) a new picture of it. */
  update: (id: string, patch: Partial<Omit<Shot, "id" | "star">>) => Promise<void>;
  star: (id: string) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
}
export const useGallery = create<GalleryState>((set, get) => ({
  shots: null,
  load: async () => {
    if (get().shots) return;
    const all = (await run<Shot[]>("readonly", (s) => s.getAll())) ?? [];
    set({ shots: all.sort((a, b) => b.at - a.at) });
  },
  add: async (s) => {
    await get().load();
    const shot: Shot = { ...s, id: crypto.randomUUID(), at: Date.now(), star: false };
    await run("readwrite", (st) => { st.put(shot); });
    set({ shots: [shot, ...(get().shots ?? [])] });
    return shot.id;
  },
  update: async (id, patch) => {
    const s = get().shots?.find((x) => x.id === id);
    if (!s) return;
    const next = { ...s, ...patch };
    await run("readwrite", (st) => { st.put(next); });
    set({ shots: get().shots!.map((x) => (x.id === id ? next : x)).sort((a, b) => b.at - a.at) });
  },
  star: async (id) => {
    const s = get().shots?.find((x) => x.id === id);
    if (!s) return;
    const next = { ...s, star: !s.star };
    await run("readwrite", (st) => { st.put(next); });
    set({ shots: get().shots!.map((x) => (x.id === id ? next : x)) });
  },
  remove: async (ids) => {
    await run("readwrite", (st) => { ids.forEach((id) => st.delete(id)); });
    set({ shots: (get().shots ?? []).filter((x) => !ids.includes(x.id)) });
  },
}));
