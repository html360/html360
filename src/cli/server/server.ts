import http from "node:http";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import crypto from "node:crypto";
import { tui } from "../terminal/tui/tui";
import { isCompatibleHtmlFile } from "../utils/is-compatible-html-file";

const HOST = "127.0.0.1";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export interface PanoItem {
  type: "html" | "multires";
  title: string;
  path: string;
}

export type ServerEvent =
  | { type: "ready"; itemsCount: number; url: string }
  | { type: "save"; file: string }
  | { type: "response"; method: string; pathname: string; status: number; durationMs: number }
  | { type: "error"; message: string; error?: unknown };

export interface RunServerOptions {
  items: PanoItem[];
  startPort: number;
  onEvent?: (event: ServerEvent) => void;
}

export interface RunServerFromDirOptions {
  dirPath: string;
  startPort: number;
  onEvent?: (event: ServerEvent) => void;
}

interface IndexedPano {
  item: PanoItem;
  urlPath: string;   // "/kitchen.html" или "/T1/"
  htmlPath: string;  // реальный путь к .html (или index.html)
  baseDir: string;   // директория файла (для multires — корень ассетов)
}

interface PanoRegistry {
  items: IndexedPano[];
  htmlMap: Map<string, IndexedPano>;
  multiresList: IndexedPano[];
}

export async function runServer({
  items,
  startPort,
  onEvent,
}: RunServerOptions): Promise<void> {
  const registry = await buildRegistry(items);
  const server = http.createServer((req, res) => handleRequest(req, res, registry, onEvent));

  const port = await listenOnFreePort(server, startPort, HOST);
  const url = `http://localhost:${port}`;

  try {
    onEvent?.({ type: "ready", itemsCount: registry.items.length, url });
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

async function scanDirectory(dirPath: string): Promise<PanoItem[]> {
  const resolvedDir = path.resolve(dirPath);
  const entries = await fs.readdir(resolvedDir, { withFileTypes: true });
  const sortAlpha = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

  const sorted = entries
    .filter((e) => !e.name.startsWith("."))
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
      const stats = await fs.stat(indexHtml).catch(() => null);
      if (stats?.isFile() && (await isCompatibleHtmlFile(indexHtml))) {
        results.push({ type: "multires", title: entry.name, path: indexHtml });
      }
    }
  }

  return results;
}

async function buildRegistry(rawItems: PanoItem[]): Promise<PanoRegistry> {
  const resolved = await Promise.all(
    rawItems.map(async (item) => {
      const htmlPath = await fs.realpath(path.resolve(item.path));
      const baseDir = path.dirname(htmlPath);
      return { item, htmlPath, baseDir };
    })
  );

  // Общий корень всех директорий для сохранения относительных ссылок
  const commonRoot = findCommonRoot(resolved.map((r) => r.baseDir));

  const htmlMap = new Map<string, IndexedPano>();
  const multiresList: IndexedPano[] = [];
  const indexedItems: IndexedPano[] = [];

  for (const { item, htmlPath, baseDir } of resolved) {
    if (item.type === "html") {
      const rel = path.relative(commonRoot, htmlPath).split(path.sep).join("/");
      const urlPath = `/${rel}`;
      const entry: IndexedPano = { item, urlPath, htmlPath, baseDir };
      htmlMap.set(urlPath, entry);
      indexedItems.push(entry);
    } else {
      const rel = path.relative(commonRoot, baseDir).split(path.sep).join("/");
      const urlPath = rel ? `/${rel}/` : "/";
      const entry: IndexedPano = { item, urlPath, htmlPath, baseDir };
      multiresList.push(entry);
      indexedItems.push(entry);
    }
  }

  multiresList.sort((a, b) => b.urlPath.length - a.urlPath.length);

  return { items: indexedItems, htmlMap, multiresList };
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

async function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  registry: PanoRegistry,
  onEvent?: (event: ServerEvent) => void
): Promise<void> {
  const start = performance.now();
  const method = req.method ?? "GET";
  let pathname = req.url ?? "/";

  res.on("finish", () => {
    onEvent?.({
      type: "response",
      method,
      pathname,
      status: res.statusCode,
      durationMs: Math.round(performance.now() - start),
    });
  });

  try {
    const url = new URL(pathname, `http://${req.headers.host || "localhost"}`);
    pathname = decodeURIComponent(url.pathname);

    if (method === "GET" && pathname === "/api/ping") {
      return sendJson(res, 200, { service: "html360" });
    }

    if (method === "POST" && pathname === "/api/save") {
      return await handleSave(req, res, registry, onEvent);
    }

    await handleStatic(res, registry, pathname);
  } catch (err) {
    onEvent?.({ type: "error", message: "Internal server error", error: err });
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Internal server error" });
    }
  }
}

