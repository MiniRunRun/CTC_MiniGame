// Pattern picker 图案选择: ~50 patterns (scene/patterns.ts, after TSL Textures) in a grouped dropdown, with ◀ ▶ to
// step through them one by one (quick browsing in the Lab). Extra options (e.g. None, Along, Up) go first.
import { PATTERN_GROUPS, PATTERNS } from "../scene/patterns";
import { TSL, tslValues } from "../scene/tslTextures";
import { ColorPicker, Slider } from "./controls";

export function PatternPicker<T extends string>({ label, value, onChange, extra = [] }: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  extra?: { value: T; label: string }[];
}) {
  const all = [...extra.map((e) => e.value), ...PATTERNS.map((p) => p.value as string as T)];
  const i = Math.max(0, all.indexOf(value));
  const step = (d: number) => onChange(all[(i + d + all.length) % all.length]);
  return (
    <div className="ctl">
      <span className="ctl-label">{label} <span className="dim">{i + 1}/{all.length}</span></span>
      <div className="pattern-picker">
        <button type="button" className="ghost" onClick={() => step(-1)} aria-label="previous">◀</button>
        <select value={value} onChange={(e) => onChange(e.target.value as T)}>
          {extra.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
          {PATTERN_GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {PATTERNS.filter((p) => p.group === g).map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </optgroup>
          ))}
        </select>
        <button type="button" className="ghost" onClick={() => step(1)} aria-label="next">▶</button>
      </div>
    </div>
  );
}

/** A TSL Texture's own sliders (and colors, unless `noColors`), stored per pattern name. */
export function TslControls({ type, params, colors, setParams, setColors, noColors }: {
  type: string;
  params?: Record<string, number[]>;
  colors?: Record<string, string[]>;
  setParams: (next: Record<string, number[]>) => void;
  setColors?: (next: Record<string, string[]>) => void;
  noColors?: boolean;
}) {
  const def = TSL[type];
  const v = tslValues(type, params, colors);
  if (!def || !v) return null;
  return (
    <div className="tsl-controls">
      {def.params.map((q, i) => (
        <Slider
          key={q.key}
          label={q.label}
          value={v.params[i]}
          min={q.min}
          max={q.max}
          step={q.step ?? (q.max - q.min) / 100}
          format={(x) => (Math.abs(q.max - q.min) >= 20 ? x.toFixed(0) : x.toFixed(2))}
          onChange={(x) => setParams({ ...(params ?? {}), [type]: v.params.map((o, j) => (j === i ? x : o)) })}
        />
      ))}
      {!noColors && setColors && def.colors.map((q, i) => (
        <ColorPicker
          key={q.key}
          label={q.label}
          value={v.colors[i]}
          onChange={(x) => setColors({ ...(colors ?? {}), [type]: v.colors.map((o, j) => (j === i ? x : o)) })}
        />
      ))}
      <div className="presets">
        <button type="button" className="ghost" onClick={() => {
          const p2 = { ...(params ?? {}) }; delete p2[type]; setParams(p2);
          if (setColors && !noColors) { const c2 = { ...(colors ?? {}) }; delete c2[type]; setColors(c2); }
        }}>Defaults 恢复默认</button>
      </div>
      {def.height && <p className="hint">This texture is a surface height (like the original's normal map): use Bump 凹凸. It keeps the part's own color.</p>}
      {def.time && <p className="hint">Moves on its own over time (Speed), like the original.</p>}
    </div>
  );
}
