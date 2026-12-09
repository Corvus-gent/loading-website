import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fps, frames, stripColors } from '../lib/middenstrook/frames.mjs';

const headers = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-cache, no-store, no-transform',
  'X-Accel-Buffering': 'no',
  Vary: 'User-Agent',
};
const encoder = new TextEncoder();
const duration = 1000 / fps;

// One immutable set per color mode per warm function instance.
const encoded = new Map();
function animate(nocolor) {
  if (!encoded.has(nocolor)) {
    encoded.set(nocolor, frames.map(frame => {
      const text = nocolor ? stripColors(frame) : frame;
      return encoder.encode('\x1b[H' + text.replaceAll('\n', '\r\n'));
    }));
  }
  const sequence = encoded.get(nocolor);
  let index = 0;
  let timer;
  let resolvePull;
  let nextFrameAt = performance.now();

  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('\x1b[?25l\x1b[2J'));
    },
    pull(controller) {
      return new Promise(resolve => {
        resolvePull = resolve;
        timer = setTimeout(() => {
          if (index === frames.length * 2) {
            controller.enqueue(encoder.encode('\r\n#jointhearmy  →  corvus.gent\x1b[?25h'));
            controller.close();
          } else {
            controller.enqueue(sequence[index % sequence.length]);
            index++;
            nextFrameAt += duration;
          }
          resolve();
        }, Math.max(0, nextFrameAt - performance.now()));
      });
    },
    cancel() {
      clearTimeout(timer);
      resolvePull?.();
    },
  });
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }).end();
    return;
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.flushHeaders();
  const url = new URL(req.url, 'https://corvus.gent');
  const nocolor = url.searchParams.has('nocolor') || Boolean(process.env.NO_COLOR);
  try {
    await pipeline(Readable.fromWeb(animate(nocolor)), res);
  } catch (error) {
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
  }
}
