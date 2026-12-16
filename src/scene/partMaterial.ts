// Turns one part's MaterialSpec (natural / pearl / dream / glitch / hydra / frost / heat / aura) + its Color into three.js materials.
// Used by Plant.tsx for every part: stem, leaves, petals, center, sepals & buds.
import { isBlade } from "./glsl";
import * as THREE from "three";
import { GLASS_IOR_DEFAULT, PAINT_FILM_DEFAULT, PETAL_LOOK_DEFAULT, WEAR_DEFAULT, type AnimationSpec, type ColorSpec, type PartName, type MaterialSpec, type MixSpec, type TextureSpec } from "../plant/spec";
import { applyPartColor } from "./partColor";
import { applySurface, makePixelTexture } from "./surface";
import { applyLeafLook, leafLookOn } from "./leafLook";
import { applyPetalLook } from "./petalLook";
import { applyLook, isLook } from "./look";
import { applyPaintFilm } from "./paintFilm";
import { applyMask } from "./mix";
import { applyTexInput } from "./texInput";
import { applyWither } from "./wither";
import { applyUnfold } from "./unfold";
import { applyLeafPose, canPose } from "./leafPose";
import { applyLeafDecay, applyLeafDecayDepth } from "./leafDecay";
import { applyBloom } from "./bloom";
import { applyBladeForm, canForm } from "./bladeForm";

/**
 * Clay check 白模 (2026-12-12, owner: "test every petal and leaf as a plain white clay render first"): with `?clay` in
 * the address every plant part is one plain white matte material — no colors, patterns, looks, translucency or glow —
 * so only the form (geometry, bends, natural form, relief) is judged. Read once at load.
 */
export const CLAY = typeof location !== "undefined" && new URLSearchParams(location.search).has("clay");
import { applyDissolve } from "./dissolve";
import { applyWear } from "./wear";
import { applyAnimation, type AnimKind, type AnimUniforms, type PlantMotion } from "./animation";
import type { LookUniforms } from "./look";
import { shareMatcapTexture } from "./matcap";
import { geometryCenter, makeDreamMaterial } from "./dreamMaterial";
import { makeGlitchMaterial } from "./glitchMaterial";
import { makeHydraMaterial } from "./hydraMaterial";
import { makeFrostMaterial } from "./frostMaterial";
import { makeHeatMaterial } from "./heatMaterial";
import { makeAuraMaterial } from "./auraMaterial";
import { applyNaturalMotion } from "./naturalMotion";
import { patchShader, patternTime } from "./shaderPatch";
import { applyEdge } from "./edge";
import { applyField } from "./field";
import { applyPatternLayers, layersOn, paintLayerOf } from "./patternLayers";
import { applyTexture } from "./surfaceTexture";
import { applyDrawing } from "./drawing";

export interface PartInfo {
  /** The part's colors are in the geometry (vertex colors), e.g. blades and buds. */
  vertexColors?: boolean;
  /** Otherwise one color for the whole part. */
  color?: string;
  doubleSide?: boolean;
  /** The geometry has the blade's across coordinate (aAcross): Edge finds a flat blade's rim with it. */
  across?: boolean;
  /** A petal blade: gets the petal look (veins, thin rim, light through, velvet; petalLook.ts) unless the leaf look is on. */
  petal?: boolean;
  roughness: number;
  /** The part's Color (Material → Color: ramp + what drives it), see partColor.ts. */
  paint: ColorSpec;
  /** Part length, for noise scales. */
  size: number;
  /** The geometry's bounding sphere (part space), for Color → Direction. */
  bounds?: THREE.Sphere;
  /** Geometry to grow the dream halo shell around; omit for no halo (e.g. the stem). */
  haloGeometry?: THREE.BufferGeometry;
  /** In the garden (2026-12-10, lag): Glass without three's transmission pass (a second render of the whole scene
   *  every frame while any glass is on screen); see-through and glossy instead. */
  lite?: boolean;
  /** The editor (2026-12-13): the sliders' effects are all in the program from the start, at 0, so touching one for the
   *  first time doesn't stop the picture for seconds while new programs compile. */
  tune?: boolean;
  /** Tubes (the stem): its thinnest radius, so a moving surface never squeezes it flat (naturalMotion.ts). */
  thin?: number;
  /** Texture 质感 (surfaceTexture.ts): the part's own or its default (textureOf). */
  texture?: TextureSpec;
}

