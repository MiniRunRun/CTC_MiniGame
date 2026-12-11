// Gallery 画廊 (owner, 2026-12-11: "Gallery: save and enjoy the garden at different times"). Pictures of the garden
// view, kept in this browser (localStorage) as small JPEGs; the newest first, at most GALLERY_MAX.
import { create } from "zustand";

export interface Shot { id: number; url: string; day: number; at: string; plants: number }
const KEY = "cybergarden-gallery";
export const GALLERY_MAX = 24;
const WIDTH = 720;

function load(): Shot[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Shot[]; } catch { return []; }
}
function keep(list: Shot[]): Shot[] {
  // full storage: drop the oldest until it fits
  for (let l = list; l.length; l = l.slice(0, -1)) {
    try { localStorage.setItem(KEY, JSON.stringify(l)); return l; } catch { /* too big */ }
  }
  return list;
}

interface GalleryState {
  shots: Shot[];
  add: (shot: Omit<Shot, "id" | "at">) => void;
  remove: (id: number) => void;
}
export const useGallery = create<GalleryState>((set, get) => ({
  shots: load(),
  add: (shot) => set({ shots: keep([{ ...shot, id: Date.now(), at: new Date().toISOString() }, ...get().shots].slice(0, GALLERY_MAX)) }),
  remove: (id) => set({ shots: keep(get().shots.filter((s) => s.id !== id)) }),
}));

/** The garden view now, shrunk to WIDTH px across, as a JPEG data URL (null with no view). */
export function snapView(): string | null {
  const src = document.querySelector<HTMLCanvasElement>(".pl-stage canvas");
  if (!src || !src.width) return null;
  const c = document.createElement("canvas");
  c.width = Math.min(WIDTH, src.width);
  c.height = Math.round((src.height / src.width) * c.width);
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}
