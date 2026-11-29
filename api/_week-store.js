import {get, put, BlobPreconditionFailedError} from '@vercel/blob';

function options() {
  const token = process.env.WEEK_BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('Week storage unavailable');
  return {access:'private', token};
}

export async function readRecord(name, { forUpdate = true, getBlob = get } = {}) {
  // The CDN weakens the ETag on compressed responses. If-Match requires the original strong ETag.
  const result = await getBlob('week/' + name + '.json', {
    ...options(), useCache: false,
    ...(forUpdate ? { headers: { 'Accept-Encoding': 'identity' } } : {}),
  });
  if (!result) return {data:null, etag:null};
  return {data:await new Response(result.stream).json(), etag:result.blob.etag};
}

// Return false when another request committed before us. Readers always go to origin.
export async function writeRecord(name, data, etag) {
  try {
    await put('week/' + name + '.json', JSON.stringify(data), {
      ...options(), contentType:'application/json', addRandomSuffix:false,
      ...(etag ? {ifMatch:etag} : {allowOverwrite:false})
    });
    return true;
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError || (!etag && /already exists/i.test(err.message))) return false;
    throw err;
  }
}
