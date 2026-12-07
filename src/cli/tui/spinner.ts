import { c } from "./tui";

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"].map((f) =>
  c.cyan(f),
);

export function createSpinner() {
  let timer: NodeJS.Timeout | null = null;
  let text = "";
  let tick = 0;

  const render = () => {
    const frame = FRAMES[tick % FRAMES.length];
    const dots = ".".repeat(Math.floor(tick / 4) % 4);
    process.stdout.write(`\r\x1b[2K${frame}  ${text}${dots}`);
    tick++;
  };

  return {
    start(msg: string) {
      text = msg.replace(/\.+$/, "");
      tick = 0;
      process.stdout.write("\x1b[?25l");
      render();
      timer = setInterval(render, 80);
    },
    message(msg: string) {
      text = msg.replace(/\.+$/, "");
    },
    clear() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      process.stdout.write("\r\x1b[2K\x1b[?25h");
    },
  };
}
