// Player names for the material styles (owner, 2026-12-10: "give every Styling name the one that best fits how it
// looks"). One list for the simple Rendering module and Advanced → Style; the stored values (MaterialType) are
// unchanged, so old flowers and recipes keep working.
import type { MaterialType } from "../plant/spec";

export const STYLE_NAME: Record<MaterialType, string> = {
  natural: "Realistic", // lit like a real surface
  pearl: "Pearl", // pearly highlight + rim
  dream: "Soft Haze", // soft color fringe, fading edges, halo (was "Dream")
  glitch: "Glitch", // grey levels, broken stripes, accent blocks
  hydra: "Video Synth", // moving noise / band / cell video-synth patterns (was "Hydra")
  frost: "Frosted Grain", // grainy, see-through edges (was "Frost")
  heat: "Thermal", // heat-camera colors (was "Heat")
  aura: "Aura", // soft glow with flat color patches
  halftone: "Halftone Dots", // printed dots
  dither: "Grain Print", // two-tone printed grain (was "Dither")
  paint: "Paint", // wet paint brushed on, running and drying (scene/paintFilm.ts; until 2026-12-16 "Flat Paint", posterized bands)
  ink: "Ink Outline", // inked outline over flat tones (was "Ink")
  toon: "Woodcut Cartoon", // 2–4 hard bands + outline (was "Toon")
  pixel: "Pixel Art", // big square pixels (was "Pixel")
  ps1: "Retro 3D", // wobbly low-res 90s console 3D (was "PS1")
  airbrush: "Airbrush Chrome", // airbrushed chrome with lines (was "Airbrush")
};
