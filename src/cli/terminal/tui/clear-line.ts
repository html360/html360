export const clearLine = () => {
  process.stdout.write("\r\x1b[2K");
};
