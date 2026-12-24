import http from "node:http";
import { API_PREFIX } from "../../../core/constants";
import { PanoRegistry } from "../types/pano-registry";
import { ServerEvent } from "../types/server-event";
import { createRequestContext, RequestContext } from "./context";
import { sendJson } from "./utils";
import { handlePing } from "./ping/handle-ping";
import { handleSave } from "./save/handle-save";
import { handleStatic } from "./static/handle-static";

export async function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  registry: PanoRegistry,
  onEvent: (event: ServerEvent) => void
): Promise<void> {
  try {
    const ctx = createRequestContext(req, res, registry, onEvent);
    attachResponseEvent(ctx);

    if (ctx.method === "GET" && ctx.pathname === `${API_PREFIX}/ping`) {
      return await handlePing(ctx);
    }

    if (ctx.method === "POST" && ctx.pathname === `${API_PREFIX}/save`) {
      return await handleSave(ctx);
    }

    await handleStatic(ctx);
  } catch (err) {
    onEvent({ type: "error", message: "Internal server error", error: err });
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Internal server error" });
    } else {
      res.end();
    }
  }
}

function attachResponseEvent(ctx: RequestContext): void {
  const { res, method, pathname, start, onEvent } = ctx;

  res.on("finish", () => {
    onEvent({
      type: "response",
      method,
      pathname,
      status: res.statusCode,
      durationMs: Math.round(performance.now() - start),
    });
  });
}