async function handleSave(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  registry: PanoRegistry,
  onEvent?: (event: ServerEvent) => void
): Promise<void> {
  let body: { pathname?: string; filename?: string; html?: string };
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON payload" });
  }

  const rawTarget = body.pathname ?? body.filename;
  if (!rawTarget || typeof body.html !== "string") {
    return sendJson(res, 400, { error: "Invalid payload" });
  }

  const normalizedUrl = rawTarget.startsWith("/") ? rawTarget : `/${rawTarget}`;
  let targetFile: string | null = null;

  const htmlEntry = registry.htmlMap.get(normalizedUrl);
  if (htmlEntry) {
    targetFile = htmlEntry.htmlPath;
  } else {
    const multires = registry.multiresList.find(
      (m) => normalizedUrl === m.urlPath || normalizedUrl === `${m.urlPath}index.html`
    );
    if (multires) {
      targetFile = multires.htmlPath;
    }
  }

  if (!targetFile) {
    return sendJson(res, 403, { error: "Target panorama not found in registry" });
  }

  const tmpFile = `${targetFile}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmpFile, body.html, "utf-8");
    await fs.rename(tmpFile, targetFile);
  } catch (err) {
    await fs.unlink(tmpFile).catch(() => {});
    throw err;
  }

  onEvent?.({ type: "save", file: normalizedUrl });
  sendJson(res, 200, { ok: true });
}

async function handleStatic(
  res: http.ServerResponse,
  registry: PanoRegistry,
  pathname: string
): Promise<void> {
  // 1. Одиночные HTML из реестра
  const htmlEntry = registry.htmlMap.get(pathname);
  if (htmlEntry) {
    return streamFile(res, htmlEntry.htmlPath);
  }

  // 2. Папки multires и их содержимое
  for (const mr of registry.multiresList) {
    if (`${pathname}/` === mr.urlPath) {
      res.writeHead(302, { Location: mr.urlPath });
      res.end();
      return;
    }

    if (pathname.startsWith(mr.urlPath)) {
      const subPath = pathname.slice(mr.urlPath.length).replace(/^\/+/, "");;
      if (!subPath) {
        return streamFile(res, mr.htmlPath);
      }

      const requestedFile = path.resolve(mr.baseDir, subPath);
      if (!isInsideOrEqual(mr.baseDir, requestedFile, false)) {
        return sendText(res, 403, "Forbidden");
      }

      const realFile = await fs.realpath(requestedFile).catch(() => null);
      if (!realFile || !isInsideOrEqual(mr.baseDir, realFile, false)) {
        return sendText(res, 404, "Not found");
      }

      const stats = await fs.stat(realFile).catch(() => null);
      if (!stats?.isFile()) {
        return sendText(res, 404, "Not found");
      }

      return streamFile(res, realFile);
    }
  }

  // 3. Главная страница со списком всех панорам
  if (pathname === "/") {
    const html = renderPanoramaIndex(registry.items);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  sendText(res, 404, "Not found");
}

async function streamFile(res: http.ServerResponse, filePath: string): Promise<void> {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  res.writeHead(200, { "Content-Type": contentType });
  await pipeline(createReadStream(filePath), res).catch((err) => {
    if (err.code !== "ERR_STREAM_PREMATURE_CLOSE") throw err;
  });
}

function renderPanoramaIndex(items: IndexedPano[]): string {
  const list = items
    .map(({ item, urlPath }) => {
      const icon = item.type === "multires" ? "📁" : "🌐";
      const href = urlPath
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      return `<li>${icon} <a href="${href}">${escapeHtml(item.title)}</a></li>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>html360 — Panoramas</title>
  <style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px}li{margin:8px 0;font-size:18px}</style>
</head>
<body>
  <h2>Panoramas (${items.length})</h2>
  <ul>${list || "<li>No panoramas found</li>"}</ul>
</body>
</html>`;
}

function isInsideOrEqual(rootDir: string, targetPath: string, allowEqual: boolean): boolean {
  const rel = path.relative(rootDir, targetPath);
  if (rel === "") return allowEqual;
  return !rel.startsWith("..") && !path.isAbsolute(rel);
}

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function sendText(res: http.ServerResponse, status: number, text: string): void {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

function waitForShutdownSignal(): Promise<void> {
  return new Promise((resolve) => {
    const onStop = () => {
      process.off("SIGINT", onStop);
      process.off("SIGTERM", onStop);
      tui.clearLine();
      resolve();
    };
    process.on("SIGINT", onStop);
    process.on("SIGTERM", onStop);
  });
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

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf-8")));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
