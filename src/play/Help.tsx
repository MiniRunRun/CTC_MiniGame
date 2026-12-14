// "?": shows the tips again (Guide.tsx). A notch of its own on the white frame, on every screen that has tips (owner,
// 2026-12-14: out of the menu, like Construct's). Its place on each screen: haze.css.
import { usePlay } from "./playStore";

export function Help() {
  return <button type="button" className="pl-help" aria-label="Tips" title="Show tips again" onClick={() => usePlay.setState({ seen: {} })}>?</button>;
}
