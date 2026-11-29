import { addDays, localHours } from './model.js';

function bounds(date) {
  return [Date.parse(localHours(date)[0].timestamp), Date.parse(localHours(addDays(date, 1))[0].timestamp)];
}

export function activity(snapshot, start, end) {
  const repo = snapshot?.config?.repo;
  const updated = Date.parse(snapshot?.updated);
  const relevant = rows => Array.isArray(rows) ? rows.filter(row => {
    const timestamp = Date.parse(row.date);
    return timestamp >= start && timestamp < end;
  }) : null;
  const commits = relevant(snapshot?.commits);
  const prs = relevant(snapshot?.prs);
  if (!repo || ((!commits?.length && !prs?.length) &&
      !(updated >= end && snapshot.commits?.some(row => Date.parse(row.date) <= start)))) return null;
  return {
    commits: commits?.length ?? null,
    added: commits?.reduce((sum, commit) => sum + commit.added, 0) ?? null,
    removed: commits?.reduce((sum, commit) => sum + commit.removed, 0) ?? null,
    prs: prs?.length ?? null,
    files: commits ? new Set(commits.flatMap(row => row.files)).size : null,
    repos: commits?.length || prs?.length ? [repo] : [],
  };
}

export function dayAnalysis(date, day, snapshot) {
  const [start, end] = bounds(date);
  const slots = localHours(date);
  const blocks = [];
  let block = [];
  for (const [index, slot] of slots.entries()) {
    const from = Date.parse(slot.timestamp);
    slot.activity = activity(snapshot, from, index === slots.length - 1 ? end : Date.parse(slots[index + 1].timestamp));
    slot.entry = day?.hours?.[slot.key] ?? { status: 'empty' };
    slot.active = Boolean(slot.activity?.commits || slot.activity?.prs || slot.entry.status === 'public');
    if (slot.active) block.push(slot);
    if (!slot.active || index === slots.length - 1) {
      if (block.length >= 2) blocks.push({ first: block[0].label, last: block.at(-1).label, hours: block.length });
      block = [];
    }
  }
  return { date, slots, blocks, activity: activity(snapshot, start, end) };
}

export function streak(days) {
  let longest = 0, current = 0;
  for (const day of days) {
    current = day.slots.some(slot => slot.active) ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

export function periodActivity(snapshot, from, to) {
  return activity(snapshot, bounds(from)[0], bounds(to)[0]);
}
