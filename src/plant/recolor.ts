// New colors, same material (Construct → Styling Randomizer with Material or Color kept; owner, 2026-12-13). A part's colors
// do not only sit in its Color layer: patterns, layer B and most styles (Glitch, Dream, Aura, Heat…) carry their own.
// Changing the Color layer alone left those on top, so the plant looked the same.
import * as THREE from "three";
import { AURA_DEFAULT, FROST_DEFAULT, HEAT_DEFAULT, HYDRA_MATERIAL_DEFAULT, type ColorSpec, type HeatSpec, type MaterialSpec } from "./spec";
import { TSL } from "../scene/tslTextures";

const HEX = /^#[0-9a-f]{6}$/i;
const a = { h: 0, s: 0, l: 0 }, b = { h: 0, s: 0, l: 0 };

/** Hue and strength of `to`, as light or dark as `old`, so a highlight stays a highlight and a shadow a shadow. Near-black
 *  and near-white are pulled in: otherwise a black-and-white texture would stay black and white. */
function tint(old: string, to: string): string {
  new THREE.Color(old).getHSL(a, THREE.SRGBColorSpace);
  new THREE.Color(to).getHSL(b, THREE.SRGBColorSpace);
  return "#" + new THREE.Color().setHSL(b.h, b.s, Math.min(0.76, Math.max(0.26, a.l)), THREE.SRGBColorSpace).getHexString();
}

/** The same thing with every color in it taken from the ramp, one after the other. */
export function recolor<T>(value: T, ramp: string[]): T {
  let i = 0;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return HEX.test(v) ? tint(v, ramp[i++ % ramp.length]) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

const HEATS: HeatSpec["palette"][] = ["solarize", "thermal", "solar", "acid"];

/** A material in the colors of a ramp: style, texture, shine and effects stay as they are. */
export function recolorMaterial(m: MaterialSpec, ramp: string[]): MaterialSpec {
  const tsl = TSL[m.pattern.type as keyof typeof TSL];
  const last = ramp[ramp.length - 1];
  const out = recolor({
    ...m,
    // a style or texture that still has its built-in colors gets them written out, so they can change too
    aura: m.type === "aura" ? (m.aura ?? AURA_DEFAULT) : m.aura,
    frost: m.type === "frost" ? (m.frost ?? FROST_DEFAULT) : m.frost,
    hydra: m.type === "hydra" ? (m.hydra ?? HYDRA_MATERIAL_DEFAULT) : m.hydra,
    pattern: tsl?.colors.length ? { ...m.pattern, colors: { ...m.pattern.colors, [m.pattern.type]: m.pattern.colors?.[m.pattern.type] ?? tsl.colors.map((c) => c.value) } } : m.pattern,
  }, ramp);
  const heat = m.heat ?? HEAT_DEFAULT;
  return {
    ...out,
    pattern: { ...out.pattern, color: last },
    // these two bring fixed colors of their own
    heat: m.type === "heat" ? { ...(out.heat ?? heat), palette: HEATS[(HEATS.indexOf(heat.palette) + 1 + Math.floor(Math.random() * 3)) % 4], shift: Math.random() } : out.heat,
    mapColors: "own",
    saturation: (m.saturation ?? 1) < 0.3 ? 1 : m.saturation, // greyed out: no new color would show
  };
}

/** New ramp, same distribution. A picture has its own colors, so it gives way to the ramp. */
export const recolorLayer = (c: ColorSpec, ramp: string[]): ColorSpec => ({ ...c, ramp, by: c.by === "image" ? "along" : c.by });