/** The part's animation (see animation.ts): settings, how the part bends, and its length. */
export interface PartAnim {
  spec: AnimationSpec;
  kind: AnimKind;
  size: number;
  part: PartName;
  /** Whole-plant motion: stem sway (followed unless this is the stem itself) and whole-plant glitch. */
  plant: PlantMotion;
  follow: boolean;
}

export interface PartMaterials {
  material: THREE.Material;
  /** Dream halo shell material, drawn as a second copy of the part (null when off). */
  halo: THREE.Material | null;
  /** Mix 融合: material B drawn over the part where the mask says (mix.ts); null when off. */
  mix: THREE.Material | null;
  /** Everything to dispose when this is replaced. */
  disposables: { dispose: () => void }[];
}

/** Material + animation for one part. Animation is added on top of whatever material was picked. */
export function buildPartMaterials(m: MaterialSpec, o: PartInfo, anim: PartAnim, mix?: MixSpec, unfoldLength?: number, bloomLength?: number, dissolve?: boolean, leafPose?: { length: number; half: number; across: boolean }, form?: { length: number; open: 0 | 1 | 2 }): PartMaterials {
  if (CLAY) mix = undefined;
  const pm = CLAY ? clayMaterial(o) : buildMaterial(m, o);
  // Input 输入: a texture the style draws with (texInput.ts), before B's mask so B can have one too.
  if (!CLAY) applyTexInput(pm.material, m.input, o.paint, o.size, o.bounds, !o.doubleSide);
  if (mix?.on) {
    // Material B: built like any part material (with its own Color), then masked. No halo for B.
    const b = buildMaterial(mix.material, { ...o, paint: mix.color, haloGeometry: undefined });
    applyTexInput(b.material, mix.material.input, mix.color, o.size, o.bounds, !o.doubleSide);
    applyMask(b.material, mix, o.size, o.bounds, !o.doubleSide);
    pm.mix = b.material;
    pm.disposables.push(...b.disposables);
  }
  for (const mat of [pm.material, pm.halo, pm.mix]) {
    if (!mat) continue;
    applyAnimation(mat, anim.spec, anim.part, anim.kind, anim.size, anim.plant, anim.follow);
    if (anim.spec.soft) { // the slight motion of the player site (alive.ts)
      if (mat.userData.naturalFull) mat.userData.naturalFull.value = 0.3;
      if (mat.userData.look) (mat.userData.look as LookUniforms).uLkFull.value = 0;
      if (mat instanceof THREE.ShaderMaterial && mat.uniforms.uFrHold) mat.uniforms.uFrHold.value = 1;
    }
    mat.userData.animSpec = anim.spec; // Plant.tsx reads speed / pattern from here every frame
  }
  // Growing State: every part can dry up (per copy, see wither.ts). Inactive (no cost beyond a branch) at 0.
  for (const mat of [pm.material, pm.mix]) if (mat) applyWither(mat);
  // Leaves: every copy bent into its own pose (leafPose.ts), after the young-leaf fold and before drying.
  const pose = leafPose && canPose(pm.material) ? applyLeafPose(pm.material, leafPose.length, leafPose.half) : undefined;
  if (pose && pm.mix && canPose(pm.mix)) applyLeafPose(pm.mix, leafPose!.length, leafPose!.half, pose);
  // Dying leaves yellow in patches, spot and get eaten (leafDecay.ts); after wither so it replaces its colors.
  const decay = pose ? applyLeafDecay(pm.material, leafPose!.length, leafPose!.half, leafPose!.across) : undefined;
  if (decay && pm.mix && canPose(pm.mix)) applyLeafDecay(pm.mix, leafPose!.length, leafPose!.half, leafPose!.across, decay);
  // Leaves: young ones fold and curl (unfold.ts). Applied last so it runs first in the vertex shader.
  if (unfoldLength) for (const mat of [pm.material, pm.mix]) if (mat) applyUnfold(mat, unfoldLength);
  // Petals: bend and curl with their own openness and wilting (bloom.ts), the same way.
  if (bloomLength) for (const mat of [pm.material, pm.mix]) if (mat) applyBloom(mat, bloomLength);
  // Growing State: blown petals dissolve while they drift, and in scatter death the whole plant dissolves (dissolve.ts).
  if (bloomLength || dissolve) {
    let shared: ReturnType<typeof applyDissolve> | undefined;
    for (const mat of [pm.material, pm.mix, pm.halo]) {
      if (!mat) continue;
      shared = applyDissolve(mat, bloomLength ?? o.size, !!o.doubleSide, shared);
      pm.disposables.push(mat.userData.dsDepth);
    }
  }
  // Natural form (bladeForm.ts): every petal, leaf and sepal copy grows its own ruffle, folds, twist and relief.
  // Applied after bloom / unfold / pose so it runs first, on the flat blade.
  const formU = form && canForm(pm.material) ? applyBladeForm(pm.material, form.length, form.open) : undefined;
  if (formU && pm.mix && canForm(pm.mix)) applyBladeForm(pm.mix, form!.length, form!.open, formU);
  // The posed leaf casts a posed shadow: its depth material gets the same pose (made here if dissolve made none).
  if (pose || formU) {
    let depth = pm.material.userData.dsDepth as THREE.Material | undefined;
    if (!depth) {
      depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: pm.material.side });
      pm.material.userData.dsDepth = depth;
      pm.disposables.push(depth);
    }
    if (pose) applyLeafPose(depth, leafPose!.length, leafPose!.half, pose);
    if (decay) applyLeafDecayDepth(depth, decay); // holes show in the shadow too
    if (formU) applyBladeForm(depth, form!.length, form!.open, formU); // the shadow has the same form
  }

  return pm;
}

