import * as p from "@clack/prompts";
import { fmt } from "../fmt/fmt";
import { gap } from "./gap";
import { outro } from "./outro";

export const intro = () => p.intro(fmt.html360);

export async function withIntro(fn: () => Promise<void>) {
  try {
    intro();

    await fn();

    outro();
  } catch (error) {
    gap();
    throw error;
  }
}
