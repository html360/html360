import c from "ansi-colors";
import * as p from "@clack/prompts";
import { fmt } from "../fmt/fmt";

export function serverReady(rootDir: string, url: string) {
  p.log.message("Server running", { symbol: fmt.doneSymbol });
  p.log.message(
    [
      `${c.dim("Dir:")} ${fmt.dir(rootDir)}`,
      `${c.dim("URL:")} ${url}`,
      `${c.dim("Press Ctrl+C to stop")}`,
    ],
    { spacing: 0 },
  );
};
