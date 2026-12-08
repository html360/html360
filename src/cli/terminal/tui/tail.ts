import c from "ansi-colors";

export const tail = () => {
  process.stdout.write(c.gray("└") + "\n");
};
