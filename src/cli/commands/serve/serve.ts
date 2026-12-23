import open from "open";
import { ServeOptions } from './serve-options';
import { tui } from '../../terminal/tui/tui';
import { runServerFromDir } from '../../server/server';

export async function serve(dirPath: string, options: ServeOptions) {
  await tui.withIntro(async () => {
    await runServerFromDir({
      dirPath,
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
