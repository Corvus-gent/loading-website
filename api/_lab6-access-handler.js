import {waitUntil} from '@vercel/functions';
import {labLimit, recordActivity} from './_lab6-activity.js';
import {opaqueAddress, requestCode, verifyCode} from './_research-access.js';
import {redeemInvite} from './_lab6-invites.js';
import {mintSession} from '../research-gate.js';

export default async function handleLab6(req, res, email) {
  const {channel, step, code} = req.body;
  if (step === 'request') return res.status(400).json({error: 'Ask your host for an invite.'});
  if (step === 'invite') {
    if (!await labLimit('invite', 'site', 60, 60)) return res.status(429).json({error: 'Please wait.'});
    const cookie = await mintSession('full');
    if (!cookie) return res.status(503).json({error: 'The room is closed.'});
    if (!await redeemInvite(typeof code === 'string' ? code.trim() : code)) return res.status(400).json({error: 'Wrong or expired invite.'});
    waitUntil(recordActivity('invite-used').catch(() => {}));
    res.setHeader('Set-Cookie', cookie);
    return res.status(200).json({ok: true, next: '/6/research/'});
  }

  if (step === 'verify') {
    if (!await labLimit('verify', opaqueAddress(email), 20, 3600)) return res.status(429).json({error: 'Please wait.'});
    const cookie = await mintSession('full');
    if (!cookie) return res.status(503).json({error: 'The room is closed.'});
    if (!await verifyCode(email, code)) return res.status(400).json({error: 'Wrong or expired pass.'});
    waitUntil(recordActivity('opened').catch(() => {}));
    res.setHeader('Set-Cookie', cookie);
    return res.status(200).json({ok: true, next: '/6/research/'});
  }
  if (!await labLimit('send', 'site', 60, 60) || !await labLimit('send-recipient', opaqueAddress(email), 8, 3600))
    return res.status(429).json({error: 'Please wait.'});
  waitUntil(Promise.allSettled([
    recordActivity('pass-request'),
    requestCode(email, {channel: channel === 'internal' || channel === 'external' ? channel : undefined}),
  ]));
  return res.status(200).json({ok: true});
}
