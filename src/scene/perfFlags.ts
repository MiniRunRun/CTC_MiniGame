// Performance switches (audit 2026-12-12, docs/PERF_AUDIT.md). All on; no UI. The dev probe (src/dev/perfProbe.ts)
// turns them off one by one to measure what each is worth, against the same garden in the same page.
export const PERF = {
  /** Garden: plants of a kind share materials; each plant's wind travels in the batch's plant row (batchPatch.ts). */
  shareMaterials: true,
  /** Plant views re-render only when their inputs change (GardenView, VineView, Plant.tsx). */
  memoViews: true,
  /** The renderer's pixel ratio follows the frame time (scene/AdaptiveDpr.tsx). */
  adaptiveDpr: true,
  /** Small parts (flower centers, buds, fruit) cast no shadow in a big garden. */
  lightShadows: true,
  /** Construct row: only the flower in the middle at full detail. */
  previewDetail: true,
  /** Garden: plants whose conditions changed take turns over several frames (GardenView LOOK_QUEUE). */
  staggerLooks: true,
};
