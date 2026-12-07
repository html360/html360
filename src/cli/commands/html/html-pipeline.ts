import { AddressInfo } from "node:net";
import { runServer } from "../../server/server";
import { c, doneSymbol, html360, p, tail } from "../../tui/tui";
import { resolveRootDir } from "../../utils/resolve-root-dir";
import { readConfig } from "../configure/configure";
import { buildHtml } from "./html-builder";
import { HtmlOptions } from "./html-options";
import { formatDir } from "../../tui/format-dir";
import { Config } from "../../types/config";

export async function runHtmlPipeline(
  rawPaths: string[], options: HtmlOptions
): Promise<void> {
  try {
    p.intro(html360);

    const config = readConfig();

    await buildHtml(rawPaths, options, config);

    if (config.useServer) {
      await runHtmlServer(rawPaths, config);
    }

    tail();

  } catch (error) {
    p.log.message();
    throw error;
  }
}

async function runHtmlServer(
  rawPaths: string[], config: Config
): Promise<void> {
  const rootDir = await resolveRootDir(rawPaths);

  await runServer({
    rootDir,
    config,
    onEvent(event) {
      switch (event.type) {
        case "ready":
          p.log.message("Server running", { symbol: doneSymbol });
          p.log.message(
            [
              `${c.dim("Dir:")} ${formatDir(event.rootDir)}`,
              `${c.dim("URL:")} http://localhost:${event.port}`,
              `${c.dim("Press Ctrl+C to stop")}`,
            ],
            { spacing: 0 },
          );
          break;

        case "save":
          p.log.step(`${c.green("Saved:")} ${event.file}`);
          break;

        case "error":
          p.log.error(event.message);
          break;
      }
    },
  });
}