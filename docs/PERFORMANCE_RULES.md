# Performance rules — memory and speed

Read this before adding or changing anything that is drawn, built or kept. The owner asked (2026-12-14) to keep to all
of it in later work. Only measures that are in the code today are listed as rules; what was tried and taken back is at
the end. Details and numbers: `PROGRESS.md`, `DECISIONS.md`; the old audit `PERF_AUDIT.md` was mostly rolled back.

## Limits set by the owner's look
- No less petal, leaf or stamen detail on living plants than can be seen. Special materials stay.
- No level of detail by distance: zooming is a magnifier over one picture, it never changes a plant.
- Save only what can't be seen: smaller than a pixel, hidden, drawn twice. Show a before / after picture before adopting a cut.

## Memory
1. **Share, don't copy.** Plants of a kind share geometry and materials (`Plant.tsx` sharedGeos, `gardenParts.ts`). A cache keyed by object only works when the same object is handed on: keep specs stable (WeakMap per spec), don't make new ones in a render.
2. **One texture per look**, counted and released with its material (`matcap.ts` shareMatcapTexture: 253 → 2 textures, about 66 MB).
3. **Free what was replaced, about a second late** (`Plant.tsx`). Never freeing leaks; freeing at once throws the shader program away and it compiles again.
4. **One 3D screen mounted at a time.** Don't keep hidden screens alive to make switching faster.
5. **Small pictures** are made once and kept in the browser (`thumbStore.ts`, IndexedDB, 150 at most), not redrawn and not in localStorage (about 5 MB there).
6. **At most 500 grown plants** (`MAX_PLANTS`; 200 until 2026-12-15, raised by the owner). New things that repeat need a limit too.

6b. **Replay keeps 30 states a second**, not one for every picture (`GrowRun.tsx` KEPT). No `preserveDrawingBuffer`: whoever needs the picture draws it and copies it at once (`garden/picture.tsx`).

## Triangles
7. Garden parts have budgets (`gardenParts.ts`): 2 000 triangles for a part built of pieces, 200 for one copied many times on a plant, blades at half the rows and columns, fused detail 18. A part's cost is its triangles × its copies × 2 (shadows).
8. A view with a fixed scale builds only as fine as its pixels (`BuildSpec.sight`, the Construct row; the Plants page merges points closer than a pixel, on a copy). Never change the saved flower for this.
9. Mix and halo layers draw the mesh again: no shadow for them, and only when used.

## Drawing
10. **Batch:** one draw per kind × part × layer (`gardenBatch.ts`, `stemBatch.ts`). What differs from plant to plant goes into the batch's per-plant row or per-copy attributes, never into a material: that splits the batch.
11. **Glass** makes three draw the solid scene a second time. Garden: `liteGlass`, no second pass. Construct row: plants without glass are left out of it and its picture is half size (`Construct.tsx` useGlassPicture). Any new view with glass needs one of the two.
12. 16 vertex attributes at most per program: pack per-copy values (`copyState.ts`), declare an attribute only where it is used.

12b. **Depth first, color after** (`scene/DepthFirst.tsx`, the editor): patterns and glass are worked out only for what is in front. Same picture. Only for parts with costly surfaces and few triangles (150 000 with all copies); not in the row, where some flowers got slower.
12c. **Textures go to the card before the picture is begun** (`gl.initTexture` in `gardenBatch.ts` update) and only when a number in them changed. Sent while drawing, each one makes the card break off and wait.

## Shaders
13. Numbers are uniforms. Only on / off switches may be in shader text or its cache key; a number there is a new program for every slider step.
14. Make programs before showing (`compileAsync`, also the shadow ones: `compileShadows`), behind `hold.ts` / `SceneReady`.

14a. Programs made ahead must be the ones really drawn: same shadow type (`shadows="percentage"`, the one three falls back to), and shadow programs without the garden's clipping plane. Otherwise all are made twice, at sowing and growing.
14b. The page never waits for the graphics card: no `readPixels`, `toDataURL` or new canvas right after drawing. Ask `cardDone` (`play/prepare.ts`) first, keep canvases, `gl.debug.checkShaderErrors = false`. First drawings go through `drawInSteps`.
14c. Presets' small pictures and outlines come from `src/play/baked.json`: `npm run bake` after changing a preset or how plants are drawn.

## Work per picture
15. Growing goes through shader values and instance data, not through rebuilding meshes or React.
16. Round the conditions a plant reads (light, water, crowding) to steps, so tiny changes redraw nothing. During Grow plants take turns (`GardenView.tsx` useTurn); neighbour maps once per garden day.
17. Several steps of the simulation in one picture make one store change.

## Measuring
18. Measure first, change second; hide things one by one to find the real cost. `src/dev/perfProbe.ts`, with a 1-pixel `readPixels` so the graphics card's work counts.
19. Compare with the committed version in turn, under the same load, at least twice. Development builds are slower than production, and a tab open through many hot reloads fills its memory (909 MB against 265 fresh): measure in a fresh one.
20. Measure in an own headless Chrome, never in the owner's tab, and close it afterwards.

## Tried and taken back (don't bring back without the owner)
- Level of detail by distance, plants thinned when zoomed out: plants changed shape while zooming.
- The audit's shared materials with per-plant wind, adaptive pixel ratio, lighter shadows, memoized views: rolled back together while looking for a flicker (its cause was elsewhere). If tried again: one material must not be drawn by two batches in a row with different plant textures.
- Thinner grass far away, single-pass grass: looks coarser or paler.
- Lower resolution in full gardens: blurred.
