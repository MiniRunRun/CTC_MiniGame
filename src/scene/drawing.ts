// Drawing 画法 (owner, 2026-12-10, "Styling by parameters", step 4): the drawn looks (Flat Paint, Woodcut, Ink,
// Halftone, Grain Print, Pixel Art, Retro 3D) were whole shaders, one per name. Underneath they combine a few
// things, now separate parameters for the whole picture (scene/renderStyle.ts), on every Natural part:
//   steps    the light cut into this many flat bands (0 = smooth shading); hue kept, only brightness stepped
//   screen   none · dots (halftone: dot size from brightness, a 45° grid) · grain (ordered dither between the
//            part's color and its dark) · pixels (vertices snapped to a screen grid, flat colors)
//   size     the screen's cell in screen pixels
//   outline  a dark line where the surface turns from the eye (added to each part's own Edge outline)
//   wobble   vertices jitter between grid cells, like 90s console 3D
// Run after every other part effect (last patch), on the lit color. The old named looks stay as Advanced choices
// per part; the Drawing panel's "Start from" buttons set these parameters to approach them.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";

export type Screen = "none" | "dots" | "grain" | "pixels";
export interface DrawingSpec { steps: number; screen: Screen; size: number; outline: number; wobble: number }
export const DRAWING_NONE: DrawingSpec = { steps: 0, screen: "none", size: 6, outline: 0, wobble: 0 };
export const drawingOn = (d?: DrawingSpec) => !!d && (d.steps > 0 || d.screen !== "none" || d.outline > 0 || d.wobble > 0);

/** Shared by every drawn material: the drawing buffer size and a clock, kept current as they render. */
const RES = { value: new THREE.Vector2(1280, 800) };
const TIME = { value: 0 };
const t0 = performance.now();

export function applyDrawing(material: THREE.Material, d: DrawingSpec) {
  if (!drawingOn(d)) return;
  const snap = d.screen === "pixels" || d.wobble > 0;
  const prev = material.onBeforeRender;
  material.onBeforeRender = function (renderer, ...rest) {
    renderer.getDrawingBufferSize(RES.value);
    TIME.value = (performance.now() - t0) / 1000;
    prev.call(this, renderer, ...rest);
  };
  patchShader(material, `draw-${d.steps > 0 ? 1 : 0}-${d.screen}-${d.outline > 0 ? 1 : 0}-${d.wobble > 0 ? 1 : 0}`, (shader) => {
    // the numbers are uniforms: in the text each slider step would be a new program (partMaterial.ts)
    Object.assign(shader.uniforms, { uDrSteps: { value: d.steps }, uDrSize: { value: d.size }, uDrLine: { value: d.outline }, uDrWob: { value: d.wobble } });
    shader.uniforms.uDrRes = RES;
    shader.uniforms.uDrTime = TIME;
    if (snap) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform vec2 uDrRes;\nuniform float uDrTime;\nuniform float uDrSize;\nuniform float uDrWob;")
        .replace("#include <project_vertex>", `#include <project_vertex>
  {
    vec2 drG = ${d.screen === "pixels" ? "uDrRes / max(2.0, uDrSize)" : "vec2(214.0, 120.0)"} * 0.5;
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * drG + 0.5) / drG * gl_Position.w;
    ${d.wobble > 0 ? `float drF = floor(uDrTime * 15.0);
    vec2 drJ = vec2(fract(sin(dot(position.xy + drF, vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(position.yz + drF, vec2(39.346, 11.135))) * 43758.5453)) - 0.5;
    gl_Position.xy += drJ * (uDrWob * 2.0) / drG * gl_Position.w;` : ""}
  }`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec2 uDrRes;\nuniform float uDrTime;\nuniform float uDrSteps;\nuniform float uDrSize;\nuniform float uDrLine;")
      .replace("#include <opaque_fragment>", `{
    vec3 drC = outgoingLight;
    float drL = max(dot(drC, vec3(0.299, 0.587, 0.114)), 1e-4);
    vec3 drHue = clamp(drC / drL * 0.85, 0.0, 1.0); // the color at full brightness
    ${d.steps > 0 ? `{ float q = floor(drL * uDrSteps + 0.5) / uDrSteps; drC = drHue * max(q, 0.08); drL = max(q, 0.08); }` : ""}
    ${d.screen === "dots" ? `{
      vec2 g = gl_FragCoord.xy / max(2.0, uDrSize);
      g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * g;
      float r = sqrt(clamp(1.0 - drL, 0.0, 1.0)) * 0.62;
      float dotv = 1.0 - smoothstep(r - 0.06, r + 0.06, length(fract(g) - 0.5));
      drC = mix(drHue, drHue * 0.025, dotv); // linear: dark ink after sRGB
    }` : ""}
    ${d.screen === "grain" ? `{
      vec2 p = floor(mod(gl_FragCoord.xy / max(1.0, uDrSize / 4.0), 4.0));
      float b = mod(p.x * 2.0 + p.y * 3.0 + mod(p.x * p.y, 2.0) * 2.0, 4.0) / 4.0 + mod(p.y, 2.0) * 0.125; // ordered threshold
      drC = mix(drHue * 0.025, drHue, step(b + 0.0625, drL));
    }` : ""}
    ${d.outline > 0 ? `{
      float e = abs(dot(normalize(normal), normalize(vViewPosition)));
      drC = mix(drC, drHue * 0.015, 1.0 - smoothstep(uDrLine * 0.25, uDrLine * 0.25 + 0.06, e));
    }` : ""}
    outgoingLight = drC;
  }
  #include <opaque_fragment>`);
  });
}
