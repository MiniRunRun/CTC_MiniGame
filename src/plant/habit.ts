// Flowering habit 开花习性 (docs/GROWTH_RESEARCH.md §11): how one flower of each plant family opens and ends, next to
// CLASS_TIMING (how long it takes). Where the flowers sit and which opens first along the stem is already decided by
// the plant's shape (spike bottom-up, umbel outside-in, layout.ts); this is about the single flower:
//   bud      how the petals sit in the bud: edges cupped in, tips hooked over the center, twisted like a pinwheel
//            (convolute / plicate aestivation), the whole bud turned (orchids twist 180° as they open)
//   order    which petals open first, and how spread out in time
//   opening  how long it stays cup-shaped before spreading, how hard the tips flick back as it opens (lilies reflex)
//   end      whether the petals drop (rose) or dry on the flower (daisy)
// At full bloom every flower is exactly as designed — the habit only changes the way there and the way out.
// Values are estimates from common botanical descriptions (van Doorn & van Meeteren 2003 on flower opening, family
// descriptions); calibrate with the owner's time-lapse videos. Pure data, no three.js.
import type { ClassId } from "./taxonomy";

export type PetalOrder = "together" | "outer" | "inner" | "spiral" | "random";

export interface FlowerHabit {
  order: PetalOrder; // which petals open first
  stagger: number; // 0 all at once → 1 the last petal starts when the first is open
  cup: number; // bud: petal edges curled in (1 = default)
  hook: number; // bud: tips bent in over the center (1 = default)
  twist: number; // bud: petals rolled about their length, pinwheel-like (0 – 1, 1 ≈ 70°)
  turn: number; // degrees the whole flower turns about its axis while opening (orchid resupination 180)
  cupHold: number; // 0 spreads evenly → 1 stays cup-shaped long and spreads last
  reflex: number; // tips flick back past open as it opens (1 = default, 0 none, 3 lily)
  drop: number; // 0 petals dry on the flower → 1 petals fall
  roll?: number; // bud: petals rolled across their width into a tube, unrolling as they open (calla, 0 – 1)
  pleat?: number; // bud: petals pleated across their width, smoothing out as they open (datura, 0 – 1)
}

const H = (order: PetalOrder, stagger: number, cup: number, hook: number, twist: number, turn: number, cupHold: number, reflex: number, drop: number): FlowerHabit =>
  ({ order, stagger, cup, hook, twist, turn, cupHold, reflex, drop });

export const DEFAULT_HABIT: FlowerHabit = H("random", 0.15, 1, 1, 0, 0, 0, 1, 0.8);

