import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { isCompatibleHtmlFile } from "../utils/is-compatible-html-file";
import { RunServerFromDirOptions, RunServerOptions } from "./types/run-server-options";
import { HOST } from "./constants/constants";
import { PanoItem } from "./types/pano-item";
import { PanoRegistry } from "./types/pano-registry";
import { handleRequest } from "./handlers/handle";

export async function runServer({
  items,
  startPort,
  onEvent,
}: RunServerOptions): Promise<void> {
  const registry = buildRegistry(items);
  const server = http.createServer((req, res) => handleRequest(req, res, registry, onEvent));
  const port = await listenOnFreePort(server, startPort, HOST);
  const url = `http://${HOST}:${port}`;

  try {
    onEvent?.({ type: "ready", itemsCount: registry.items.length, url, rootDir: registry.rootDir });
    await waitForShutdownSignal();
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

export async function runServerFromDir({
  dirPath,
  startPort,
  onEvent,
}: RunServerFromDirOptions): Promise<void> {
  const items = await scanDirectory(dirPath);
  return runServer({ items, startPort, onEvent });
}

function buildRegistry(rawItems: PanoItem[]): PanoRegistry {
  const allowedHtmlFiles = new Set<string>();
  const multiresDirs = new Set<string>();
  const items: PanoItem[] = [];

  for (const item of rawItems) {
    const htmlPath = path.resolve(item.path);
    items.push({ ...item, path: htmlPath });
    allowedHtmlFiles.add(htmlPath);

    if (item.type === "multires") {
      multiresDirs.add(path.dirname(htmlPath));
    }
  }

  const dirs = items.map((i) =>
    i.type === "multires" ? path.dirname(path.dirname(i.path)) : path.dirname(i.path)
  );
  const rootDir = findCommonRoot(dirs);

  return { rootDir, items, allowedHtmlFiles, multiresDirs };
}

function findCommonRoot(dirs: string[]): string {
  if (dirs.length === 0) return process.cwd();
  let common = dirs[0];

  for (let i = 1; i < dirs.length; i++) {
    while (common !== path.parse(common).root) {
      const rel = path.relative(common, dirs[i]);
      if (!rel.startsWith("..") && !path.isAbsolute(rel)) break;
      common = path.dirname(common);
    }
  }

  return common;
}

async function scanDirectory(dirPath: string): Promise<PanoItem[]> {
  const resolvedDir = path.resolve(dirPath);
  const entries = await fs.readdir(resolvedDir, { withFileTypes: true });
  const sortAlpha = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

  const sorted = entries
    .filter((e) => !e.name.startsWith(".") && !e.isSymbolicLink())
    .sort((a, b) => sortAlpha(a.name, b.name));

  const results: PanoItem[] = [];

  for (const entry of sorted) {
    const fullPath = path.join(resolvedDir, entry.name);

    if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
      if (await isCompatibleHtmlFile(fullPath)) {
        results.push({ type: "html", title: entry.name, path: fullPath });
      }
    } else if (entry.isDirectory()) {
      const indexHtml = path.join(fullPath, "index.html");
      // lstat гарантирует, что index.html внутри папки — обычный файл, а не симлинк
      const stats = await fs.lstat(indexHtml).catch(() => null);
      if (stats?.isFile() && (await isCompatibleHtmlFile(indexHtml))) {
        results.push({ type: "multires", title: entry.name, path: indexHtml });
      }
    }
  }

  return results;
}

function listenOnFreePort(server: http.Server, port: number, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") {
        resolve(listenOnFreePort(server, port + 1, host));
      } else {
        reject(err);
      }
    });
    server.listen(port, host, () => resolve(port));
  });
}

function waitForShutdownSignal(): Promise<void> {
  return new Promise((resolve) => {
    const onStop = () => {
      process.off("SIGINT", onStop);
      process.off("SIGTERM", onStop);
      resolve();
    };
    process.on("SIGINT", onStop);
    process.on("SIGTERM", onStop);
  });
}
