import c from "ansi-colors";
import { fmt } from "../fmt/fmt";

const INFO = c.cyan("[INFO]:");
const OK = c.green.bold("[OK]:");
const ERROR = c.red.bold("[ERROR]:");

export const out = {
  intro() {
    console.log(fmt.html360);
  },

  info(msg: string) {
    console.log(`${INFO} ${msg}`);
  },

  success(msg: string) {
    console.log(`${OK} ${msg}`);
  },

  error(err: unknown) {
    if (typeof err === "string") {
      console.error(`${ERROR} ${err}`);
    } else {
      console.error(`${ERROR}\n`, err);
    }
  },

  newline() {
    console.log();
  },
};
