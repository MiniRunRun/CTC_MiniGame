// Switches for the dev probe (src/dev/perfProbe.ts); no UI. The other performance switches (shared materials, adaptive
// pixel ratio, lighter shadows, level of detail) were rolled back on 2026-12-12: see docs/DECISIONS.md.
export const PERF = {
  /** Garden: plants whose conditions changed take turns over several frames (GardenView LOOK_QUEUE). */
  staggerLooks: true,
};
