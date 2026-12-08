import c from "ansi-colors";
import * as p from "@clack/prompts";
import { tui } from "../../terminal/tui/tui";
import { fmt } from "../../terminal/fmt/fmt";

export async function test() {

  tui.intro();

  const s = p.spinner({
    frames: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"].map((f) =>
      // c.gray(f),
      c.cyan(f),
      // f,
    ),
    delay: 80,
  });

  s.start("Building");
  for (let i = 1; i <= 7; i++) {
    s.message(`Building ${i}/7 files`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  s.clear();
  p.log.message(("Build completed"), { spacing: 0, symbol: fmt.doneSymbol });
  p.log.message(
    [
      `${c.dim("Files:")}   ${"7/7"}`,
      `${c.dim("Time:")}    ${"0:10"}`,
      `${c.dim("Threads:")} ${"1"}`,
      `${c.dim("Max RAM:")} ${"393 MB"}`,
    ],
    {
      spacing: 0,
    },
  );

  p.log.message(('Server running'), { symbol: fmt.doneSymbol });
  p.log.message(c.dim("URL: http://localhost:3000"), { spacing: 0 })
  p.log.message(c.dim("Press Ctrl+C to stop"), { spacing: 0 })

  // const log = p.taskLog({
  //   title: 'Server running',
  //   spacing: 0,
  // });
  // log.message('URL: http://localhost:3000');
  // log.message('Press Ctrl+C to stop');
  // log.message('');
  // await new Promise(x => setTimeout(x, 1000));
  // log.message('1');
  // await new Promise(x => setTimeout(x, 1000));
  // log.message('2');
  // await new Promise(x => setTimeout(x, 1000));
  // log.message('3');
  // await new Promise(x => setTimeout(x, 1000));


  // p.log.message("", { symbol: c.gray("└"), spacing: 0 })
  // p.outro(undefined, { });
  // tail();
  p.outro("Server stopped")


  p.intro();

  p.log.error(("Build failed"));
  // p.log.message("Build failed");
  p.log.message(
    [
      `${c.dim("Files:")}   ${"2/7"}`,
      `${c.dim("Time:")}    ${"0:10"}`,
      `${c.dim("Threads:")} ${"1"}`,
      `${c.dim("Max RAM:")} ${"393 MB"}`,
    ],
    {
      spacing: 0,
    },
  );

  // tail();
  // p.log.error('Faild with 5 errors')
  p.log.message()
  console.error(new Error("Global super error"))

}