// Growing State 生长状态 panels (plant/growth.ts): the plant-level Growth section (day slider, play, timing) and the
// per-part "Growing State" category that shows the timing fields that part follows. Editing any timing copies the
// plant class's timing first and switches Auto off; "Back to auto" returns to the class defaults.
import { useEffect, useMemo, useState } from "react";
import { usePlant } from "../state/store";
import { shapesOf, type GrowthTiming, type PartName } from "../plant/spec";
import { CLASS_BY_ID } from "../plant/taxonomy";
import { STAGES, TIMING_FIELDS, cycleDays, stageOf, timingOf } from "../plant/growth";
import { HABIT_FIELDS, PETAL_ORDERS, habitOf, type FlowerHabit } from "../plant/habit";
import { Choice, Slider } from "./controls";

const days = (v: number) => (v < 10 ? `${v.toFixed(1)} d` : `${Math.round(v)} d`);

/** The timing in use (class default or edited) and a setter that turns Auto off. */
function useTiming() {
  const spec = usePlant((s) => s.spec);
  const update = usePlant((s) => s.update);
  const { timing, classId } = useMemo(() => timingOf(spec.growth, shapesOf(spec)), [spec]);
  const set = (patch: Partial<GrowthTiming>) => update("growth", { auto: false, timing: { ...timing, ...patch } });
  return { timing, classId, set, auto: spec.growth.auto };
}

function TimingSliders({ keys }: { keys: (keyof GrowthTiming)[] }) {
  const { timing, set } = useTiming();
  return (
    <>
      {TIMING_FIELDS.filter((f) => keys.includes(f.key)).map((f) => (
        <Slider
          key={f.key}
          label={`${f.en} ${f.zh}`}
          value={timing[f.key] as number}
          min={f.key === "open" ? 0.1 : 1}
          max={f.max}
          step={f.key === "open" ? 0.1 : 1}
          format={days}
          onChange={(v) => set({ [f.key]: v })}
        />
      ))}
    </>
  );
}

/** Flowering habit 开花习性 (plant/habit.ts): the plant family's own, until edited. */
function HabitControls() {
  const spec = usePlant((s) => s.spec);
  const update = usePlant((s) => s.update);
  const { classId } = useMemo(() => timingOf(spec.growth, shapesOf(spec)), [spec]);
  const habit = habitOf(spec.growth.habit, classId);
  const cls = CLASS_BY_ID[classId];
  const edited = !!spec.growth.habit;
  const set = (patch: Partial<FlowerHabit>) => update("growth", { habit: { ...habit, ...patch } });
  return (
    <details className="category">
      <summary>
        Flowering habit 开花习性 <span className="zh">{edited ? "edited 已调整" : `auto · ${cls.zh} ${cls.en}`}</span>
      </summary>
      <div className="category-body">
        <p className="hint">How each flower opens and ends. Full bloom stays as designed. 每朵花怎么开、怎么谢;盛开时仍是设计的样子.</p>
        {edited && (
          <button type="button" className="ghost" onClick={() => update("growth", { habit: undefined })}>
            Back to auto 恢复自动 ({cls.zh})
          </button>
        )}
        <Choice label="Petals open 花瓣开放顺序" value={habit.order} options={PETAL_ORDERS} onChange={(order) => set({ order })} />
        {HABIT_FIELDS.map((f) => (
          <Slider
            key={f.key}
            label={`${f.en} ${f.zh}`}
            value={habit[f.key]}
            min={f.min}
            max={f.max}
            step={f.step}
            format={(v) => (f.key === "turn" ? `${Math.round(v)}°` : v.toFixed(2))}
            onChange={(v) => set({ [f.key]: v })}
          />
        ))}
      </div>
    </details>
  );
}

