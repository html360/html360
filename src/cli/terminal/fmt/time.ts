export function time(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  // Добавляем ведущий ноль, если число меньше 10 (padStart)
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
