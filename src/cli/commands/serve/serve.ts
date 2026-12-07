import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { Config } from '../../types/config';

export interface ServeOptions {
  rootDir: string;
  config: Config;
}

export async function serve({rootDir, config}: ServeOptions) {
  //TODO
}
