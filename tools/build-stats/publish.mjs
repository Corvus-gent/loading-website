import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const { BUILD_INGEST_URL: url, BUILD_INGEST_TOKEN: token } = process.env;
if (!url || !token) throw Error('Snapshot publishing is not configured');
const body = await fs.readFile('build/seed.json', 'utf8');
const expected = JSON.parse(body);
const response = await fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body, redirect: 'error', signal: AbortSignal.timeout(30000),
});
if (!response.ok) throw Error('Snapshot publish failed: ' + response.status);

// Use a unique cache key so a successful upload also proves the public read path works.
const readback = new URL(url);
readback.searchParams.set('verify', expected.githubVerifiedAt);
const result = await fetch(readback, { signal: AbortSignal.timeout(15000) });
if (!result.ok) throw Error('Snapshot read-back failed: ' + result.status);
const live = await result.json();
assert.equal(live.githubVerifiedAt, expected.githubVerifiedAt, 'Public snapshot is stale');
assert.equal(live.sha, expected.sha);
assert.deepEqual(live.commits, expected.commits);
assert.deepEqual(live.prs, expected.prs);
console.log('Public snapshot matches GitHub commits and merged pull requests.');
