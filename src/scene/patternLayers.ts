// Pattern Layers 图案图层 (docs/STYLE_PATTERN_REFACTOR_PLAN.md Phase 3): up to 4 textures laid over a part's color,
// bottom first, in the part's OWN shader (no extra mesh, no extra pass). Each layer is the shared texture engine
// (texture.ts) under its own prefix L0 – L3, so it looks exactly like the same texture as a Pattern, an Input or a Mask.
// Cost: nothing when a part has no layer on (the patch is not added: the program text is the one from before).
// The layers share ONE set of varyings (the part-space point, along, up; and the (across, along) sheet when a layer is
// mapped on the surface) instead of a set each, so 4 layers fit the varying limit of phones.
// Hook: just before <alphamap_fragment>, i.e. after every <color_fragment> patch (Pattern, Field, Input…): the layers
// sit on top. Works on MeshStandard / Physical (Natural, looks) and MeshMatcap (Pearl).
import * as THREE from "three";
import { LAYER_BLENDS, MAX_LAYERS, type PatternLayer } from "../plant/spec";
import { patchShader } from "./shaderPatch";
import { textureSetup } from "./texture";

const VARY = ["Obj", "Loc", "Off", "Along", "Up", "S"];
const FRAG = /* glsl */ `
vec3 layerBlend(vec3 b, vec3 c, int mode) {
  if (mode == 1) return b * c;
  if (mode == 2) return 1.0 - (1.0 - b) * (1.0 - c);
  if (mode == 3) return b + c;
  if (mode == 4) return mix(2.0 * b * c, 1.0 - 2.0 * (1.0 - b) * (1.0 - c), step(0.5, b));
  return c;
}
`;

/** The texture layers drawn (a Paint layer is not one: paintLayerOf). */
export const layersOn = (layers?: PatternLayer[]) => (layers ?? []).filter((l) => l.on && l.type !== "none" && l.type !== "paint" && l.opacity > 0).slice(0, MAX_LAYERS) as (PatternLayer & { type: Exclude<PatternLayer["type"], "paint"> })[];
/** The part's Paint layer drawn, if any (the first; scene/paintFilm.ts). */
export const paintLayerOf = (layers?: PatternLayer[]) => (layers ?? []).find((l) => l.on && l.type === "paint" && l.opacity > 0);

/** `over: "output"` (Phase 4): the six own-algorithm materials (Dream, Frost, Heat, Aura, Glitch, Hydra) — the layers go
 *  over the algorithm's finished color, just before its <colorspace_fragment> (their fragment has no <common> and no
 *  diffuseColor). Their algorithm runs exactly as before underneath. */
export function applyPatternLayers(material: THREE.Material, layers: PatternLayer[] | undefined, o: { size: number; bounds?: THREE.Sphere; round: boolean; over?: "diffuse" | "output" }) {
  const on = layersOn(layers);
  if (!on.length) return;
  const setups = on.map((l, k) => textureSetup(`L${k}`, { tex: l.type, scale: l.scale, params: l.params, colors: l.colors, map: l.map, flow: l.flow, sharp: l.sharp, bleed: l.bleed }, o.size, o.bounds, o.round));
  const anySurface = setups.some((t) => t.surface);
  // the shared coordinates: "La" (solid) and, if needed, "Lb" (surface map) — the engine's own vertex code
  const sol = textureSetup("La", { tex: "noise", scale: 1, flow: 0 }, o.size, o.bounds, o.round);
  const sur = anySurface ? textureSetup("Lb", { tex: "stripes", scale: 1, flow: 0, map: "surface" }, o.size, o.bounds, o.round) : null;
  const uniforms: Record<string, { value: unknown }> = {};
  for (const t of [sol, sur]) if (t) for (const k of ["Size", "Center", "Radius"]) { const P = t === sol ? "La" : "Lb"; uniforms[`u${P}${k}`] = t.uniforms[`u${P}${k}`]; }
  let head = FRAG, body = "";
  const times: { value: number }[] = [];
  setups.forEach((t, k) => {
    const P = `L${k}`, p = P.toLowerCase(), l = on[k], src = t.surface ? "Lb" : "La";
    for (const [name, u] of Object.entries(t.uniforms)) if (!/(Size|Center|Radius)$/.test(name)) uniforms[name] = u;
    uniforms[`u${P}Color`] = { value: new THREE.Color(l.color) };
    uniforms[`u${P}Opacity`] = { value: l.opacity };
    uniforms[`u${P}Blend`] = { value: Math.max(0, LAYER_BLENDS.indexOf(l.blend)) };
    times.push(t.time);
    // this layer's fragment code with the shared varyings in place of its own
    const share = (s: string) => VARY.reduce((acc, v) => acc.replace(new RegExp(`v${P}${v}\\b`, "g"), `v${src}${v}`), s);
    head += share(t.fragHead.replace(/^varying [^;]+;$/gm, "")) + `\nuniform vec3 u${P}Color;\nuniform float u${P}Opacity;\nuniform int u${P}Blend;\n`;
    body += `{
  float ${p}V; vec4 ${p}Rgb;
${share(t.value)}
  vec3 ${p}C = u${P}Color; float ${p}A = ${p}V;
  #ifdef ${P}_TSL
  if (${p}Rgb.r > -50.0) { ${p}C = max(${p}Rgb.rgb, vec3(0.0)); ${p}A = 1.0; } // a TSL Texture is a full color image
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, layerBlend(diffuseColor.rgb, ${p}C, u${P}Blend), clamp(${p}A, 0.0, 1.0) * u${P}Opacity);
}
`;
  });
  const varyDecl = (P: string, surf: boolean) => `varying vec3 v${P}Obj;\nvarying vec3 v${P}Loc;\nvarying vec3 v${P}Off;\nvarying float v${P}Along;\nvarying float v${P}Up;\n${surf ? `varying vec3 v${P}S;\n` : ""}`;
  head = varyDecl("La", false) + (sur ? varyDecl("Lb", true) : "") + head;
  material.userData.layerTimes = times; // tickMaterials advances them (Flow)
  patchShader(material, `layers-${setups.map((t) => t.key).join(",")}-${anySurface ? 1 : 0}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${sol.vertHead}${sur ? sur.vertHead : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${sol.vertMain}${sur ? sur.vertMain : ""}`);
    if (o.over === "output") {
      const out = body.replace(/diffuseColor\.rgb/g, "gl_FragColor.rgb");
      shader.fragmentShader = `#include <common>\n${head}\n` + shader.fragmentShader.split("#include <colorspace_fragment>").join(`${out}#include <colorspace_fragment>`);
    } else shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${head}`)
      .replace("#include <alphamap_fragment>", `${body}#include <alphamap_fragment>`);
  });
}
