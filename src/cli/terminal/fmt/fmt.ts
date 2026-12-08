import c from "ansi-colors";
import { dir } from "./dir";
import { time } from "./time";

const html360 = c.bgCyan.black(" html360 ");
const doneSymbol = c.cyan("◆");

export const fmt = {
  html360,
  doneSymbol,
  dir,
  time
};
