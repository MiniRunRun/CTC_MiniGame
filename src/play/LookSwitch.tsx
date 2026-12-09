import { LOOKS, saveLook, useLook } from "./look";

/** Flat / Glass / Gloss: the player site's look, switchable on every screen (owner, 2026-12-09). Saved in this browser. */
export function LookSwitch({ className = "pl-look" }: { className?: string }) {
  const look = useLook();
  return (
    <div className={className} role="radiogroup" aria-label="Look">
      {LOOKS.map((l) => (
        <button key={l.value} type="button" role="radio" aria-checked={look === l.value} className={look === l.value ? "on" : ""} onClick={() => saveLook(l.value)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
