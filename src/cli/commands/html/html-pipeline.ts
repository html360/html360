import open from "open";
import { PanoItem, runServer } from "../../server/server";
import { tui } from "../../terminal/tui/tui";
import { readConfig } from "../configure/configure";
import { buildHtml } from "./html-builder";
import { HtmlOptions } from "./html-options";
import { HtmlContext } from "./html-context";
import { HtmlItem } from "./html-item";
import { Config } from "../../types/config";

export async function runHtmlPipeline(
  rawPaths: string[], options: HtmlOptions
): Promise<void> {
  await tui.withIntro(async () => {
    const config = readConfig();
    const { items } = await buildHtml(rawPaths, options, config);

    if (config.useServer) {
      await runServerAux(items, config);
    }
  });
}

async function runServerAux(
  htmlItems: HtmlItem[],
  config: Config
): Promise<void> {
  const items = htmlItems.map<PanoItem>(x => ({ type: "html", title: x.imgName, path: x.htmlPath, }))
  const startPort = config.serverPort;

  await runServer({
    items,
    startPort,
    onEvent(event) {
      if (event.type === "ready") {
        tui.serverReady("??????", event.url);
        if (config.openBrowser) {
          open(event.url);
        }
      }
    },
  });
}
