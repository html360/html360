export type ServerEvent =
  | { type: "ready"; itemsCount: number; url: string, rootDir: string }
  | { type: "save"; file: string }
  | { type: "response"; method: string; pathname: string; status: number; durationMs: number }
  | { type: "error"; message: string; error?: unknown };