/**
 * Per-frame clocks for built part materials (Plant.tsx and the Lab call it in useFrame): animation times and
 * screen size, pattern Flow (surface.ts), mask flow (mix.ts), look screen size (look.ts), Dream/Glitch pattern time.
 */
export function tickMaterials(list: PartMaterials[], t: number, bufferSize: THREE.Vector2) {
  for (const pm of list) {
    for (const m of [pm.material, pm.halo, pm.mix]) {
      if (!m) continue;
      const sp = m.userData.animSpec as AnimationSpec;
      const u = m.userData.anim as AnimUniforms | undefined;
      if (u) {
        u.uAnTime.value = t * sp.speed * 2;
        u.uAnPlantTime.value = t * m.userData.plantSpeed * 2;
        u.uAnWTime.value = t * m.userData.wholeSpeed * 2;
        u.uAnRes.value.copy(bufferSize);
        u.uWdTime.value = t * (m.userData.windSpeed ?? 1);
      }
      for (const key of ["surfaceTime", "mixTime", "texInTime", "colorTexTime", "centerTime"]) {
        const c = m.userData[key] as { value: number } | undefined;
        if (c) c.value = t;
      }
      for (const c of (m.userData.layerTimes as { value: number }[] | undefined) ?? []) c.value = t;
      const lk = m.userData.look as LookUniforms | undefined;
      if (lk) lk.uLkRes.value.copy(bufferSize);
      // Pattern motion: every style's own motion (Dream bands flow, Glitch re-roll, drawn looks, Pearl, Wear…).
      // 0 = still picture. Shader styles read uTime; built-in ones the shared pattern clock (shaderPatch.ts).
      const pt = sp.type === "pattern" ? t * sp.amount * sp.speed : 0;
      if (m instanceof THREE.ShaderMaterial && m.uniforms.uTime) m.uniforms.uTime.value = pt;
      const clock = m.userData.patternTime as { value: number } | undefined;
      if (clock) clock.value = pt;
    }
  }
}

