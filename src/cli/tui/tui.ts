import c from "ansi-colors";
import * as p from "@clack/prompts";

export { p, c };

export const html360 = c.bgCyan.black(" html360 ");

export const doneSymbol = c.cyan("◆");

export const tail = () => {
  process.stdout.write(c.gray("└") + "\n");
}

export const visibleLength = (str: string) => c.unstyle(str).length;
