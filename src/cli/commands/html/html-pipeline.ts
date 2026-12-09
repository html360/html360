import open from "open";
import { runServer } from "../../server/server";
import { tui } from "../../terminal/tui/tui";
import { resolveRootDir } from "../../utils/resolve-root-dir";
import { readConfig } from "../configure/configure";
import { buildHtml } from "./html-builder";
import { HtmlOptions } from "./html-options";
import { Config } from "../../types/config";

export async function runHtmlPipeline(
  rawPaths: string[], options: HtmlOptions
): Promise<void> {
  await tui.withIntro(async () => {
    const config = readConfig();
    await buildHtml(rawPaths, options, config);

    if (config.useServer) {
      await runServerAux(rawPaths, config);
    }
  });
}

async function runServerAux(
  rawPaths: string[], config: Config
): Promise<void> {
  const rootDir = await resolveRootDir(rawPaths);

  await runServer({
    rootDir,
    startPort: config.serverPort,
    onEvent(event) {
      if (event.type === "ready") {
        tui.serverReady(event.rootDir, event.url);
        if (config.openBrowser) {
          open(event.url);
        }
      }
    },
  });
}
