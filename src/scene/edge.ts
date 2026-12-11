// Edge 边缘 (Simple Styling's Edge, owner, 2026-12-10, "Styling by parameters"): three settings that were parts of
// whole effects before, now on any Natural part:
//   fade     the part turns see-through toward its edges (Soft Haze's and Frosted Grain's fading edges)
//   outline  a dark line along its edges (Ink / Woodcut's outline, per part)
//   grain    fine screen grain over it (Frosted Grain, Grain Print)
// "Edge" is where the surface turns away from the eye (round parts) or, on a flat blade (petal, leaf), its rim:
// the blade's own across coordinate (aAcross, 0 / 1 at the rims), which a flat sheet facing the eye needs.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";

export interface EdgeSettings { fade: number; outline: number; grain: number; across: boolean; ink: THREE.Color }

export function applyEdge(material: THREE.Material, e: EdgeSettings) {
  if (e.fade <= 0 && e.outline <= 0 && e.grain <= 0) return;
  if (e.fade > 0) material.transparent = true;
  const f = (x: number) => x.toFixed(3);
  const ink = `vec3(${f(e.ink.r)}, ${f(e.ink.g)}, ${f(e.ink.b)})`;
  patchShader(material, `edge-${f(e.fade)}-${f(e.outline)}-${f(e.grain)}-${e.across ? 1 : 0}-${e.ink.getHexString()}`, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
${e.across ? "#ifndef ATTR_ACROSS\n#define ATTR_ACROSS\nattribute float aAcross;\n#endif" : ""}
varying float vEdAcross;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vEdAcross = ${e.across ? "aAcross" : "0.5"};`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vEdAcross;
float edR;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  // nearness to an edge: 0 at it, 1 well inside
  edR = min(abs(dot(normalize(normal), normalize(vViewPosition))) * 1.6, min(vEdAcross, 1.0 - vEdAcross) * 4.0);
  ${e.fade > 0 ? `diffuseColor.a *= smoothstep(0.0, ${f(0.15 + e.fade * 0.85)}, edR);` : ""}`)
      .replace("#include <opaque_fragment>", `${e.outline > 0 ? `outgoingLight = mix(outgoingLight, ${ink}, 1.0 - smoothstep(${f(e.outline * 0.12)}, ${f(e.outline * 0.2 + 0.01)}, edR));` : ""}
  ${e.grain > 0 ? `outgoingLight *= 1.0 + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * ${f(e.grain * 0.7)};` : ""}
  #include <opaque_fragment>`);
  });
}
