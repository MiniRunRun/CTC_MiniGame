// Edge 边缘 (Simple Styling's Edge, owner, 2026-12-10, "Styling by parameters"): three settings that were parts of
// whole effects before, now on any Natural part:
//   fade     the part turns see-through toward its edges (Soft Haze's and Frosted Grain's fading edges)
//   outline  a dark line along its edges (Ink / Woodcut's outline, per part)
//   grain    fine screen grain over it (Frosted Grain, Grain Print)
//   glitch   screen bands shift sideways and some break into grey or one channel, re-rolled ~8 times a second
//            (Glitch, Video Synth)
// "Edge" is where the surface turns away from the eye (round parts) or, on a flat blade (petal, leaf), its rim:
// the blade's own across coordinate (aAcross, 0 / 1 at the rims), which a flat sheet facing the eye needs.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";

export interface EdgeSettings { fade: number; outline: number; grain: number; glitch?: number; across: boolean; /** every effect in the program, also at 0 (PartInfo.tune) */ tune?: boolean; ink: THREE.Color }

const TIME = { value: 0 };
const t0 = performance.now();

export function applyEdge(material: THREE.Material, e: EdgeSettings) {
  const gl = e.glitch ?? 0;
  if (!e.tune && e.fade <= 0 && e.outline <= 0 && e.grain <= 0 && gl <= 0) return;
  if (e.fade > 0) material.transparent = true;
  if (gl > 0) {
    const prev = material.onBeforeRender;
    material.onBeforeRender = function (...a) { TIME.value = (performance.now() - t0) / 1000; prev.apply(this, a); };
  }
  // the numbers are uniforms: in the text each slider step would be a new program (partMaterial.ts)
  const on = (x: number) => (e.tune || x > 0 ? 1 : 0);
  patchShader(material, `edge-${on(e.fade)}${on(e.outline)}${on(e.grain)}${on(gl)}${e.across ? 1 : 0}`, (shader) => {
    Object.assign(shader.uniforms, { uEdFade: { value: e.fade }, uEdLine: { value: e.outline }, uEdGrain: { value: e.grain }, uEdGl: { value: gl }, uEdInk: { value: e.ink } });
    shader.uniforms.uEdTime = TIME;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
uniform float uEdTime;
uniform float uEdGl;
${e.across ? "#ifndef ATTR_ACROSS\n#define ATTR_ACROSS\nattribute float aAcross;\n#endif" : ""}
varying float vEdAcross;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vEdAcross = ${e.across ? "aAcross" : "0.5"};`)
      .replace("#include <project_vertex>", `#include <project_vertex>
  ${on(gl) ? `{ // Glitch: a few screen bands jump sideways
    float gB = floor((gl_Position.y / gl_Position.w * 0.5 + 0.5) * 28.0), gF = floor(uEdTime * 8.0);
    float gH = fract(sin(gB * 12.9898 + gF * 78.233) * 43758.5453);
    gl_Position.x += step(1.0 - uEdGl * 0.35, gH) * (gH - 0.5) * uEdGl * 0.25 * gl_Position.w;
  }` : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float uEdTime;
uniform float uEdFade;
uniform float uEdLine;
uniform float uEdGrain;
uniform float uEdGl;
uniform vec3 uEdInk;
varying float vEdAcross;
float edR;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  // nearness to an edge: 0 at it, 1 well inside
  edR = min(abs(dot(normalize(normal), normalize(vViewPosition))) * 1.6, min(vEdAcross, 1.0 - vEdAcross) * 4.0);
  ${on(e.fade) ? `if (uEdFade > 0.0) diffuseColor.a *= smoothstep(0.0, 0.15 + uEdFade * 0.85, edR);` : ""}`)
      .replace("#include <opaque_fragment>", `${on(e.outline) ? `if (uEdLine > 0.0) outgoingLight = mix(outgoingLight, uEdInk, 1.0 - smoothstep(uEdLine * 0.12, uEdLine * 0.2 + 0.01, edR));` : ""}
  ${on(gl) ? `if (uEdGl > 0.0) { // Glitch: some bands go grey or to one channel
    float gB = floor(gl_FragCoord.y / 9.0), gF = floor(uEdTime * 8.0);
    float gH = fract(sin(gB * 41.17 + gF * 17.31) * 43758.5453);
    float gL = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
    if (gH > 1.0 - uEdGl * 0.3) outgoingLight = gH > 1.0 - uEdGl * 0.12 ? vec3(gL * 1.6, 0.0, gL * 0.4) : vec3(gL);
  }` : ""}
  ${on(e.grain) ? `outgoingLight *= 1.0 + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uEdGrain * 0.7;` : ""}
  #include <opaque_fragment>`);
  });
}