/** The clay check's material: plain white, matte, no vertex colors. */
function clayMaterial(o: PartInfo): PartMaterials {
  const material = new THREE.MeshStandardMaterial({ color: "#c9c6c0", roughness: 0.6, metalness: 0, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
  return { material, halo: null, mix: null, disposables: [material] };
}

function buildMaterial(m: MaterialSpec, o: PartInfo): PartMaterials {
  const side = o.doubleSide ? THREE.DoubleSide : THREE.FrontSide;

  const natural = m.type === "natural" || isLook(m.type); // drawn looks are Natural underneath
  const usesImage = o.paint.by === "image" && (natural || (m.type === "pearl" && m.pearl.tint));
  const image = usesImage ? makePixelTexture(o.paint) : null;
  const imageOpt = image ? { texture: image, project: o.paint.mapping === "project" } : undefined;

  if (m.type === "pearl") {
    const { texture: matcap, release } = shareMatcapTexture(m.pearl);
    const material = new THREE.MeshMatcapMaterial({
      matcap,
      side,
      vertexColors: m.pearl.tint && !!o.vertexColors,
      color: m.pearl.tint && o.color ? o.color : "#ffffff",
    });
    if (m.pearl.tint) applyPartColor(material, o.paint, o.size, o.bounds, !o.doubleSide); // pearl uses part colors only when tinted
    turnMatcap(material);
    // the Pattern and the Texture show on Pearl too (2026-12-15): colors tint the pearl, relief turns its light
    if (m.field) applyField(material, m.field, { size: o.size, round: !o.doubleSide, across: !!o.across, bounds: o.bounds, lite: o.lite });
    if (o.texture || o.tune) applyTexture(material, o.texture, { size: o.size, lite: o.lite });
    applyPatternLayers(material, m.layers, { size: o.size, bounds: o.bounds, round: !o.doubleSide });
    if (m.pearl.tint && imageOpt) {
      material.color.set("#ffffff");
      applySurface(material, { image: imageOpt, size: o.size });
    }
    return { material, halo: null, mix: null, disposables: image ? [material, release, image] : [material, release] };
  }

  if (m.type === "dream") {
    const info = { color: o.paint, size: o.size, doubleSide: o.doubleSide, bounds: o.bounds };
    const material = makeDreamMaterial(m.dream, info);
    let halo: THREE.ShaderMaterial | null = null;
    if (m.dream.halo > 0 && o.haloGeometry) {
      halo = makeDreamMaterial(m.dream, { ...info, halo: true, blade: isBlade(o.haloGeometry, o.doubleSide), center: geometryCenter(o.haloGeometry) });
    }
    overLayers(material, m, o);
    return { material, halo, mix: null, disposables: halo ? [material, halo] : [material] };
  }

  if (m.type === "aura") {
    const info = { size: o.size, doubleSide: o.doubleSide };
    const material = makeAuraMaterial(m.aura, info);
    const halo = (m.aura?.glow ?? 0.6) > 0 && o.haloGeometry ? makeAuraMaterial(m.aura, { ...info, halo: true, blade: isBlade(o.haloGeometry, o.doubleSide), center: geometryCenter(o.haloGeometry) }) : null;
    overLayers(material, m, o);
    return { material, halo, mix: null, disposables: halo ? [material, halo] : [material] };
  }

  if (m.type === "heat") {
    const material = makeHeatMaterial(m.heat, o.size, o.doubleSide);
    overLayers(material, m, o);
    return { material, halo: null, mix: null, disposables: [material] };
  }

  if (m.type === "frost") {
    const material = makeFrostMaterial(m.frost, { color: o.paint, size: o.size, doubleSide: o.doubleSide, bounds: o.bounds });
    overLayers(material, m, o);
    return { material, halo: null, mix: null, disposables: [material] };
  }

  if (m.type === "hydra") {
    const material = makeHydraMaterial(m.hydra, o.doubleSide, !o.doubleSide);
    overLayers(material, m, o);
    return { material, halo: null, mix: null, disposables: [material] };
  }

  if (m.type === "glitch") {
    const material = makeGlitchMaterial(m.glitch, o.doubleSide);
    overLayers(material, m, o);
    return { material, halo: null, mix: null, disposables: [material] };
  }

  // Pattern Layers over the finished color of an own-algorithm material (Phase 4; none = no patch, the same program).
  function overLayers(material: THREE.Material, m: MaterialSpec, o: PartInfo) {
    applyPatternLayers(material, m.layers, { size: o.size, bounds: o.bounds, round: !o.doubleSide, over: "output" });
  }

  // Natural (and the drawn looks on top of it). Iridescence / sheen need three's physical material (costlier per pixel), so only when used.
  // Metal & Glass 金属与玻璃 (Blender's Glossy / Glass BSDF): metalness, and three's transmission with IOR and
  // dispersion. Glass costs an extra render of the scene behind it (three's transmission pass), so only when used.
  const metal = m.metal ?? 0;
  const glass = m.glass ?? 0;
  // garden glass: no transmission; see-through by opacity, a little glossier, reflections boosted as for glass
  const liteGlass = o.lite && glass > 0 ? glass : 0;
  const params = { vertexColors: !!o.vertexColors, color: image ? "#ffffff" : (o.color ?? "#ffffff"), side, roughness: (m.gloss ?? o.roughness) * (liteGlass ? 1 - 0.5 * liteGlass : 1), metalness: metal,
    ...(liteGlass ? { transparent: true, opacity: 1 - 0.55 * liteGlass } : {}) };
  const material =
    m.iridescence > 0 || m.sheen > 0 || (glass > 0 && !liteGlass)
      ? new THREE.MeshPhysicalMaterial({
          ...params,
          iridescence: m.iridescence,
          iridescenceIOR: 1.3,
          iridescenceThicknessMinimum: 150,
          iridescenceThicknessMaximum: 900,
          sheen: m.sheen,
          sheenColor: new THREE.Color(m.sheenColor),
          sheenRoughness: 0.45,
          transmission: liteGlass ? 0 : glass,
          ior: m.ior ?? GLASS_IOR_DEFAULT,
          dispersion: (m.dispersion ?? 0) * 5,
          // Thin blades are sheets; round parts are solid, so light bends more through them.
          thickness: glass > 0 ? (o.doubleSide ? 0.02 : 0.5) * o.size : 0,
          // A specular layer keeps glass and polished metal crisp (Blender's Glass / Glossy are all reflection).
          specularIntensity: 1,
        })
      : new THREE.MeshStandardMaterial(params);
  applyPartColor(material, o.paint, o.size, o.bounds, !o.doubleSide);
  if (metal > 0 || glass > 0) boostReflections(material, 1 + 1.5 * Math.max(metal, glass));
  if (m.field) applyField(material, m.field, { size: o.size, round: !o.doubleSide, across: !!o.across, bounds: o.bounds, lite: o.lite });
  if (o.texture || o.tune) applyTexture(material, o.texture, { size: o.size, lite: o.lite });
  // Color parameters: saturation and contrast of the part's (patterned) color before lighting; Light map re-colors
  // the lit result by its brightness through shadow → main → second color
  const sat = m.saturation ?? 1, con = m.contrast ?? 1, lmap = m.lightMap ?? 0;
  // Numbers are uniforms, never written into the shader text: a value in the text (and the key) is a new program, so a
  // slider compiled one per part on every step (5 s for Saturation; 2026-12-13).
  const glow = m.glow ?? 0;
  // not "opaque" to three.js, whose program would change when Edge fade makes the part see-through; at alpha 1 it looks the same
  if (o.tune && material.blending === THREE.NormalBlending) material.blending = THREE.CustomBlending;
  if (o.tune || sat !== 1 || con !== 1)
    patchShader(material, "colorAdj", (shader) => {
      shader.uniforms.uCaSat = { value: sat };
      shader.uniforms.uCaCon = { value: con };
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uCaSat;\nuniform float uCaCon;").replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  { float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    diffuseColor.rgb = max(mix(vec3(l), diffuseColor.rgb, uCaSat), 0.0);
    diffuseColor.rgb = clamp((diffuseColor.rgb - 0.5) * uCaCon + 0.5, 0.0, 1.0); }`,
      );
    });
  if (o.tune || lmap > 0) {
    const main = new THREE.Color(o.color ?? o.paint.ramp[0] ?? "#ffffff");
    const second = new THREE.Color(o.paint.by !== "part" && o.paint.ramp.length > 1 ? o.paint.ramp[o.paint.ramp.length - 1] : "#ffffff");
    if (o.paint.by === "part") second.lerp(main, 0.25);
    const shadow = main.clone().multiplyScalar(0.18);
    const heat = m.mapColors === "heat";
    patchShader(material, "lightMap", (shader) => {
      Object.assign(shader.uniforms, { uLmHeat: { value: heat }, uLmAmt: { value: lmap }, uLmLow: { value: shadow }, uLmMid: { value: main }, uLmTop: { value: second } });
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform bool uLmHeat;\nuniform float uLmAmt;\nuniform vec3 uLmLow;\nuniform vec3 uLmMid;\nuniform vec3 uLmTop;").replace(
        "#include <opaque_fragment>",
        `{ float l = clamp(dot(outgoingLight, vec3(0.299, 0.587, 0.114)) * 1.4, 0.0, 1.0);
    vec3 g = uLmHeat ? (l < 0.33 ? mix(vec3(0.01, 0.0, 0.12), vec3(0.8, 0.02, 0.05), l * 3.0) : l < 0.66 ? mix(vec3(0.8, 0.02, 0.05), vec3(1.0, 0.75, 0.0), l * 3.0 - 1.0) : mix(vec3(1.0, 0.75, 0.0), vec3(1.0), l * 3.0 - 2.0))
      : l < 0.5 ? mix(uLmLow, uLmMid, l * 2.0) : mix(uLmMid, uLmTop, l * 2.0 - 1.0);
    outgoingLight = mix(outgoingLight, g, uLmAmt); }
  #include <opaque_fragment>`,
      );
    });
  }
  // Edge: fade, outline and grain toward / along the part's edges (edge.ts)
  applyEdge(material, { fade: m.edgeFade ?? 0, outline: m.outline ?? 0, grain: m.grain ?? 0, glitch: m.glitchFx ?? 0, across: !!o.doubleSide && !!o.across, tune: o.tune,
    ink: new THREE.Color(o.color ?? o.paint.ramp[0] ?? "#000000").multiplyScalar(0.03) }); // linear (0.03 reads as a dark ink)
  // Glow: the part's own (final, patterned) color added as light, so it shines in its colors and its pattern
  if (o.tune || glow > 0) patchShader(material, "glow", (shader) => {
    shader.uniforms.uCaGlow = { value: glow * 1.6 };
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uCaGlow;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uCaGlow;");
  });
  // Thin blades can use the leaf look (leafLook.ts), which replaces the flat Translucency term with light through
  // the leaf's (vein) thickness. Needs the blade's (across, along) coordinates.
  const leaf = o.doubleSide && leafLookOn(m.leaf) ? m.leaf : null;
  const petal = o.petal && !leaf ? (m.petal ?? PETAL_LOOK_DEFAULT) : 0;
  applySurface(material, { image: imageOpt, pattern: m.pattern, translucency: leaf || petal > 0 ? 0 : m.translucency, size: o.size, bounds: o.bounds, round: !o.doubleSide });
  applyPatternLayers(material, m.layers, { size: o.size, bounds: o.bounds, round: !o.doubleSide });
  if (leaf) applyLeafLook(material, leaf, m.translucency, o.size);
  // Petals let a little light through even at Translucency 0 (they are only a few cells thick).
  if (petal > 0) applyPetalLook(material, petal, Math.max(m.translucency, 0.3 * petal), o.size);
  // Wear 自然痕迹: the default look (plain Natural, no Pattern, no Image, no Metal / Glass) gets real-world marks instead of one flat color
  // and one roughness ("stage 2", wear.ts). Applied after the leaf / petal looks so it varies their result too.
  if (m.type === "natural" && m.pattern.type === "none" && !m.field && !layersOn(m.layers).length && (paintLayerOf(m.layers)?.paint?.color ?? 0) <= 0 && !image && metal === 0 && glass === 0) applyWear(material, m.wear ?? WEAR_DEFAULT, o.size, !!o.doubleSide, o.petal);
  // Natural motion (Animation → Pattern): breathing gloss, color flow, light sweep, ripple (naturalMotion.ts).
  if (m.type === "natural") applyNaturalMotion(material, o.size, o.paint.by !== "part" && o.paint.by !== "image", o.thin);
  // Paint 颜料: wet paint brushed on, running and drying (paintFilm.ts); the other drawn looks redraw the lit color (look.ts)
  const paintLayer = m.type === "paint" ? undefined : paintLayerOf(m.layers);
  if (paintLayer) applyPaintFilm(material, { ...PAINT_FILM_DEFAULT, ...paintLayer.paint, amount: (paintLayer.paint?.amount ?? PAINT_FILM_DEFAULT.amount) * paintLayer.opacity }, o.paint.ramp ?? []);
  if (m.type === "paint") applyPaintFilm(material, m.paint, o.paint.ramp ?? []);
  else if (isLook(m.type)) applyLook(material, m.type, m.look, o.size, !!o.doubleSide);
  // the global Drawing (drawing.ts): last, on the lit color of plain Natural parts (a part with its own look keeps it)
  else if (m.drawing) applyDrawing(material, m.drawing);
  keepFinite(material);
  return { material, halo: null, mix: null, disposables: image ? [material, image] : [material] };
}

