import path from "node:path";
import { fileURLToPath } from "node:url";
import { getHtmlChunks } from "../../utils/html-chunks";
import { readConfig } from "../configure/configure";
import { Config } from "../../types/config";
import { HtmlChunks } from "../../utils/html-chunks";
import { HtmlOptions } from "./html-options";
import { getThreadCount } from "../../utils/utils";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type HtmlContext = {
  imgPaths: string[];
  options: HtmlOptions;
  threadCount: number;
  htmlChunks: HtmlChunks;
  config: Config;
  fileErrors: FileError[];
};

export type FileError = {
  fileName: string;
  error: any;
};

export async function getHtmlContext(
  imgPaths: string[],
  options: HtmlOptions,
): Promise<HtmlContext> {
  const config = readConfig();
  const htmlChunks = await getHtmlChunks();
  const threadCount = getThreadCount(imgPaths.length);

  const fileErrors: FileError[] = [];

  return { config, imgPaths, options, htmlChunks, threadCount, fileErrors };
}