/** Section "Growth 生长": watch the plant grow from seed to death. */
export function GrowthControls() {
  const g = usePlant((s) => s.spec.growth);
  const update = usePlant((s) => s.update);
  const { timing, classId, auto } = useTiming();
  const cycle = cycleDays(timing);
  const [playing, setPlaying] = useState(false);

  // Play: every animation frame (smooth, like a time-lapse), the whole life in `speed` seconds whatever the plant's
  // cycle length (a 140-day daisy and a 2700-day tree both take the same time), stopping at death.
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); // a stalled frame doesn't jump the plant ahead
      last = now;
      const s = usePlant.getState();
      const gr = s.spec.growth;
      const next = gr.day + (cycle / Math.max(1, gr.speed)) * dt;
      s.update("growth", { on: true, day: Math.min(cycle, next) });
      if (next >= cycle) setPlaying(false);
      else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, cycle]);

  const stage = STAGES[stageOf(timing, g.day)];
  const cls = CLASS_BY_ID[classId];
  return (
    <>
      <Choice
        label="Show 显示"
        value={g.on ? "on" : "off"}
        options={[
          { value: "off", label: "Finished 成株" },
          { value: "on", label: "Growing 生长中" },
        ]}
        onChange={(v) => {
          update("growth", { on: v === "on" });
          if (v === "off") setPlaying(false);
        }}
      />
      {g.on && (
        <>
          <Slider label={`Day 第几天 · ${stage.en} ${stage.zh}`} value={Math.min(g.day, cycle)} min={0} max={cycle} step={cycle > 400 ? 1 : 0.1} format={days} onChange={(day) => update("growth", { day })} />
          <div className="presets">
            <button
              type="button"
              className={playing ? "ghost active" : "ghost"}
              onClick={() => {
                if (!playing && g.day >= cycle) update("growth", { day: 0 });
                setPlaying(!playing);
              }}
            >
              {playing ? "❚❚ Pause 暂停" : "▶ Play 播放"}
            </button>
            <button type="button" className="ghost" onClick={() => update("growth", { day: 0 })}>⟲ Sow again 重新播种</button>
          </div>
          <Slider label="Whole life in 一生用时 (seconds 秒)" value={g.speed} min={5} max={120} step={1} format={(v) => `${v} s`} onChange={(speed) => update("growth", { speed })} />
          <Choice
            label="Soil 土壤"
            value={g.underground ? "see" : "solid"}
            options={[
              { value: "see", label: "See-through 看见根 " },
              { value: "solid", label: "Solid 不透明" },
            ]}
            onChange={(v) => update("growth", { underground: v === "see" })}
          />
          <Choice
            label="Death 死亡方式"
            value={g.death ?? "scatter"}
            options={[
              { value: "wither", label: "Wither 枯萎" },
              { value: "scatter", label: "Scatter 飘散" },
            ]}
            onChange={(death) => update("growth", { death })}
          />
          {g.death === "scatter" && <p className="hint">It yellows while its petals blow away on the wind, then dissolves standing upright.</p>}
        </>
      )}
      <details className="category">
        <summary>
          Timing 时间 <span className="zh">{auto ? `auto · ${cls.zh} ${cls.en}` : "edited 已调整"} · {Math.round(cycle)} d</span>
        </summary>
        <div className="category-body">
          {!auto && (
            <button type="button" className="ghost" onClick={() => update("growth", { auto: true })}>
              Back to auto 恢复自动 ({cls.zh})
            </button>
          )}
          <TimingSliders keys={TIMING_FIELDS.map((f) => f.key)} />
        </div>
      </details>
      <HabitControls />
    </>
  );
}

const PART_TIMING: Record<PartName, (keyof GrowthTiming)[]> = {
  stem: ["germinate", "internode", "vegetative", "life", "decline"],
  leaves: ["leaf"],
  petals: ["bud", "open", "bloom", "flowering"],
  center: [],
  sepals: ["bud"],
  fruit: ["fruit"],
};

/** A part's "Growing State" category: the timing fields it follows (shared with the Growth section). */
export function PartGrowth({ part }: { part: PartName }) {
  const keys = PART_TIMING[part];
  return (
    <>
      <p className="hint">
        {part === "center"
          ? "Grows and fades with its flower (petal timing). 跟随花朵(花瓣时间)."
          : "Shared with 00b Growth. Editing turns Auto off. 与生长区共用,调整后不再自动."}
      </p>
      {keys.length > 0 && <TimingSliders keys={keys} />}
    </>
  );
}