/**
 * A pixel whose maths broke (NaN or infinite: a surface seen exactly edge-on, a zero-long normal at a blade's tip)
 * shows its plain color instead. One such pixel is enough to black out every glass part for a frame: Glass reads a
 * blurred copy of the picture, and the blur spreads it over the whole copy (2026-12-12, the flashing in Construct).
 */
function keepFinite(material: THREE.Material) {
  patchShader(material, "finite", (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `#include <opaque_fragment>
  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) {
    vec3 okC = diffuseColor.rgb;
    gl_FragColor = vec4(any(isnan(okC)) || any(isinf(okC)) ? diffuse : okC, 1.0);
  }`);
  }, true);
}

/**
 * Metal & Glass are almost all reflection, but the room light (scene.environment, ENV_SOFT in Soft light, less
 * in Cinema) is tuned for plain flowers. This scales the room reflection for this material only.
 */
function boostReflections(material: THREE.Material, boost: number) {
  patchShader(material, "envBoost", (shader) => {
    shader.uniforms.uEnvBoost = { value: boost };
    const pars = THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll("* envMapIntensity", "* envMapIntensity * uEnvBoost");
    shader.fragmentShader = shader.fragmentShader.replace("#include <envmap_physical_pars_fragment>", `uniform float uEnvBoost;\n${pars}`);
  });
}

/**
 * Pearl motion: the painted light turns slowly round the ball (the matcap lookup is rotated by the pattern clock),
 * like a pearl rolled under a lamp. Still at clock 0.
 */
function turnMatcap(material: THREE.MeshMatcapMaterial) {
  const clock = patternTime(material);
  patchShader(material, "pearl-turn", (shader) => {
    shader.uniforms.uPlTime = clock;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uPlTime;")
      .replace(
        "vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;",
        `vec2 plN = vec2( dot( x, normal ), dot( y, normal ) );
  float plA = uPlTime * 0.9;
  plN = mat2( cos( plA ), sin( plA ), - sin( plA ), cos( plA ) ) * plN;
  vec2 uv = plN * 0.495 + 0.5;`,
      );
  });
}
