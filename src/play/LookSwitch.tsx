import { LOOKS, saveLook, useLook } from "./look";

/** The owner's own controls (look switch, links to the labs) show only when the page runs on the owner's computer, not
 *  on the published website (owner, 2026-12-13). The labs' addresses (#builder …) still open there. */
export const OWNER = import.meta.env.DEV;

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

/** The owner's labs, reachable from the player site (owner, 2026-12-09: "I must still be able to go in and out of my
 *  labs freely"). Plain hash links; every lab page has the tab bar back to the player. */
const LABS = [["#builder", "Builder"], ["#lab", "Lab"], ["#digital", "Digital"], ["#motion", "Motion"], ["#pattern", "Pattern"]] as const;
export function LabLinks({ className = "pl-labs" }: { className?: string }) {
  return (
    <nav className={className} aria-label="Labs">
      {LABS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
    </nav>
  );
}
