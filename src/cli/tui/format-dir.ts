import os from 'node:os';

export function formatDir(targetPath: string, columns = process.stdout.columns || 80) {
  // 1. Заменяем домашнюю директорию на ~
  const home = os.homedir();
  let displayPath = targetPath.startsWith(home)
    ? '~' + targetPath.slice(home.length)
    : targetPath;

  // 9 символов занимает префикс "│  Dir:  " + 2 символа на запас справа
  const maxWidth = Math.max(15, columns - 11);

  // Если всё влезает — возвращаем как есть
  if (displayPath.length <= maxWidth) {
    return displayPath;
  }

  // 2. Пробуем сократить по сегментам папок (например: ~/.../html360/test)
  const sep = displayPath.includes('\\') ? '\\' : '/';
  const parts = displayPath.split(sep).filter(Boolean);

  if (parts.length > 2) {
    const first = displayPath.startsWith('/') ? `/${parts[0]}` : parts[0];
    const lastTwo = parts.slice(-2).join(sep);
    const shortSegments = `${first}${sep}...${sep}${lastTwo}`;

    if (shortSegments.length <= maxWidth) {
      return shortSegments;
    }

    // Если даже с двумя последними папками тесно, оставляем только самую последнюю
    const lastOne = `...${sep}${parts[parts.length - 1]}`;
    if (lastOne.length <= maxWidth) {
      return lastOne;
    }
  }

  // 3. Крайний случай (если у одной папки очень длинное имя): режем с начала
  return '...' + displayPath.slice(-(maxWidth - 3));
}
