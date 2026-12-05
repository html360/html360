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

export function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  // Добавляем ведущий ноль, если число меньше 10 (padStart)
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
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