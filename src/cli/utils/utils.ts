import os from "node:os";
import { resourceUsage } from "node:process";

export const toMB = (bytes: number) => (bytes / 1024 / 1024);

export const getMaxRamMB = () => {
  const maxRAM = resourceUsage().maxRSS * 1024;
  return toMB(maxRAM);
}

export const getRSS = () => process.memoryUsage().rss;

export function isNil(value: any): value is null | undefined {
  return value === null || value === undefined;
}

export function isNotNil<T>(value: T | null | undefined): value is T {
  return !isNil(value);
}

export async function silent(fn: () => Promise<any>) {
  try {
    await fn();
  } catch { }
}

export function getThreadCount(taskCount: number) {
  const cpuCount = os.availableParallelism?.() ?? os.cpus().length;
  return Math.max(1, Math.min(cpuCount - 1, taskCount));
}