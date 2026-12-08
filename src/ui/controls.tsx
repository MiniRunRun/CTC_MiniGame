// Reusable panel controls: slider, option buttons, color picker, color ramp, and the "More 更多" fold.
import { useState, type ReactNode } from "react";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** How to show the value, e.g. meters → "45 cm". Defaults to the plain number. */
  format?: (v: number) => string;
}

export function Slider({ label, value, min, max, step, onChange, format }: SliderProps) {
  return (
    <label className="ctl">
      <span className="ctl-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="ctl-value">{format ? format(value) : value}</span>
    </label>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}

export function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div className="ctl">
      <span className="ctl-label">{label}</span>
      <div className="choice" role="radiogroup" aria-label={label} data-n={options.length}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={o.value === value ? "on" : ""}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="ctl">
      <span className="ctl-label">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="ctl-value">{value}</span>
    </label>
  );
}

/**
 * Color ramp editor: a preview strip plus one color picker per stop. Used for every ramp/palette in the panel
 * (Dream material, screen Effect, piece palettes). `names` labels the stops (defaults to 1, 2, 3…).
 */
export function RampEditor({ label, colors, names, onChange }: {
  label: string;
  colors: string[];
  names?: string[];
  onChange: (colors: string[]) => void;
}) {
  return (
    <>
      <div className="ramp-preview" title={label} style={{ background: `linear-gradient(90deg, ${colors.join(", ")})` }} />
      {colors.map((c, i) => (
        <ColorPicker
          key={i}
          label={`${label} ${names?.[i] ?? i + 1}`}
          value={c}
          onChange={(v) => onChange(colors.map((x, k) => (k === i ? v : x)))}
        />
      ))}
    </>
  );
}

// Value formatters
export const cm = (m: number) => `${Math.round(m * 100)} cm`;
export const mm = (m: number) => `${(m * 1000).toFixed(m < 0.01 ? 1 : 0)} mm`;
export const deg = (d: number) => `${Math.round(d)}°`;
export const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * More 更多: a fold for the less-used settings of a group (docs/LAB_UI_RESEARCH.md, Core vs More). Closed by
 * default; open/closed is remembered per `id` on this browser (shared by every part that uses the same id).
 * `note` says when something inside is already changed, so a closed fold never hides a setting that is on.
 */
export function More({ id, label = "More 更多", note, children }: { id: string; label?: string; note?: string; children: ReactNode }) {
  const key = `panel-more:${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  return (
    <details
      className="more"
      open={open}
      onToggle={(e) => {
        const o = e.currentTarget.open;
        setOpen(o);
        try {
          localStorage.setItem(key, o ? "1" : "0");
        } catch {
          // storage blocked: just don't remember
        }
      }}
    >
      <summary>
        {label}
        {note && <span className="dim"> · {note}</span>}
      </summary>
      <div className="more-body">{children}</div>
    </details>
  );
}

/** "n changed 已调" for a More fold's note, or nothing when all are at their default. */
export const changed = (n: number) => (n > 0 ? `${n} changed 已调` : undefined);
