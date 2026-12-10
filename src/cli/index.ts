#!/usr/bin/env node
import { program } from "commander";
import { installMenu, uninstallMenu } from "./commands/menu/menu";
import { configure } from "./commands/configure/configure";
import { out } from "./terminal/out/out";
import { CanceledError } from "./errors/canceled-error";
import { test } from "./commands/test/test";
import { runHtmlPipeline } from "./commands/html/html-pipeline";
import { serve } from "./commands/serve/serve";
import { runMultireslPipeline } from "./commands/multires/multires-pipeline";
import { HTML360_DESCRIPTION, HTML360_NAME, HTML360_VERSION } from "../core/constants";

try {
  program
    .name(HTML360_NAME)
    .description(HTML360_DESCRIPTION)
    .version(HTML360_VERSION, "-v");

  program
    .argument("<paths...>", "Paths to panorama images or directories to process")
    .option(
      "-r, --raw",
      "Disable 8K optimization and keep original image quality",
    )
    .action(runHtmlPipeline);

  program
    .command("multires")
    .description("Generate multiresolution tiles for deep zoom")
    .argument("<paths...>", "Paths to panorama images or directories to process")
    .option(
      "-C, --cylindrical",
      "input projection is cylindrical (default is equirectangular)",
    )
    .option(
      "-H, --haov <value>",
      "horizontal angle of view (defaults to 360.0 for full panorama)",
    )
    .option(
      "-F, --hfov <value>",
      "starting horizontal field of view (defaults to 100.0)",
    )
    .option(
      "-V, --vaov <value>",
      "vertical angle of view (defaults to 180.0 for full panorama)",
    )
    .option(
      "-O, --voffset <value>",
      "starting pitch position (defaults to 0.0)",
    )
    .option(
      "-e, --horizon <value>",
      "offset of the horizon in pixels (negative if above middle, defaults to 0)",
    )
    .option("-s, --tilesize <value>", "tile size in pixels (defaults to 512)")
    .option(
      "-f, --fallbacksize <value>",
      "fallback tile size in pixels (defaults to 1024)",
    )
    .option(
      "-c, --cubesize <value>",
      "cube size in pixels, or 0 to retain all details (defaults to 0)",
    )
    .option(
      "-b, --backgroundcolor <value>",
      "RGB triple of values [0, 1] defining background color shown past the edges of a partial panorama (defaults to '[0.0, 0.0, 0.0]')",
    )
    .option(
      "-B, --avoidbackground",
      "viewer should limit view to avoid showing background, so using --backgroundcolor is not needed",
    )
    .option("-q, --quality <value>", "JPEG quality (defaults to 95)")
    .option("--png", "output PNG tiles instead of JPEG tiles")
    .option("-G, --gpu", "perform image remapping by nona on the GPU")
    .option(
      "-d, --debug",
      "debug mode (print status info and keep intermediate files)",
    )
    .action(runMultireslPipeline);

  program
    .command('serve')
    .description('Start a local server to view and edit panoramas')
    .argument('[dir]', 'Path to directory to process', '.')
    .option('-p, --port <number>', 'Port to listen on', '3600')
    .option('-o, --open', 'Open panorama in browser automatically')
    .action(serve);

  program
    .command("install-menu")
    .description('Add html360 to Windows "Send To" menu')
    .action(installMenu);

  program
    .command("uninstall-menu")
    .description('Remove html360 from Windows "Send To" menu')
    .action(uninstallMenu);

  program
    .command("config")
    .description('Configure global settings for all panoramas')
    .action(configure);

  IS_DEV && program
    .command('test')
    .description('test')
    .action(test);

  if (process.argv.length > 2) {
    await program.parseAsync(process.argv);
  } else {
    program.help();
  }
} catch (error) {
  if (error instanceof CanceledError) {
    process.exitCode = 130;
  } else {
    out.error(error);
    process.exitCode = 1;
  }
} finally {
  out.newline();
}
