import {dailyIPHash,rateLimit} from './_privacy.js';
import {identity,newTicket,settings,stepRace} from '../lib/race/room.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method!=='POST' || !req.headers.origin || !['https://corvus.gent','https://www.corvus.gent','https://'+process.env.VERCEL_URL].includes(req.headers.origin)) return res.status(403).end();
  const {action,ticket} = req.body || {};
  if (!['join','poll','steer'].includes(action) || (action!=='join' && !/^[a-f0-9]{32}$/.test(ticket))) return res.status(400).end();
  try {
    const ip = dailyIPHash(req,'e40');
    if (!await rateLimit('e40:req:'+ip,160,60) || (action==='join' && !await rateLimit('e40:join:'+ip,settings.starts,60))) return res.status(429).end();
    const token = action==='join' ? newTicket() : ticket;
    const state = await stepRace(identity(ip,token),action);
    if (!state) return res.status(409).end();
    return res.status(200).json({...state,ticket:token});
  } catch { return res.status(503).end(); }
}
