import http from "node:http";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import crypto from "node:crypto";
import { tui } from "../terminal/tui/tui";
import { isCompatibleHtmlFile } from "../utils/is-compatible-html-file";

const API_VERSION = 1;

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

export type ServerEvent =
  | { type: "ready"; rootDir: string; url: string }
  | { type: "save"; file: string }
  | { type: "response"; method: string; pathname: string; status: number; durationMs: number }
  | { type: "error"; message: string; error?: unknown };

export interface RunServerOptions {
  rootDir: string;
  startPort: number,
  onEvent?: (event: ServerEvent) => void;
}

function isInsideRoot(rootDir: string, targetPath: string): boolean {
  const rel = path.relative(rootDir, targetPath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export async function runServer({
  rootDir: rawRootDir,
  startPort,
  onEvent,
}: RunServerOptions): Promise<void> {
  const rootDir = await fs.realpath(path.resolve(rawRootDir));
  const host = "127.0.0.1";

  const server = http.createServer(async (req, res) => {
    const start = performance.now();
    const method = req.method ?? "GET";
    let pathname = req.url ?? "/";

    // Опциональное логирование всех запросов после отправки ответа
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
      const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);
      pathname = decodeURIComponent(url.pathname);

      // 1. Проверка версии API
      if (method === "GET" && pathname === "/api/ping") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            service: "html360",
            apiVersion: API_VERSION,
          })
        );
        return;
      }

      // 2. Прямое сохранение HTML поверх файла
      if (method === "POST" && pathname === "/api/save") {
        let body: { filename?: string; html?: string };
        try {
          body = await readJsonBody(req);
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid JSON payload" }));
          return;
        }

        if (!body.filename || typeof body.html !== "string") {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid payload" }));
          return;
        }

        const cleanRelative = body.filename.replace(/^\/+/, "");
        const resolvedTarget = path.resolve(rootDir, cleanRelative);

        if (!isInsideRoot(rootDir, resolvedTarget) || !resolvedTarget.endsWith(".html")) {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Access denied" }));
          return;
        }

        const realParent = await fs.realpath(path.dirname(resolvedTarget)).catch(() => null);
        if (!realParent || (realParent !== rootDir && !isInsideRoot(rootDir, realParent))) {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Access denied" }));
          return;
        }

        const targetFile = path.join(realParent, path.basename(resolvedTarget));
        const tmpFile = `${targetFile}.${crypto.randomUUID()}.tmp`;
        await fs.writeFile(tmpFile, body.html, "utf-8");
        await fs.rename(tmpFile, targetFile);

        onEvent?.({ type: "save", file: cleanRelative });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      // 3. Раздача статики (HTML и тайлы multires)
      const requestedPath = path.resolve(rootDir, pathname.replace(/^\/+/, ""));

      if (requestedPath !== rootDir && !isInsideRoot(rootDir, requestedPath)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      const realPath = await fs.realpath(requestedPath).catch(() => null);
      if (!realPath || (realPath !== rootDir && !isInsideRoot(rootDir, realPath))) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      let filePath = realPath;
      const stats = await fs.stat(filePath).catch(() => null);

      if (stats?.isDirectory()) {
        if (!pathname.endsWith("/")) {
          res.writeHead(302, { Location: `${pathname}/` });
          res.end();
          return;
        }

        const indexHtml = path.join(filePath, "index.html");
        const indexStats = await fs.stat(indexHtml).catch(() => null);

        if (indexStats?.isFile() && (await isCompatibleHtmlFile(indexHtml))) {
          filePath = indexHtml;
        } else {
          const html = await renderDirectoryIndex(filePath, rootDir);
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(html);
          return;
        }
      } else if (!stats?.isFile()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const ext = path.extname(filePath).toLowerCase();

      if (ext === "html" && !(await isCompatibleHtmlFile(filePath))) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const contentType = MIME_TYPES[ext] || "application/octet-stream";

      res.writeHead(200, { "Content-Type": contentType });
      await pipeline(createReadStream(filePath), res).catch((err) => {
        if (err.code !== "ERR_STREAM_PREMATURE_CLOSE") throw err;
      });
    } catch (err) {
      onEvent?.({ type: "error", message: "Internal server error", error: err });
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Internal server error" }));
      }
    }
  });

  const port = await listenOnFreePort(server, startPort, host);
  const url = `http://localhost:${port}`;

  try {
    onEvent?.({ type: "ready", rootDir, url });

    // Ждём Ctrl+C / SIGTERM
    await new Promise<void>((resolve) => {
      const onStop = () => {
        process.off("SIGINT", onStop);
        process.off("SIGTERM", onStop);
        tui.clearLine();
        resolve();
      };

      process.on("SIGINT", onStop);
      process.on("SIGTERM", onStop);
    });
  } finally {
    // Гарантированно закрываем сервер при любом исходе (штатный выход или ошибка в onEvent)
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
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

async function renderDirectoryIndex(dirPath: string, rootDir: string): Promise<string> {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const sortAlpha = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

  const dirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(sortAlpha);

  const rawHtmlFiles = entries
    .filter((e) => e.isFile() && e.name.endsWith(".html"))
    .map((e) => e.name)
    .sort(sortAlpha);

  const flags = await Promise.all(
    rawHtmlFiles.map((name) => isCompatibleHtmlFile(path.join(dirPath, name)))
  );
  const htmlFiles = rawHtmlFiles.filter((_, i) => flags[i]);

  const dirLinks = dirs
    .map((name) => `<li>📁 <a href="./${encodeURIComponent(name)}/">${escapeHtml(name)}/</a></li>`)
    .join("\n");

  const fileLinks = htmlFiles
    .map((name) => `<li>🌐 <a href="./${encodeURIComponent(name)}">${escapeHtml(name)}</a></li>`)
    .join("\n");

  const list = [dirLinks, fileLinks].filter(Boolean).join("\n");
  const relTitle = escapeHtml(path.relative(rootDir, dirPath) || ".");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>html360 — ${escapeHtml(path.basename(dirPath))}</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px}li{margin:8px 0;font-size:18px}</style>
</head>
<body><h2>Panoramas in ${relTitle}</h2><ul>${list || "<li>No HTML files found</li>"}</ul></body>
</html>`;
}
