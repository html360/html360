import type http from "node:http";
import type { PanoRegistry } from "../types/pano-registry";
import type { ServerEvent } from "../types/server-event";
import { HOST } from "../constants/constants";

export type RequestContext = {
  readonly req: http.IncomingMessage;
  readonly res: http.ServerResponse;
  readonly method: string;
  readonly pathname: string;
  readonly registry: PanoRegistry;
  readonly start: number;
  readonly onEvent: (event: ServerEvent) => void;
}

export function createRequestContext(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  registry: PanoRegistry,
  onEvent: (event: ServerEvent) => void
): RequestContext {
  if (!req.method || !req.url) {
    throw new Error("Invalid IncomingMessage: method and url are required");
  }

  const start = performance.now();
  const method = req.method;
  const url = new URL(req.url, `http://${req.headers.host || HOST}`);
  const pathname = decodeURIComponent(url.pathname);

  return {
    req,
    res,
    method,
    pathname,
    registry,
    start,
    onEvent,
  };
}
