import open from "open";
import { runServer } from "../../server/server";
import { resolveRootDir } from "../../utils/resolve-root-dir";
import { readConfig } from "../configure/configure";
import { Config } from "../../types/config";
import { MultiresOptions } from "./multires-options";
import { out } from "../../terminal/out/out";
import { buildMultires } from "./multires-builder";
import { fmt } from "../../terminal/fmt/fmt";

export async function runMultireslPipeline(
  rawPaths: string[], options: MultiresOptions
): Promise<void> {
  try {
    out.intro();
    out.newline();

    const config = readConfig();
    await buildMultires(rawPaths, options, config);

    if (config.useServer) {
      await runServerAux(rawPaths, config);
    }
  } catch (error) {
    throw error;
  }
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
