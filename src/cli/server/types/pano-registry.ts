import { PanoItem } from "./pano-item";

export type PanoRegistry = {
  rootDir: string;
  items: PanoItem[];
  allowedHtmlFiles: Set<string>;
  multiresDirs: Set<string>;
}

