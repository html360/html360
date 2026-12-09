import c from "ansi-colors";
import * as p from "@clack/prompts";
import { getMaxRamMB, getThreadCount } from "../../utils/utils";
import { fmt } from "../fmt/fmt";
import { spinner } from "./spinner";

type Stats = {
  start: number;
  count: number;
  total: number;
}

export function useBuildHtmlTui(initialTotal: number) {
  const start = performance.now();
  let processed = 0;
  let failed = 0;
  let total = initialTotal;

  const s = spinner();
  p.log.message();
  s.start(progress(processed, total));

  return {
    setTotal(newTotal: number) {
      total = newTotal;
      s.message(progress(processed, total));
    },

    tick(success: boolean) {
      processed++;
      if (!success) failed++;
      s.message(progress(processed, total));
    },

    complete() {
      s.clear();
      printResult(true, { start, count: processed - failed, total });
    },

    fail() {
      s.clear();
      printResult(false, { start, count: processed - failed, total });
    },
  };
}

const progress = (n: number, total: number) => `Building ${n}/${total} files`;

const printResult = (success: boolean, { start, count, total }: Stats) => {
  if (success) {
    p.log.message("Build completed", { spacing: 0, symbol: fmt.doneSymbol });
  } else {
    p.log.error("Build failed", { spacing: 0 });
  }

  p.log.message(
    [
      `${c.dim("Files:")}   ${count}/${total}`,
      `${c.dim("Time:")}    ${fmt.time(performance.now() - start)}`,
      `${c.dim("Threads:")} ${getThreadCount(total)}`,
      `${c.dim("Max RAM:")} ${getMaxRamMB().toFixed(0)} MB`,
    ],
    {
      spacing: 0,
    },
  );
}

