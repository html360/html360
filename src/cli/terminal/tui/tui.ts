import { intro, withIntro } from "./intro";
import { outro } from "./outro";
import { tail } from "./tail";
import { gap } from "./gap";
import { clearLine } from "./clear-line";
import { useBuildHtmlTui } from "./use-build-html-tui";
import { serverReady } from "./server-ready";

export const tui = {
  intro,
  withIntro,
  outro,
  tail,
  gap,
  clearLine,
  serverReady,
  useBuildHtmlTui,
};

export const baseTui = tui;