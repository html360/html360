import { c, p } from "./tui";

export function createSpinner() {
  return p.spinner({
    frames: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"].map((f) =>
      c.cyan(f),
    ),
    delay: 80,
  });
}
