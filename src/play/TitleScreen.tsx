import { useTitleFont } from "./titleFont";
import { useWait } from "./hold";
import { Title2 } from "./Title2";

export function TitleScreen() {
  const font = useTitleFont();
  useWait(!font);
  return font ? <Title2 font={font} /> : null;
}
