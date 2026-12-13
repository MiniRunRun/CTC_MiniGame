import { useTitleFont } from "./titleFont";
import { Title2 } from "./Title2";

export function TitleScreen() {
  const font = useTitleFont();
  return font ? <Title2 font={font} /> : null;
}
