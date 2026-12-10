import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SIGNATURE = "{{SIGNATURE}}";
export const TITLE = "{{TITLE}}";
export const PANORAMA_DATA = "{{PANORAMA_DATA}}";
export const STATE = "{{STATE}}";

export const TEMPLATE_HTML = "template.html";

export type HtmlChunks = {
  source: string;
  first: string;
  beforeState: string;
  last: string;
};

export async function getHtmlChunks(): Promise<HtmlChunks> {
  const source = await fs.readFile(
    path.join(__dirname, TEMPLATE_HTML),
    "utf8",
  );

  verifyPlaceholder(source, PANORAMA_DATA);
  verifyPlaceholder(source, STATE)

  const [first, rest] = source.split(PANORAMA_DATA);
  const [beforeState, last] = rest.split(STATE);

  return {
    source,
    first,
    beforeState,
    last
  };
}

function verifyPlaceholder(htmlTemplate: string, placeholder: string) {
  if (!htmlTemplate.includes(placeholder)) {
    throw new Error(`Template placeholder ${placeholder} not found in ${TEMPLATE_HTML}`);
  }
}
