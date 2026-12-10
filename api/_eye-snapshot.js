// Version 1: schema byte, unsigned LEB128 epoch milliseconds, views, people,
// clicks, researchers and seven counts (oldest first). Dates derive from the
// validated sample time in Brussels. No key names or visitor identifiers.
import {countDay} from './_visitor-counts.js';

export function encodeSnapshot(fields) {
  if (fields.length !== 12) throw Error('invalid field count');
  const bytes = [1];
  for (let value of fields) {
    if (!Number.isSafeInteger(value) || value < 0) throw Error('invalid count');
    do {
      const digit = value % 128;
      value = Math.floor(value / 128);
      bytes.push(digit + (value ? 128 : 0));
    } while (value);
  }
  return Uint8Array.from(bytes);
}

export function decodeSnapshot(bytes) {
  if (bytes[0] !== 1 || bytes.length > 97) throw Error('invalid snapshot');
  const fields = [];
  let pos = 1;
  while (pos < bytes.length) {
    let count = 0, scale = 1, digit;
    do {
      if (pos >= bytes.length || scale > 2 ** 49) throw Error('invalid varint');
      digit = bytes[pos++];
      count += (digit % 128) * scale;
      scale *= 128;
    } while (digit >= 128);
    if (!Number.isSafeInteger(count)) throw Error('oversize count');
    fields.push(count);
  }
  if (fields.length !== 12) throw Error('invalid field count');
  return fields;
}

export function weekDays(at) {
  const end = Date.parse(countDay(at) + 'T00:00:00Z');
  return Array.from({length:7}, (_, i) => new Date(end - (6-i)*86400000).toISOString().slice(0,10));
}

export function statsFromFields([at, views, people, clicks, researchers, ...counts]) {
  const week = weekDays(at).map((day,i) => [day, counts[i]]);
  return {people, today:counts[6], views, research:{people:researchers, clicks}, week};
}

// Each deployment has its own public object. Preview writers cannot replace
// production snapshots. Blob conditionals protect against out-of-order refreshes.
const blobPath = () => 'public-counts/' + process.env.VERCEL_DEPLOYMENT_ID + '/eye.v1';
export const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.VERCEL_DEPLOYMENT_ID);
export async function publishedSnapshot() {
  const {get} = await import('@vercel/blob');
  const result = await get(blobPath(), {access:'public', useCache:false, abortSignal:AbortSignal.timeout(2000)});
  if (!result?.stream) return null;
  const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
  return {fields:decodeSnapshot(bytes), etag:result.blob.etag};
}
export async function publishSnapshot(fields) {
  const current = await publishedSnapshot();
  if (current && current.fields[0] >= fields[0]) return;
  const {put} = await import('@vercel/blob');
  await put(blobPath(), encodeSnapshot(fields), {
    access:'public', addRandomSuffix:false, contentType:'application/octet-stream',
    ...(current ? {ifMatch:current.etag} : {allowOverwrite:false}), abortSignal:AbortSignal.timeout(2000)
  });
}
