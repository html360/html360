import fs from "node:fs/promises"
import { HTML360_SIGNATURE } from "../../core/constants";

const HEAD_READ_BYTES = 2048;

export async function isCompatibleHtmlFile(filePath: string): Promise<boolean> {
  let handle: fs.FileHandle | null = null;
  try {
    handle = await fs.open(filePath, "r");
    const buffer = Buffer.alloc(HEAD_READ_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEAD_READ_BYTES, 0);
    return buffer.subarray(0, bytesRead).includes(HTML360_SIGNATURE);
  } catch {
    return false;
  } finally {
    await handle?.close();
  }
}
