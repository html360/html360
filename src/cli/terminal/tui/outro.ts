import * as p from "@clack/prompts";
import { tail } from "./tail";

export const outro = (message?: string, opts?: p.CommonOptions) => {
  if (message) {
    p.outro(message, opts)
  } else {
    tail();
  }
};