export const CLASS_HABIT: Record<ClassId, FlowerHabit> = {
  // Daisy / sunflower: ray florets stand upright in the bud and unfold outer ring first; the head dries on the stalk.
  asteraceae: H("outer", 0.5, 0.6, 0.4, 0, 0, 0, 0.6, 0.15),
  // Rose: imbricate spiral bud, outer petals peel back first, a long cup stage; petals fall.
  rosaceae: H("outer", 0.75, 1.3, 1.2, 0.35, 0, 0.7, 0.4, 1),
  // Lily / tulip: tepals split open together and curl back hard (lily); petals drop.
  liliaceae: H("together", 0.15, 1, 0.8, 0, 0, 0.25, 3, 0.85),
  // Pepper / tomato / potato: plicate (pleated, folded) bud that twists open, star-shaped, lobes reflex a little.
  solanaceae: H("together", 0.1, 0.6, 1.3, 0.6, 0, 0, 1.6, 0.6),
  // Zucchini / cucumber: convolute twisted bud, opens for one morning as a bell, then shrivels shut on the fruit.
  cucurbitaceae: H("together", 0.1, 0.8, 1.2, 0.7, 0, 0.45, 0.8, 0.1),
  // Lavender / mint: small two-lipped tubes, florets out of step, the tube keeps its cup.
  lamiaceae: H("random", 0.35, 0.8, 0.8, 0, 0, 0.6, 0.6, 0.9),
  // Kale / rape: four petals in a cross, slight twist in the bud; petals fall quickly.
  brassicaceae: H("together", 0.2, 0.7, 0.8, 0.3, 0, 0.1, 0.8, 1),
  // Phalaenopsis: the bud turns upside down (resupination) as it opens; petals wilt on the flower.
  orchidaceae: H("random", 0.2, 0.8, 0.6, 0, 180, 0, 0.6, 0.3),
  // Cactus: many tepals, outer ones open first, a long cup; the dried flower stays on the fruit.
  cactaceae: H("outer", 0.6, 1, 0.7, 0.3, 0, 0.5, 0.8, 0.1),
  // Echeveria / sedum: small star flowers, a little twist, dry on the stalk.
  crassulaceae: H("together", 0.2, 0.8, 0.6, 0.2, 0, 0.2, 0.6, 0.2),
  // Calla / monstera: the spathe is rolled tight and unfurls slowly, never flicks back.
  araceae: H("together", 0, 1.6, 0.3, 1, 0, 0.8, 0, 0.1),
  // Grasses: no showy petals; florets open briefly, little motion.
  poaceae: H("random", 0.3, 0.5, 0.4, 0, 0, 0, 0.2, 0.1),
  // Ferns don't flower; neutral values in case petals are added.
  ferns: DEFAULT_HABIT,
  // Snake plant / agave / asparagus: tubular tepals that open together and curl back at the tips.
  asparagaceae: H("outer", 0.3, 0.8, 0.7, 0.2, 0, 0.2, 1.8, 0.5),
  // Avocado / laurel: tiny flowers in step, open flat, drop.
  lauraceae: H("together", 0.2, 0.7, 0.6, 0, 0, 0, 0.6, 0.9),
  // Fig / mulberry / jackfruit: tiny flowers, barely open.
  moraceae: H("together", 0.1, 0.6, 0.5, 0, 0, 0.3, 0.2, 0.5),
  // Palms: small flowers on a big spike, open in step, drop.
  arecaceae: H("together", 0.2, 0.7, 0.6, 0.2, 0, 0, 0.6, 0.9),
  // Banana: the bracts lift one by one off rows of small flowers, then drop.
  musaceae: H("outer", 0.5, 0.8, 0.6, 0, 0, 0.3, 0.4, 0.8),
  // Bird of paradise: the orange tepals rise one after another out of the boat-shaped spathe and last for weeks.
  strelitziaceae: H("random", 0.6, 1, 0.4, 0, 0, 0.5, 0.3, 0.2),
  // Cycads have cones, not flowers; tree ferns neither.
  cycadaceae: DEFAULT_HABIT,
  cyatheaceae: DEFAULT_HABIT,
};

/** The habit in use: the plant class's, unless it was edited (growth.habit). */
export function habitOf(edited: FlowerHabit | undefined, classId: ClassId): FlowerHabit {
  return edited ?? CLASS_HABIT[classId] ?? DEFAULT_HABIT;
}

/** Slider fields for the panel. */
export const HABIT_FIELDS: { key: Exclude<keyof FlowerHabit, "order" | "roll" | "pleat">; en: string; zh: string; min: number; max: number; step: number }[] = [
  { key: "stagger", en: "Petals out of step", zh: "花瓣错开", min: 0, max: 1, step: 0.05 },
  { key: "cup", en: "Bud: edges cupped", zh: "花蕾：边缘内卷", min: 0, max: 2, step: 0.05 },
  { key: "hook", en: "Bud: tips hooked in", zh: "花蕾：尖端内弯", min: 0, max: 2, step: 0.05 },
  { key: "twist", en: "Bud: twisted", zh: "花蕾：扭转", min: 0, max: 1, step: 0.05 },
  { key: "turn", en: "Flower turns while opening", zh: "开放时整朵转向", min: 0, max: 180, step: 5 },
  { key: "cupHold", en: "Stays cup-shaped", zh: "保持杯状", min: 0, max: 1, step: 0.05 },
  { key: "reflex", en: "Tips flick back", zh: "尖端反卷", min: 0, max: 3, step: 0.05 },
  { key: "drop", en: "Petals fall (vs dry on)", zh: "花瓣掉落(或留在花上干枯)", min: 0, max: 1, step: 0.05 },
];

export const PETAL_ORDERS: { value: PetalOrder; label: string }[] = [
  { value: "together", label: "Together 同时" },
  { value: "outer", label: "Outer first 外先" },
  { value: "inner", label: "Inner first 内先" },
  { value: "spiral", label: "Spiral 螺旋" },
  { value: "random", label: "Random 随机" },
];
