// On small screens: puts the panels away and brings them back. A notch on the white frame like "?" (Help.tsx).
import { useSmall } from "./small";

export function SmallFold() {
  const small = useSmall((s) => s.small), panels = useSmall((s) => s.panels);
  return small ? <button type="button" className="pl-fold" aria-pressed={!panels} onClick={() => useSmall.setState({ panels: !panels })}>{panels ? "Hide" : "Panels"}</button> : null;
}
