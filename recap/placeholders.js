export const DEFAULT_LINES = [
  'compiling thoughts...', '> ssh nightfall', 'training the raven', '[REDACTED]',
  'deep work, do not disturb', 'indexing the dark', '> sync --quiet', 'running in the background',
  'warming the engine', 'a crow crossed the wire', '> tail -f /dev/night', 'stack trace pending',
  'linking loose ends', 'signal below the noise', 'checking the next branch', '> sleep 3600',
  'building offline', 'reading between the logs', 'no stdout today', 'process running',
];

function hash(text) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

export const effectiveLines = (week, global) =>
  week.useOwnList && week.lines?.length ? week.lines : global;

export const tagline = (lines, seed) => lines.length ? lines[hash(seed) % lines.length] : '';

export function assignPlaceholders(hours, lines, date) {
  const available = [...new Set(lines)];
  const used = new Set();
  const result = {};
  for (const [key, hour] of Object.entries(hours).sort(([a], [b]) => a.localeCompare(b))) {
    if (hour.visibility !== 'placeholder' || !available.length) continue;
    const remaining = available.filter(line => !used.has(line));
    const pool = remaining.length ? remaining : available;
    const offset = (hash(date + '/' + key) + (hour.reroll || 0)) % pool.length;
    const choice = pool[offset];
    used.add(choice);
    result[key] = choice;
  }
  return result;
}
