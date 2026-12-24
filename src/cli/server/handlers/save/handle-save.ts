import type http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { RequestContext } from "../context";
import { escapeHtml, isRecord, readJsonBody, sendJson } from "../utils";
import { SaveDto } from "../../../../core/api-types";
import { State } from "../../../../core/state";

type SavePayload = {
  normalizedUrl: string;
  state: State;
}

export async function handleSave({ req, res, registry, onEvent }: RequestContext): Promise<void> {
  const payload = await tryParseSavePayload(req, res);
  if (!payload) return;

  const { normalizedUrl, state } = payload;

  let targetFile = path.resolve(registry.rootDir, `.${normalizedUrl}`);
  if (normalizedUrl.endsWith("/")) {
    targetFile = path.join(targetFile, "index.html");
  }

  if (!registry.allowedHtmlFiles.has(targetFile)) {
    return sendJson(res, 404, { error: "Target panorama not found in registry" });
  }

  const currentHtml = await fs.readFile(targetFile, "utf-8");

  const safeJson = JSON.stringify(state).replace(/</g, "\\u003c");

  let updatedHtml = replaceTagContent(
    currentHtml,
    '<script id="state" type="application/json">',
    "</script>",
    safeJson
  );

  if (!updatedHtml) {
    return sendJson(res, 422, { error: "State script tag not found in HTML" });
  }

  updatedHtml =
    replaceTagContent(updatedHtml, "<title>", "</title>", escapeHtml(state.tabTitle)) ??
    updatedHtml;

  if (!updatedHtml) {
    return sendJson(res, 422, { error: "Title tag not found in HTML" });
  }

  const tmpFile = `${targetFile}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmpFile, updatedHtml, "utf-8");
    await fs.rename(tmpFile, targetFile);
  } catch (err) {
    await fs.unlink(tmpFile).catch(() => { });
    throw err;
  }

  onEvent({ type: "save", file: normalizedUrl });
  sendJson(res, 200, { ok: true });
}

async function tryParseSavePayload(
  req: http.IncomingMessage,
  res: http.ServerResponse
): Promise<SavePayload | null> {
  let body: Partial<SaveDto>;

  try {
    body = await readJsonBody<Partial<SaveDto>>(req);
  } catch {
    sendJson(res, 400, { error: "Invalid JSON body" });
    return null;
  }

  if (typeof body?.pathname !== "string" || !isRecord(body.state)) {
    sendJson(res, 400, { error: "Missing or invalid 'pathname' or 'state'" });
    return null;
  }

  if (typeof body.state.tabTitle !== "string" || !body.state.tabTitle.trim()) {
    sendJson(res, 400, { error: "Missing 'state.tabTitle'" });
    return null;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(body.pathname).trim();
  } catch {
    sendJson(res, 400, { error: "Invalid URL encoding in 'pathname'" });
    return null;
  }

  if (!decodedPathname) {
    sendJson(res, 400, { error: "Decoded pathname cannot be empty" });
    return null;
  }

  const normalizedUrl = decodedPathname.startsWith("/") ? decodedPathname : `/${decodedPathname}`;

  return {
    normalizedUrl,
    state: body.state,
  };
}

function replaceTagContent(html: string, openTag: string, closeTag: string, newContent: string): string | null {
  const startIdx = html.indexOf(openTag);
  if (startIdx === -1) return null;

  const endIdx = html.indexOf(closeTag, startIdx + openTag.length);
  if (endIdx === -1) return null;

  return html.slice(0, startIdx + openTag.length) + newContent + html.slice(endIdx);
}