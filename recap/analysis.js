import { addDays, localHours } from './model.js';

function bounds(date) {
  return [Date.parse(localHours(date)[0].timestamp), Date.parse(localHours(addDays(date, 1))[0].timestamp)];
}

export function activity(snapshot, start, end) {
  const repo = snapshot?.config?.repo;
  const verified = Date.parse(snapshot?.githubVerifiedAt ?? snapshot?.updated);
  if (!repo || !(start <= verified) || !Array.isArray(snapshot.commits) || !Array.isArray(snapshot.prs)) return null;
  const relevant = rows => rows.filter(row => {
    const timestamp = Date.parse(row.date);
    return timestamp >= start && timestamp < end && timestamp <= verified;
  });
  const commits = relevant(snapshot.commits);
  const prs = relevant(snapshot.prs);
  return {
    commits: commits.length,
    added: commits.reduce((sum, commit) => sum + commit.added, 0),
    removed: commits.reduce((sum, commit) => sum + commit.removed, 0),
    prs: prs.length,
    files: new Set(commits.flatMap(row => row.files)).size,
    repos: commits.length || prs.length ? [repo] : [],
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
