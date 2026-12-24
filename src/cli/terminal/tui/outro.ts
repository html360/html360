import * as p from "@clack/prompts";
import { tail } from "./tail";
import { clearLine } from "./clear-line";

export const outro = (message?: string, opts?: p.CommonOptions) => {
  clearLine();

  if (message) {
    p.outro(message, opts)
  } else {
    tail();
  }
};
