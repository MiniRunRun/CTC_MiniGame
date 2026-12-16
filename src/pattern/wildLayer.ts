// Variation → Wild is the Lab's Random again (owner, 2026-12-15: "put the randomizer of the Styling before the change, like the
// Lab's, back as Wild"). Before the parametric pattern, Construct's Styling Randomizer made a texture up on the spot with
// labStore randomLook: any of the 16 styles (Natural, Pearl, Dream, Glitch, Frost, Aura, Halftone, Retro 3D, Airbrush …),
// fresh palettes, often a pattern, and (6 in 10) a second layer B with its own style and colors over a random mask. Wild
// now does exactly that: on the whole plant one look for every part, with Mix parts a different one on each.
import { randomLook, STARTERS, useLab, type Recipe } from "../lab/labStore";
import type { ColorSpec, MaterialSpec, MixSpec, PartName } from "../plant/spec";
import { rampFrom } from "../play/patternStyle";

export interface WildLook { a: { color: ColorSpec; material: MaterialSpec }; mix: MixSpec; /** a made look's name (Medium) */ name?: string }

/** A new Wild look, made as the Lab's Random makes one. */
export function wildLook(part: PartName): WildLook {
  const { mix, color, material } = randomLook(part);
  return { a: { color, material: { ...material, field: undefined, simple: undefined } }, mix };
}

/** Medium's made looks (owner, 2026-12-16: "can the styles from before show up in Medium"): one of the Lab's starters
 *  (Frosted tubes, Pearl Spots, Hazy Clouds, Thermal, Chrome…) or the owner's own saved recipes, as it was made. */
export function madeLook(): WildLook {
  const all = [...STARTERS, ...useLab.getState().recipes], r = all[Math.floor(Math.random() * all.length)];
  return { a: { color: r.a.color, material: { ...r.a.material, field: undefined, simple: undefined } }, mix: r.mix, name: r.name };
}

/** The look on one part. Keep Color: the part's own colors take the place of the new palettes. */
export function lookFor(w: WildLook, own?: string): WildLook {
  if (!own) return w;
  const ramp = rampFrom(own), b = [...ramp].reverse();
  return {
    a: { color: { ...w.a.color, ramp }, material: { ...w.a.material, pattern: { ...w.a.material.pattern, color: ramp[ramp.length - 1] } } },
    mix: { ...w.mix, color: { ...w.mix.color, ramp: b }, material: { ...w.mix.material, pattern: { ...w.mix.material.pattern, color: b[0] } } },
  };
}

export const recipeOfLook = (w: WildLook): Recipe => ({ name: w.name ?? "Wild", a: w.a, mix: w.mix });
