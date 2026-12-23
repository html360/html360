import fs from "node:fs";
import fsPromises from "node:fs/promises";
import { pipeline, finished } from "node:stream/promises";
import pLimit from "p-limit";
import { Base64Encode } from "base64-stream";
import sharp from "sharp";
import { silent } from "../../utils/utils";
import { getMimeType, verifyFileFormat } from "../../utils/supported-formats";
import { writeAsync } from "../../utils/stream";
import { defaultState, State } from "../../../core/state";
import { getHtmlContext } from "./html-context";
import { HtmlOptions } from "./html-options";
import { getAutoNavState, getMapState } from "../../utils/builder-utils";
import { buildHtmlItems } from "./html-item-builder";
import { HtmlItem } from "./html-item";
import { resolvePaths } from "../../utils/resolve-paths";
import { Config } from "../../types/config";
import { baseTui } from "../../terminal/tui/tui";
import { HTML360_SIGNATURE, HTML360_VERSION } from "../../../core/constants";
import { TITLE, SIGNATURE } from "../../utils/html-chunks";

export async function buildHtml(rawPaths: string[], options: HtmlOptions, config: Config) {
  const tui = baseTui.useBuildHtmlTui(rawPaths.length);

  try {
    const imgPaths = await resolvePaths(rawPaths);
    tui.setTotal(imgPaths.length);

    const ctx = await getHtmlContext(imgPaths, options, config);
    const limit = pLimit(ctx.threadCount);
    const items = buildHtmlItems(imgPaths, ctx);

    await Promise.all(items.map(x =>
      limit(async () => {
        try {
          await processItem(x);
          tui.tick(true);
        } catch (error) {
          ctx.fileErrors.push({ fileName: x.imgFileName, error });
          tui.tick(false);
        }
      }),
    ));

    if (ctx.fileErrors.length > 0) {
      throw new AggregateError(ctx.fileErrors, `Build failed with ${ctx.fileErrors.length} error(s)`);
    }

    tui.complete();
    return { items, ctx };

  } catch (error) {
    tui.fail();
    throw error;
  }
}

async function processItem(item: HtmlItem) {
  verifyFileFormat(item.imgPath);
  const { htmlChunks } = item.ctx;

  const fileHandle = await fsPromises.open(item.htmlPath, "w");
  try {
    const writeStream = fileHandle.createWriteStream();

    await writeFirst(writeStream, item);
    await writeImage(writeStream, item);
    await writeAsync(writeStream, htmlChunks.beforeState);
    await writeState(writeStream, item);
    await writeAsync(writeStream, htmlChunks.last);

    writeStream.end();
    await finished(writeStream);
    await fileHandle.close();
  } catch (error) {
    await silent(() => fileHandle.close());
    await silent(() => fsPromises.unlink(item.htmlPath));
    throw error;
  }
}

async function writeFirst(writeStream: fs.WriteStream, item: HtmlItem) {
  const first = item.ctx.htmlChunks.first
    .replace(SIGNATURE, HTML360_SIGNATURE)
    .replace(TITLE, item.tabTitle);

  await writeAsync(writeStream, first);
}

async function writeImage(writeStream: fs.WriteStream, item: HtmlItem) {
  if (item.ctx.options.raw) {
    const mimeType = getMimeType(item.imgPath);
    writeStream.write(`data:${mimeType};base64,`);

    const readStream = fs.createReadStream(item.imgPath);

    await pipeline(readStream, new Base64Encode(), writeStream, {
      end: false,
    });
  } else {
    writeStream.write("data:image/webp;base64,");

    const transformer = sharp(item.imgPath)
      .resize(8192, 4096, { fit: "inside" })
      .webp({ quality: 85 });

    await pipeline(transformer, new Base64Encode(), writeStream, {
      end: false,
    });
  }
}

async function writeState(writeStream: fs.WriteStream, item: HtmlItem) {
  const map = await getMapState(item.ctx.config, item.imgPath);

  const state: State = {
    ...defaultState,
    imgName: item.imgName,
    htmlFileName: item.htmlFileName,
    tourCandidatesUrls: item.relativeUrls,
    autoNav: getAutoNavState(
      item.ctx.config,
      item.relativeUrls,
      item.index
    ),
    map: map,
    isMultires: false,
    tabTitle: item.tabTitle,
    title: item.ctx.config.title || (item.ctx.config.useImageNameAsTitle ? item.imgName : ""),
    author: item.ctx.config.author,
    authorURL: item.ctx.config.authorUrl,
    version: HTML360_VERSION,
  };

  const json = JSON.stringify(state);
  await writeAsync(writeStream, json);
}
