import open from "open";
import { runServer } from "../../server/server";
import { readConfig } from "../configure/configure";
import { MultiresOptions } from "./multires-options";
import { out } from "../../terminal/out/out";
import { buildMultires } from "./multires-builder";
import { MultiresItem } from "./multires-item";
import { Config } from "../../types/config";
import { fmt } from "../../terminal/fmt/fmt";
import { PanoItem } from "../../server/types/pano-item";

export async function runMultireslPipeline(
  rawPaths: string[], options: MultiresOptions
): Promise<void> {
  try {
    out.intro();
    out.newline();

    const config = readConfig();
    const { items } = await buildMultires(rawPaths, options, config);

    if (config.useServer) {
      await runServerAux(items, config);
    }
  } catch (error) {
    throw error;
  }
}

async function runServerAux(
  multiresItems: MultiresItem[], config: Config
): Promise<void> {
  const items = multiresItems.map<PanoItem>(x => ({ type: "multires", title: x.imgName, path: x.htmlPath, }))
  const startPort = config.serverPort;

  await runServer({
    items,
    startPort,
    onEvent(event) {
      if (event.type === "ready") {
        out.info(`Server running`);
        out.info(`Dir ${fmt.dir(event.rootDir)}`);
        out.info(`URL ${event.url}`);
        out.info(`Press Ctrl+C to stop`);
        if (config.openBrowser) {
          open(event.url);
        }
      }
    },
  });
}
