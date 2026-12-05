import { c, doneSymbol, html360, p, tail } from "../../tui/tui";
import { buildHtml } from "./html-builder";
import { HtmlOptions } from "./html-options";

export async function runHtmlPipeline(
  rawPaths: string[], options: HtmlOptions
): Promise<void> {
  try {
    p.intro(html360);

    const ctx = await buildHtml(rawPaths, options);

    if (!ctx.config.useServer) {
      tail();
      return;
    }

    p.log.message(('Server running'), { symbol: doneSymbol });
    p.log.message(c.dim("URL: http://localhost:3000"), { spacing: 0 })
    p.log.message(c.dim("Press Ctrl+C to stop"), { spacing: 0 })

  } catch (error) {
    p.log.message();
    throw error;
  }



  // 5. Поднимаем HTTP-сервер
  // try {
  //   const { server, url } = await startServerFn(res.outDir, options.port ?? 3000);

  //   p.log.message("Server running", { symbol: doneSymbol });
  //   p.log.message(
  //     [
  //       `${c.dim("URL:")} ${c.cyan.underline(url)}`,
  //       c.dim("Press Ctrl+C to stop"),
  //     ].join("\n"),
  //     { symbol: c.gray("│"), spacing: 0 },
  //   );

  //   await waitForServerStop(server);
  // } catch (err) {
  //   p.log.error("Server failed");
  //   p.outro("Failed with error");
  //   console.error(err);
  //   process.exitCode = 1;
  // }
}