import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fps, frames, stripColors } from '../lib/middenstrook/frames.mjs';

import {dailyIPHash,rateLimit} from './_privacy.js';
import {identity,newTicket,settings,stepRace} from '../lib/race/room.js';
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
function animate(nocolor, live) {
  if (!encoded.has(nocolor)) {
    encoded.set(nocolor, frames.map(frame => {
      const text = nocolor ? stripColors(frame) : frame;
      return encoder.encode('\x1b[H' + text.replaceAll('\n', '\r\n'));
    }));
  }
  const sequence = encoded.get(nocolor);
  let index = 0;
  let timer, cancelled=false;
  let resolvePull;
  let lastPoll = live ? performance.now() : -Infinity;
  const started = performance.now();
  let nextFrameAt = performance.now();

  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('\x1b[?25l\x1b[2J'));
    },
    pull(controller) {
      return new Promise(resolve => {
        resolvePull = resolve;
        timer = setTimeout(() => {
          if (cancelled) return resolve();
          if (index === frames.length * 2 || performance.now()-started >= settings.duration) {
            controller.enqueue(encoder.encode('\x1b[24;1H#jointhearmy  →  corvus.gent\x1b[?25h'));
            controller.close();
          } else {
            if (live && !live.pending && performance.now()-lastPoll >= settings.tick) {
              lastPoll=performance.now();
              live.pending = stepRace(live.id,live.spectator?'watch':'poll')
                .then(state=>{live.state=state;}).catch(()=>{live.state=null;})
                .finally(()=>{live.pending=null;});
            }
            controller.enqueue(sequence[index % sequence.length]);
            const state=live?.state;
            if (state) {
              const cars=state.cars.filter(c=>c.id!==state.self);
              const row=(n,text)=>'\x1b['+n+';1H'+text.padEnd(78);
              if (cars.length && index % sequence.length >= 11 && index % sequence.length < 54) {
                controller.enqueue(encoder.encode(cars.map((c,i)=>'\x1b['+(7+i)+';'+(c.lane===2?34:52)+'H[BYD:'+c.id.slice(0,4)+']').join('')));
              }
              if (state.winner) controller.enqueue(encoder.encode(row(23,'Winner: '+state.winner.slice(0,6))));
            }
            index++;
            nextFrameAt = Math.max(performance.now(),nextFrameAt + duration);
          }
          resolve();
        }, Math.max(0, nextFrameAt - performance.now()));
      });
    },
    cancel() {
      cancelled=true;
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
  let live;
  if (req.method==='GET') {
    try {
      const ip=dailyIPHash(req,'e40');
      if (!await rateLimit('e40:curl:'+ip,settings.starts,60)) return res.writeHead(429,headers).end('Race limit reached.\n');
      const id=identity(ip,newTicket());
      const state=await stepRace(id,'join');
      live={id,state,spectator:state===null};
    } catch { /* Offline animation still works. */ }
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
    await pipeline(Readable.fromWeb(animate(nocolor,live)), res);
  } catch (error) {
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
  }
}
