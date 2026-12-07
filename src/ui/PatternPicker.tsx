// Pattern picker 图案选择: ~50 patterns (scene/patterns.ts, after TSL Textures) in a grouped dropdown, with ◀ ▶ to
// step through them one by one (quick browsing in the Lab). Extra options (e.g. None, Along, Up) go first.
import { PATTERN_GROUPS, PATTERNS } from "../scene/patterns";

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
