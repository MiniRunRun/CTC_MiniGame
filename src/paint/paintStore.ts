// Paint 颜料 page (#paint) settings: how the auto-painter lays strokes on the plant and how the paint looks.
// Kept in memory only (not saved): it is the owner's test page. The plant itself is the Builder's (state/store.ts).
import { create } from "zustand";

export interface PaintSettings {
  painting: boolean; // the auto-painter is laying strokes
  brushes: number; // brushes working at once
  speed: number; // how fast a brush moves, surface widths per second
  size: number; // stroke width, share of one surface (0..1 of its UV)
  length: number; // stroke length, surface widths
  thickness: number; // film one pass lays, um (18 um hides what is under it by 63 %)
  curve: number; // how much strokes bend
  bristles: number; // streaks along the stroke
  colourMode: "tone" | "palette"; // tone: shades of the plant's own colours; palette: the colours below
  palette: string[];
  valueJitter: number; // lighter / darker strokes
  hueJitter: number; // warmer / cooler strokes
  dry: number; // drying, um per second
  runs: number; // how easily thick wet paint runs (0 = never)
  runDir: "tip" | "base"; // which way paint runs on a surface
  amount: number; // how much of the paint is shown over the plant's own material
  relief: number; // how strongly thick paint stands up
  wetGloss: number; // roughness while wet (low = glossy)
  dryRough: number; // roughness once dry
  tiles: 4 | 8; // the paint atlas: copies of a part get one of tiles x tiles different paintings
}

export const PAINT_DEFAULT: PaintSettings = {
  painting: true,
  brushes: 24,
  speed: 1.5,
  size: 0.18,
  length: 0.8,
  thickness: 30,
  curve: 0.35,
  bristles: 0.6,
  colourMode: "tone",
  palette: ["#e8d9b8", "#6f8f5a", "#c4553d", "#2f3a52"],
  valueJitter: 0.3,
  hueJitter: 0.08,
  dry: 4,
  runs: 1,
  runDir: "tip",
  amount: 1,
  relief: 1,
  wetGloss: 0.08,
  dryRough: 0.75,
  tiles: 4,
};

interface PaintState {
  s: PaintSettings;
  set: (patch: Partial<PaintSettings>) => void;
  /** Bumped to ask the view for a clear / a quick coat (the simulation lives in the 3D view). */
  clearAsk: number;
  coatAsk: number;
  clear: () => void;
  coat: () => void;
  reset: () => void;
}

export const usePaint = create<PaintState>((set) => ({
  s: PAINT_DEFAULT,
  set: (patch) => set((st) => ({ s: { ...st.s, ...patch } })),
  clearAsk: 0,
  coatAsk: 0,
  clear: () => set((st) => ({ clearAsk: st.clearAsk + 1 })),
  coat: () => set((st) => ({ coatAsk: st.coatAsk + 1 })),
  reset: () => set((st) => ({ s: PAINT_DEFAULT, clearAsk: st.clearAsk + 1 })),
}));
