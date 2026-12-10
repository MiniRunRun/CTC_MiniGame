// Input 输入 (MaterialSpec.input, docs/MASK_AS_INPUT_RESEARCH.md): a mask texture (any Mix → Mask choice, same
// settings, same code as every texture via texture.ts textureSetup with prefix "Ti") fed into the style as a number 0–1 per pixel,
// so a style can draw with a texture instead of only being cut by one. Works on every style:
//   color 颜色   three's materials: the texture picks the color on the part's ramp before lighting (so Natural
//                shades it, Pearl paints it, the drawn looks print it); shader styles: mixed over their output
//   tone 明暗    drawn looks: scales the brightness they read (halftone dot size, dither level, toon band…);
//                Heat: becomes the heat value; others: darkens / lightens the result
//   lines 等高线 contour lines of the texture (screen-width, fwidth), after everything else
//   glow 发光    the texture adds light, colored by the ramp
// Applied to the finished material (after look.ts), before mix.ts's mask, so a masked layer B can have one too.
import * as THREE from "three";
import { TEX_INPUT_DEFAULT, type ColorSpec, type TexInputSpec } from "../plant/spec";
import { textureSetup } from "./texture";
import { PINGPONG } from "./glsl";
import { patchShader } from "./shaderPatch";

const HEAD = /* glsl */ `
${PINGPONG}
uniform float uTiAmt, uTiInv, uTiLines, uTiN, uTiRepeat, uTiShift, uTiLevels;
uniform vec3 uTiCol;
uniform vec3 uTiRamp[5];
uniform vec3 uTiRampS[5];
float tiValue() {
  float tiV;
  vec4 tiRgb;
TI_VALUE
  tiV = clamp(tiV, 0.0, 1.0);
  return uTiInv > 0.5 ? 1.0 - tiV : tiV;
}
vec3 tiRampAt(vec3 r[5], float t) {
  t = colorMap(pingpong(clamp(t, 0.0, 1.0), uTiRepeat), uTiShift, uTiLevels); // the shared color mapping
  float x = clamp(t, 0.0, 1.0) * (uTiN - 1.0);
  int i = int(min(floor(x), uTiN - 2.0));
  return mix(r[i], r[i + 1], x - float(i));
}
`;

/** Marks the end of color by texture in a shader, so a style's Input → Color goes after it. */
const DONE = "// COLOR_BY_TEXTURE_DONE";
const LOOK_TONE = "vec3 lkC = clamp(gl_FragColor.rgb, 0.0, 1.0);";
const HEAT_TONE = "heat = clamp(heat, 0.0, 1.2);";

const srgb = (hex: string) => {
  const c = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b);
};

export function texInputOn(spec?: TexInputSpec): spec is TexInputSpec {
  return !!spec && spec.tex !== "none" && spec.amount > 0;
}

/**
 * Adds the Input texture to a finished part material. `paint` = this layer's Color (its ramp is what "color"
 * reads); `size`, `bounds`, `round` as for the mask.
 */
export function applyTexInput(material: THREE.Material, spec: TexInputSpec | undefined, paint: ColorSpec, size: number, bounds?: THREE.Sphere, round = false, P = "Ti") {
  if (!texInputOn(spec)) return;
  const s = { ...TEX_INPUT_DEFAULT, ...spec };
  const t = textureSetup(P, { tex: s.tex, scale: s.scale, params: s.params, map: s.map, flow: s.flow, sharp: s.sharp, bleed: s.bleed }, size, bounds, round);
  const ramp = paint.ramp.slice(0, 5);
  while (ramp.length < 5) ramp.push(ramp[ramp.length - 1]);
  const u0 = {
    uTiAmt: { value: s.amount },
    uTiInv: { value: s.invert ? 1 : 0 },
    uTiLines: { value: s.lines },
    uTiN: { value: Math.max(2, Math.min(5, paint.ramp.length)) },
    uTiCol: { value: srgb(s.color) },
    // Repeat only for color by texture ("Pt"): an Input kept its ramp unrepeated before, so old flowers look the same
    uTiRepeat: { value: P === "Ti" ? 1 : paint.repeat },
    uTiShift: { value: paint.shift ?? 0 },
    uTiLevels: { value: paint.levels ?? 0 },
    uTiRamp: { value: ramp.map((h) => new THREE.Color(h)) }, // linear, before three's lighting
    uTiRampS: { value: ramp.map(srgb) }, // output sRGB, for the shader styles' final color
  };
  const u = { ...t.uniforms, ...Object.fromEntries(Object.entries(u0).map(([k, v]) => [k.replace("uTi", `u${P}`), v])) };
  // Every name carries the prefix (uTiAmt → uPtAmt, tiValue → ptValue…), so color by texture and an Input can share
  // one material.
  const p = P.toLowerCase();
  const R = (x: string) => (P === "Ti" ? x : x.replace(/Ti/g, P).replace(/\bti(?=[A-Z])/g, p));
  material.userData[P === "Ti" ? "texInTime" : "colorTexTime"] = t.time; // tickMaterials advances it (Flow)
  const head = t.fragHead + R(HEAD).replace("TI_VALUE", t.value);
  const after = (f: string, code: string) => // after the part's color (and after color by texture, if any)
    f.includes(DONE) ? f.replace(DONE, `${code}\n${DONE}`) : f.replace("#include <color_fragment>", `#include <color_fragment>\n${code}`);
  patchShader(material, `texin-${P}-${s.use}-${t.key}`, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${t.vertHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${t.vertMain}`);
    let f = shader.fragmentShader;
    f = f.includes("#include <common>") ? f.replace("#include <common>", `#include <common>\n${head}`) : head + f;
    let end = "";
    if (s.use === "color") {
      if (f.includes("#include <color_fragment>")) {
        const code = R("  diffuseColor.rgb = mix(diffuseColor.rgb, tiRampAt(uTiRamp, tiValue()), uTiAmt);");
        f = after(f, P === "Ti" ? code : `${code}\n${DONE}`);
      } else end = R("gl_FragColor.rgb = mix(gl_FragColor.rgb, tiRampAt(uTiRampS, tiValue()), uTiAmt);");
    } else if (s.use === "tone") {
      if (f.includes(LOOK_TONE)) f = f.replace(LOOK_TONE, R(`${LOOK_TONE}\n    lkC = clamp(lkC * mix(1.0, 0.15 + 1.3 * tiValue(), uTiAmt), 0.0, 1.0);`));
      else if (f.includes(HEAT_TONE)) f = f.replace(HEAT_TONE, R(`heat = mix(heat, tiValue() * 0.95, uTiAmt);\n  ${HEAT_TONE}`));
      else end = R("gl_FragColor.rgb *= mix(1.0, 0.15 + 1.2 * tiValue(), uTiAmt);");
    } else if (s.use === "lines") {
      end = R(`{
    float tiT = tiValue();
    float tiL = tiT * uTiLines;
    float tiD = abs(fract(tiL + 0.5) - 0.5) / max(fwidth(tiL), 1e-4);
    // no line where the texture is flat at 0 or 1 (it would fill the whole area)
    float tiK = smoothstep(0.0, 0.02, tiT) * smoothstep(1.0, 0.98, tiT);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uTiCol, (1.0 - smoothstep(0.9, 2.0, tiD)) * tiK * uTiAmt);
  }`);
    } else end = R("gl_FragColor.rgb += tiRampAt(uTiRampS, tiValue()) * tiValue() * uTiAmt;");
    if (end) f = f.replace(/}\s*$/, `  ${end}\n}\n`);
    shader.fragmentShader = f;
  });
}
