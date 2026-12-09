// Aura 光晕 settings (plant/spec.ts AuraSpec). Used three ways: the Style 风格 "Aura" in Layers A / B and on every
// flower part (surface, scene/auraMaterial.ts), and the screen effect in the Builder's Effect section and the Lab's
// Screen effect section (scene/auraFx.ts). `surface` swaps Background for Scale / Light and Spread → halo shell.
import { ColorPicker, RampEditor, Slider, pct } from "./controls";
import type { AuraSpec } from "../plant/spec";

export function AuraEditor({ a, set, surface = false }: { a: AuraSpec; set: (patch: Partial<AuraSpec>) => void; surface?: boolean }) {
  return (
    <>
      <p className="hint">{surface
        ? "Red glow body (pink where it faces you), hard flat patches and dark strokes on the surface; the halo shell spills the glow past the outline. Looks best on black."
        : "Soft glow on black that spills past the outline, with hard flat patches of contrasting colors inside."}</p>
      <span className="ctl-label">1 · Glow 光晕</span>
      <RampEditor label="Glow" colors={a.glowRamp} names={["edge 边缘", "body 主体", "core 核心"]} onChange={(glowRamp) => set({ glowRamp })} />
      <Slider label={surface ? "Halo 外光晕" : "Spread 扩散"} value={a.glow} min={0} max={1} step={0.01} format={(v) => (surface && v === 0 ? "off 关" : pct(v))} onChange={(glow) => set({ glow })} />
      <Slider label="Strength 亮度" value={a.strength} min={0.3} max={2} step={0.01} format={(v) => v.toFixed(2)} onChange={(strength) => set({ strength })} />
      {surface ? (
        <Slider label="Light 光照" value={a.light ?? 0.35} min={0} max={1} step={0.01} format={pct} onChange={(light) => set({ light })} />
      ) : (
        <ColorPicker label="Background 背景" value={a.background} onChange={(background) => set({ background })} />
      )}
      <span className="ctl-label">2 · Patches 色块</span>
      <RampEditor label="Patch" colors={a.palette} names={["dark strokes 暗笔触", "2", "3", "4 brightest 最亮"]} onChange={(palette) => set({ palette })} />
      <Slider label="Amount 色块多少" value={a.cut} min={0} max={1} step={0.01} format={pct} onChange={(cut) => set({ cut })} />
      <Slider label="Dark strokes 暗笔触" value={a.dark} min={0} max={1} step={0.01} format={pct} onChange={(dark) => set({ dark })} />
      <Slider label="Levels 色阶" value={a.levels} min={2} max={6} step={1} onChange={(levels) => set({ levels })} />
      {surface && <Slider label="Scale 尺度" value={a.scale ?? 2.5} min={0.5} max={8} step={0.05} format={(v) => v.toFixed(2)} onChange={(scale) => set({ scale })} />}
      <Slider label="Melt 融化" value={a.melt} min={0} max={1} step={0.01} format={pct} onChange={(melt) => set({ melt })} />
      <Slider label="Opacity 不透明" value={a.opacity} min={0} max={1} step={0.01} format={pct} onChange={(opacity) => set({ opacity })} />
      <span className="ctl-label">3 · Finish 收尾</span>
      <Slider label="Flow 流动" value={a.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />
      <Slider label="Grain 颗粒" value={a.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
    </>
  );
}
