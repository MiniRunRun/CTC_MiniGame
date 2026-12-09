// Aura 光晕 screen effect settings (plant/spec.ts AuraSpec, scene/auraFx.ts). Shared by the Builder's Effect
// section and the Material Lab's Screen effect section.
import { ColorPicker, RampEditor, Slider, pct } from "./controls";
import type { AuraSpec } from "../plant/spec";

export function AuraEditor({ a, set }: { a: AuraSpec; set: (patch: Partial<AuraSpec>) => void }) {
  return (
    <>
      <p className="hint">Soft glow on black that spills past the outline, with hard flat patches of contrasting colors inside.</p>
      <span className="ctl-label">1 · Glow 光晕</span>
      <RampEditor label="Glow" colors={a.glowRamp} names={["edge 边缘", "body 主体", "core 核心"]} onChange={(glowRamp) => set({ glowRamp })} />
      <Slider label="Spread 扩散" value={a.glow} min={0} max={1} step={0.01} format={pct} onChange={(glow) => set({ glow })} />
      <Slider label="Strength 亮度" value={a.strength} min={0.3} max={2} step={0.01} format={(v) => v.toFixed(2)} onChange={(strength) => set({ strength })} />
      <ColorPicker label="Background 背景" value={a.background} onChange={(background) => set({ background })} />
      <span className="ctl-label">2 · Patches 色块</span>
      <RampEditor label="Patch" colors={a.palette} names={["dark strokes 暗笔触", "2", "3", "4 brightest 最亮"]} onChange={(palette) => set({ palette })} />
      <Slider label="Amount 色块多少" value={a.cut} min={0} max={1} step={0.01} format={pct} onChange={(cut) => set({ cut })} />
      <Slider label="Dark strokes 暗笔触" value={a.dark} min={0} max={1} step={0.01} format={pct} onChange={(dark) => set({ dark })} />
      <Slider label="Levels 色阶" value={a.levels} min={2} max={6} step={1} onChange={(levels) => set({ levels })} />
      <Slider label="Melt 融化" value={a.melt} min={0} max={1} step={0.01} format={pct} onChange={(melt) => set({ melt })} />
      <Slider label="Opacity 不透明" value={a.opacity} min={0} max={1} step={0.01} format={pct} onChange={(opacity) => set({ opacity })} />
      <span className="ctl-label">3 · Finish 收尾</span>
      <Slider label="Flow 流动" value={a.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />
      <Slider label="Grain 颗粒" value={a.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
    </>
  );
}
