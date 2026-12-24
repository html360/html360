import fs from "node:fs/promises";
import path from "node:path";
import { PanoRegistry } from "../../types/pano-registry";
import { RequestContext } from "../context";
import { escapeHtml, sendText, streamFile } from "../utils";

export async function handleStatic({ pathname, res, registry }: RequestContext): Promise<void> {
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
