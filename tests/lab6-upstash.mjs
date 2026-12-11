import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const environment = Object.fromEntries(Object.entries(process.env)
  .filter(([name]) => !/^(?:UPSTASH|KV|REDIS|LEGACY|RESEARCH_PREVIEW|PREVIEW_REDIS|VERCEL_ENV)/.test(name)));
const config = {
  UPSTASH_REDIS_REST_URL: 'https://production.invalid',
  UPSTASH_REDIS_REST_TOKEN: 'production-fixture',
  REDIS_TLS_URL: 'rediss://old.invalid:6380',
};
const preview = {
  RESEARCH_PREVIEW_KV_REST_API_URL: 'https://preview.invalid',
  RESEARCH_PREVIEW_KV_REST_API_TOKEN: 'preview-fixture',
};
const source = `
import assert from 'node:assert/strict';
import {redis, pipeline, redisHealth, connected} from './api/_redis.js';
globalThis.fetch = async (url, options) => {
  assert.equal(new URL(url).hostname, process.env.WANT_HOST);
  assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + process.env.WANT_TOKEN);
  const batch = new URL(url).pathname.endsWith('/pipeline');
  const data = batch ? [{result:'PONG'}] : {result:'PONG'};
  return new Response(JSON.stringify(data));
};
if (process.env.WANT_HOST) {
  assert.equal(connected(), true);
  assert.deepEqual(await redisHealth(), {ready:true, transport:'rest'});
  assert.equal(await redis(['PING']), 'PONG');
  assert.deepEqual(await pipeline([['PING']]), ['PONG']);
} else {
  assert.equal(connected(), false);
  assert.deepEqual(await redisHealth(), {ready:false});
}
`;
for (const env of [
  {...config, ...preview, VERCEL_ENV:'production', WANT_HOST:'production.invalid', WANT_TOKEN:'production-fixture'},
  {...config, ...preview, VERCEL_ENV:'preview', WANT_HOST:'preview.invalid', WANT_TOKEN:'preview-fixture'},
  {...config, VERCEL_ENV:'preview'},
]) {
  const result = spawnSync(process.execPath, ['--input-type=module','-e',source], {env:{...environment,...env}, encoding:'utf8'});
  assert.equal(result.status, 0, 'Redis transport or environment isolation failed. ' + result.stderr);
}
console.log('Lab 6 Upstash: production REST wins, preview is isolated, missing configuration is unhealthy.');
