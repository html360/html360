import http from "node:http";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import crypto from "node:crypto";
import { tui } from "../terminal/tui/tui";
import { isCompatibleHtmlFile } from "../utils/is-compatible-html-file";
import { API_PREFIX } from "../../core/constants";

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

export type PanoItem = {
  type: "html" | "multires";
  title: string;
  path: string;
}

export type ServerEvent =
  | { type: "ready"; itemsCount: number; url: string, rootDir: string }
  | { type: "save"; file: string }
  | { type: "response"; method: string; pathname: string; status: number; durationMs: number }
  | { type: "error"; message: string; error?: unknown };

export type RunServerOptions = {
  items: PanoItem[];
  startPort: number;
  onEvent?: (event: ServerEvent) => void;
}

export type RunServerFromDirOptions = {
  dirPath: string;
  startPort: number;
  onEvent?: (event: ServerEvent) => void;
}

type PanoRegistry = {
  rootDir: string;
  items: PanoItem[];
  allowedHtmlFiles: Set<string>;
  multiresDirs: Set<string>;
}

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
    const url = new URL(pathname, `http://${req.headers.host || HOST}`);
    pathname = decodeURIComponent(url.pathname);

    if (method === "GET" && pathname === `${API_PREFIX}/ping`) {
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === "POST" && pathname === `${API_PREFIX}/save`) {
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

const STATE_OPEN_TAG = '<script id="state" type="application/json">';
const STATE_CLOSE_TAG = "</script>";

async function handleSave(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  registry: PanoRegistry,
  onEvent?: (event: ServerEvent) => void
): Promise<void> {
  let body: { pathname?: string; state?: unknown };
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON payload" });
  }

  if (typeof body.pathname !== "string" || !body.pathname || body.state === undefined) {
    return sendJson(res, 400, { error: "Invalid payload" });
  }

  const decodedPathname = decodeURIComponent(body.pathname);
  const normalizedUrl = decodedPathname.startsWith("/") ? decodedPathname : `/${decodedPathname}`;
  let targetFile = path.resolve(registry.rootDir, `.${normalizedUrl}`);

  if (normalizedUrl.endsWith("/")) {
    targetFile = path.join(targetFile, "index.html");
  }

  if (!registry.allowedHtmlFiles.has(targetFile)) {
    return sendJson(res, 404, { error: "Target panorama not found in registry" });
  }

  const currentHtml = await fs.readFile(targetFile, "utf-8");

  const startIdx = currentHtml.indexOf(STATE_OPEN_TAG);
  const endIdx = startIdx !== -1 ? currentHtml.indexOf(STATE_CLOSE_TAG, startIdx) : -1;

  if (startIdx === -1 || endIdx === -1) {
    return sendJson(res, 422, { error: "State script tag not found in HTML" });
  }

  const safeJson = JSON.stringify(body.state).replace(/</g, "\\u003c");
  const updatedHtml =
    currentHtml.slice(0, startIdx + STATE_OPEN_TAG.length) +
    safeJson +
    currentHtml.slice(endIdx);

  const tmpFile = `${targetFile}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmpFile, updatedHtml, "utf-8");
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
  if (pathname === "/") {
    const html = renderPanoramaIndex(registry);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  const targetPath = path.resolve(registry.rootDir, `.${pathname}`);

  // Защита от выхода за пределы rootDir через /../
  if (!isInsideOrEqual(registry.rootDir, targetPath, true)) {
    return sendText(res, 403, "Forbidden");
  }

  // Запрос к папке multires
  if (registry.multiresDirs.has(targetPath)) {
    if (!pathname.endsWith("/")) {
      res.writeHead(302, { Location: `${pathname}/` });
      res.end();
      return;
    }
    return streamFile(res, path.join(targetPath, "index.html"));
  }

  // Запрос к разрешённому HTML
  if (registry.allowedHtmlFiles.has(targetPath)) {
    return streamFile(res, targetPath);
  }

  // Запрос к ассетам (тайлам) внутри любой папки multires
  const isInsideMultires = Array.from(registry.multiresDirs).some((dir) =>
    isInsideOrEqual(dir, targetPath, false)
  );

  if (isInsideMultires) {
    // lstat не переходит по симлинкам: для симлинка isFile() вернёт false
    const stats = await fs.lstat(targetPath).catch(() => null);
    if (stats?.isFile()) {
      return streamFile(res, targetPath);
    }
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

function renderPanoramaIndex(registry: PanoRegistry): string {
  const list = registry.items
    .map((item) => {
      const icon = item.type === "multires" ? "📁" : "🌐";
      const targetForUrl = item.type === "multires" ? path.dirname(item.path) : item.path;
      const rel = path.relative(registry.rootDir, targetForUrl).split(path.sep).join("/");
      const urlPath = item.type === "multires" ? (rel ? `/${rel}/index.html` : "/") : `/${rel}`;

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
  <h2>Panoramas (${registry.items.length})</h2>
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
