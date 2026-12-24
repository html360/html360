import { PanoItem } from "./pano-item";
import { ServerEvent } from "./server-event";

export type RunServerOptions = {
  items: PanoItem[];
  startPort: number;
  onEvent: (event: ServerEvent) => void;
}

export type RunServerFromDirOptions = {
  dirPath: string;
  startPort: number;
  onEvent: (event: ServerEvent) => void;
}

