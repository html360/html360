import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';

export async function resolveRootDir(targets: string[]): Promise<string> {
  if (targets.length === 0) {
    throw new Error('No paths provided to start the server.');
  }

  // 1. Resolve real paths (follows symlinks, essential for Termux /sdcard and ~/storage)
  const rawDirs = await Promise.all(
    targets.map(async (target) => {
      const resolved = path.resolve(process.cwd(), target);
      const stats = await fs.stat(resolved).catch(() => null);

      if (!stats) {
        throw new Error(`Path does not exist: ${resolved}`);
      }

      const dir = stats.isDirectory() ? resolved : path.dirname(resolved);
      return fs.realpath(dir).catch(() => dir);
    })
  );

  const dirs = Array.from(new Set(rawDirs));

  // If all targets point to the same directory, return it immediately
  if (dirs.length === 1) {
    return dirs[0];
  }

  // 2. Ensure all directories are on the same drive/root (Windows: C:\ vs D:\)
  const roots = new Set(dirs.map((d) => path.parse(d).root.toLowerCase()));
  if (roots.size > 1) {
    throw new Error(
      `Cannot start a single server: paths are on different drives (${Array.from(roots).join(', ')}).`
    );
  }

  // 3. Find the longest common directory prefix
  const splitDirs = dirs.map((d) => d.split(path.sep));
  const first = splitDirs[0];
  const commonParts: string[] = [];

  for (let i = 0; i < first.length; i++) {
    if (splitDirs.every((parts) => parts[i] === first[i])) {
      commonParts.push(first[i]);
    } else {
      break;
    }
  }

  const fsRoot = path.parse(dirs[0]).root;
  const commonRoot = commonParts.join(path.sep) || fsRoot;

  // 4. Prevent exposing filesystem roots or Termux system prefixes
  const forbiddenRoots = new Set([
    fsRoot,
    '/data',
    '/data/data',
    '/data/data/com.termux',
    '/data/data/com.termux/files',
    '/storage',
    '/storage/emulated',
  ]);

  if (forbiddenRoots.has(commonRoot)) {
    throw new Error(
      `Target paths are too far apart (resolved root: ${commonRoot}). Please serve a specific directory.`
    );
  }

  // Prevent escaping the user's home directory if all inputs reside inside it
  const homeDir = await fs.realpath(os.homedir()).catch(() => os.homedir());
  const allInsideHome = dirs.every((d) => d === homeDir || d.startsWith(homeDir + path.sep));
  if (allInsideHome && commonRoot !== homeDir && !commonRoot.startsWith(homeDir + path.sep)) {
    throw new Error('Resolved root directory escapes the user home directory.');
  }

  return commonRoot;
}
