import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';

const API_VERSION = 1;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

export interface ServeOptions {
  targetDir?: string;
  port?: string;
}

export async function startServer(options: ServeOptions) {
  const rootDir = path.resolve(process.cwd(), options.targetDir ?? ".");
  const startPort = options.port ? Number(options.port) : 3600;

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);

      // 1. Проверка версии API
      if (req.method === 'GET' && pathname === '/api/ping') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            service: 'html360',
            minApiVersion: API_VERSION,
            maxApiVersion: API_VERSION,
          })
        );
        return;
      }

      // 2. Прямое сохранение HTML поверх файла
      if (req.method === 'POST' && pathname === '/api/save') {
        const body = await readJsonBody<{ filename?: string; html?: string }>(req);

        if (!body.filename || typeof body.html !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid payload' }));
          return;
        }

        // Защита от выхода за пределы rootDir (Path Traversal)
        const cleanRelative = body.filename.replace(/^\/+/, '');
        const targetFile = path.resolve(rootDir, cleanRelative);

        if (!targetFile.startsWith(rootDir + path.sep) || !targetFile.endsWith('.html')) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Access denied' }));
          return;
        }

        // Атомарная запись через временный файл (защита от порчи при сбое)
        const tmpFile = `${targetFile}.tmp`;
        await fs.writeFile(tmpFile, body.html, 'utf-8');
        await fs.rename(tmpFile, targetFile);

        console.log(`💾 Saved: ${cleanRelative}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      // 3. Раздача статики (HTML и тайлы multires)
      const requestedPath = path.resolve(rootDir, pathname.replace(/^\/+/, ''));

      // Защита от чтения файлов вне rootDir
      if (requestedPath !== rootDir && !requestedPath.startsWith(rootDir + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let filePath = requestedPath;
      const stats = await fs.stat(filePath).catch(() => null);

      if (stats?.isDirectory()) {
        const indexHtml = path.join(filePath, 'index.html');
        if (existsSync(indexHtml)) {
          filePath = indexHtml;
        } else {
          // Если в папке нет index.html — отдаем список панорам
          const html = await renderDirectoryIndex(filePath, rootDir);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(html);
          return;
        }
      } else if (!stats?.isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      res.writeHead(200, { 'Content-Type': contentType });
      createReadStream(filePath).pipe(res);
    } catch (err) {
      console.error('Server error:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });

  // Автоматический подбор свободного порта, если 3600 занят
  const port = await listenOnFreePort(server, startPort);
  console.log(`\n🚀 html360 server running at: http://localhost:${port}`);
  console.log(`📂 Serving directory: ${rootDir}`);
  console.log(`Press Ctrl+C to stop\n`);
}

function listenOnFreePort(server: http.Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        resolve(listenOnFreePort(server, port + 1));
      } else {
        reject(err);
      }
    });
    server.listen(port, () => resolve(port));
  });
}

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

async function renderDirectoryIndex(dirPath: string, rootDir: string): Promise<string> {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const htmlFiles = entries
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  const links = htmlFiles
    .map((name) => `<li><a href="./${encodeURIComponent(name)}">${name}</a></li>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>html360 — ${path.basename(dirPath)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px}li{margin:8px 0;font-size:18px}</style>
</head>
<body><h2>Panoramas in ${path.relative(rootDir, dirPath) || '.'}</h2><ul>${links || '<li>No HTML files found</li>'}</ul></body>
</html>`;
}


// import type { Server } from "node:http";
// import * as p from "@clack/prompts";
// import c from "ansi-colors";

// export function waitForServerStop(server: Server): Promise<void> {
//   return new Promise((resolve) => {
//     const onStop = () => {
//       process.off("SIGINT", onStop);
//       process.off("SIGTERM", onStop);

//       // Стираем "^C", который некоторые терминалы (особенно в Windows) печатают при нажатии Ctrl+C
//       process.stdout.write("\r\x1b[2K");

//       // Закрываем HTTP-сервер и рисуем финальный уголок └
//       server.close(() => {
//         p.outro("Server stopped");
//         resolve();
//       });
//     };

//     process.on("SIGINT", onStop);
//     process.on("SIGTERM", onStop);
//   });
// }
