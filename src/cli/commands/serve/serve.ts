import open from "open";
import { ServeOptions } from './serve-options';
import { tui } from '../../terminal/tui/tui';
import { resolveRootDir } from '../../utils/resolve-root-dir';
import { runServer } from '../../server/server';

export async function serve(dir: string, options: ServeOptions) {
  await tui.withIntro(async () => {
    const rootDir = await resolveRootDir([dir]);
    
    await runServer({
      rootDir,
      startPort: Number(options.port),
      onEvent(event) {
        if (event.type === "ready") {
          tui.serverReady(event.rootDir, event.url);
          if (options.open) {
            open(event.url);
          }
        }
      },
    });
  });
}
