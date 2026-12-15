// "?": shows the tips again (Guide.tsx). A notch of its own on the white frame, on every screen that has tips (owner,
// 2026-12-14: out of the menu, like Construct's). Its place on each screen: haze.css. On a small screen it is one of the menu's
// bubbles instead (owner, 2026-12-14: "move the ? into the menu"): `HelpItem`, and the notch is not shown (haze.css).
import { usePlay } from "./playStore";

/** The menu's "?" (a menu shows it only on a small screen: `useSmall`, since every child of the menu is a bubble). */
export const HelpItem = () => <button type="button" aria-label="Tips" title="Show tips again" onClick={() => usePlay.setState({ seen: {} })}>?</button>;

export function Help() {
  return <button type="button" className="pl-help" aria-label="Tips" title="Show tips again" onClick={() => usePlay.setState({ seen: {} })}>?</button>;
}
