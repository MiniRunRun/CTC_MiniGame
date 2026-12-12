// Buds 花苞 (owner, 2026-12-12): Auto / Form, Size, Count, Wrap, Variation up front; the rest under Advanced. Every
// slider starts at what Auto works out from the plant (plant/budForm.ts), so nothing needs setting by hand.
import { useMemo } from "react";
import { Choice, More, Slider, pct } from "./controls";
import DrawPad from "./DrawPad";
import { shapesOf, type PlantSpec, type SepalSpec } from "../plant/spec";
import { classify } from "../plant/taxonomy";
import { budWidth } from "../plant/sepal";
import { BUD_FORMS, budFormFor, budSpecOf, type BudChoice, type BudForm, type BudParams } from "../plant/budForm";

const LABEL: Record<BudForm, string> = {
  orb: "Orb 球形", spindle: "Spindle 纺锤", taper: "Taper 渐尖", spiral: "Spiral 螺旋", pleated: "Pleated 褶皱",
  balloon: "Balloon 气囊", scaled: "Scaled 鳞片", droplet: "Droplet 水滴", capped: "Capped 花盖", sheath: "Sheath 佛焰苞",
  crown: "Crown 冠苞", drawn: "Draw 手绘",
};
const ADVANCED: { key: keyof BudParams; label: string; min: number; max: number; fmt?: (v: number) => string }[] = [
  { key: "elongation", label: "Elongation 修长", min: 0.5, max: 2, fmt: (v) => `×${v.toFixed(2)}` },
  { key: "inflation", label: "Inflation 饱满", min: 0, max: 1 },
  { key: "twist", label: "Twist 扭转", min: 0, max: 1 },
  { key: "fold", label: "Fold 折痕", min: 0, max: 1 },
  { key: "ribbing", label: "Ribbing 棱线", min: 0, max: 1 },
  { key: "sepalLength", label: "Sepal Length 萼片长度", min: 0, max: 1 },
  { key: "sepalSpread", label: "Sepal Spread 萼片张开", min: 0, max: 1 },
  { key: "droop", label: "Droop 下垂", min: 0, max: 1 },
  { key: "surface", label: "Surface Detail 表面细节", min: 0, max: 1 },
];

export default function BudControls({ spec, set, petalColor }: { spec: PlantSpec; set: (patch: Partial<SepalSpec>) => void; petalColor: string }) {
  const sp = spec.parts.sepals.shape;
  const classId = useMemo(() => classify(shapesOf(spec))[0].cls.id, [spec.parts, spec.architecture]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = budSpecOf(sp, spec.parts.petals.shape, spec.parts.center.shape, classId);
  const choice = (sp.budShape ?? "auto") as BudChoice;
  const auto = choice === "auto" || choice === "oval";
  const autoForm = budFormFor("auto", spec.parts.petals.shape, classId);
  const own = sp.bud ?? {};
  const setP = (k: keyof BudParams, v: number) => set({ bud: { ...own, [k]: v } });
  const changed = ADVANCED.some((a) => typeof own[a.key] === "number");
  return (
    <>
      <Choice<string>
        label="Bud Form 花苞形态"
        value={auto ? "auto" : choice}
        onChange={(v) => set({ budShape: v as BudChoice })}
        options={[{ value: "auto", label: `Auto 自动 · ${LABEL[autoForm]}` }, ...BUD_FORMS.map((f) => ({ value: f, label: LABEL[f] }))]}
      />
      {choice === "drawn" && <DrawPad width={(v) => budWidth("drawn", v, sp.drawnBud)} color={petalColor} onDraw={(drawnBud) => set({ drawnBud })} />}
      <Slider label="Size 大小" value={b.size} min={0.4} max={2} step={0.05} format={(v) => `×${v.toFixed(2)}`} onChange={(v) => setP("size", v)} />
      <Slider label="Count 花苞数量" value={sp.budCount} min={0} max={8} step={1} onChange={(budCount) => set({ budCount })} />
      <Slider label="Wrap 包裹" value={b.wrap} min={0} max={1} step={0.05} format={pct} onChange={(v) => setP("wrap", v)} />
      <Slider label="Variation 差异" value={b.variation} min={0} max={1} step={0.05} format={pct} onChange={(v) => setP("variation", v)} />
      <More id="bud-advanced" label="Advanced 高级" note={changed ? "changed 已调整" : undefined}>
        {ADVANCED.map((a) => (
          <Slider key={a.key} label={a.label} value={b[a.key]} min={a.min} max={a.max} step={0.05} format={a.fmt ?? pct} onChange={(v) => setP(a.key, v)} />
        ))}
        {sp.bud && (
          <div className="presets">
            <button type="button" className="ghost" onClick={() => set({ bud: undefined })}>
              Reset to auto 恢复自动
            </button>
          </div>
        )}
      </More>
    </>
  );
}
