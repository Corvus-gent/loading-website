import defaultPolicy from '../config/lab6-default-policy.json' with {type: 'json'};
// Lab 6 full access: who may unlock /6/research with a one-time email code.
// Gabe edits the rules at admin.corvus.gent/research; they live in Redis as plain text.
// Until he saves them once, DEFAULT_RULES apply. Rules, one per line, like a firewall:
//   @corvus.gent           everyone at that domain
//   @*.ugent.be            every subdomain of ugent.be
//   name@lab.org           one address
//   !name@corvus.gent      block (blocks win over allows)
//   sha256:<hex>           one address, hashed: sha256("lab6-access:" + address)
//   # comment
// The form answers the same for every address, so it never says who is on the list.
import crypto from 'node:crypto';
import {redis} from './_redis.js';
import {ORIGINS, serverSecret} from './_privacy.js';
import {authorized} from './_recap-auth.js';
import {recentActivity, recordActivity} from './_lab6-activity.js';
import {createInvite, currentInvites, revokeInvite} from './_lab6-invites.js';

export const RULES_KEY = 'lab6:access:rules';
const defaultPolicyRules = {
  internal: '@corvus.gent',
  legacy: 'sha256:8b51a826d2738ea4c5934cdfb56ea490a23021b68c8c340c3bb69b3f5a20675d  # UGent professor',
};
export const DEFAULT_RULES = [
  '# Lab 6 · who may unlock the full research room',
  ...defaultPolicy.allow.map(key => defaultPolicyRules[key]),
  ...defaultPolicy.deny.map(key => '!' + defaultPolicyRules[key]),
  '',
].join('\n');
const CODE_TTL = 600, TRIES = 5, SENDS_PER_DAY = 5;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export const hashAddress = email => crypto.createHash('sha256').update('lab6-access:' + email).digest('hex');
const normal = email => String(email || '').trim().toLowerCase();

export function parseRules(text) {
  const rules = [], errors = [];
  String(text || '').split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim().toLowerCase();
    if (!line) return;
    const deny = line.startsWith('!'), body = deny ? line.slice(1).trim() : line;
    let rule = null;
    if (/^hmac:[a-f0-9]{40}$/.test(body)) rule = {type: 'hmac', value: body.slice(5)};
    else if (/^sha256:[a-f0-9]{64}$/.test(body)) rule = {type: 'hash', value: body.slice(7)};
    else if (body.startsWith('@*.') && DOMAIN.test(body.slice(3))) rule = {type: 'sub', value: body.slice(3)};
    else if (body.startsWith('@') && DOMAIN.test(body.slice(1))) rule = {type: 'domain', value: body.slice(1)};
    else if (/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(body)) rule = {type: 'email', value: body};
    if (rule) rules.push({...rule, deny, line: raw.trim()});
    else errors.push(`line ${i + 1}: ${raw.trim().slice(0, 80)}`);
  });
  return {rules, errors};
}

export function evaluate(rules, email) {
  const address = normal(email), domain = address.split('@')[1] || '', hashed = hashAddress(address);
  const hit = r => r.type === 'email' ? r.value === address : r.type === 'hash' ? r.value === hashed
    : r.type === 'hmac' ? r.value === keyed('rule', address)
    : r.type === 'domain' ? r.value === domain : domain.endsWith('.' + r.value);
  const block = rules.find(r => r.deny && hit(r));
  if (block) return {allowed: false, rule: block.line};
  const allow = rules.find(r => !r.deny && hit(r));
  return {allowed: Boolean(allow), rule: allow?.line || null};
}

export async function loadRules(store = redis) {
  const text = await store(['GET', RULES_KEY]);
  return {text: text ?? DEFAULT_RULES, custom: text != null};
}

const keyed = (label, email) => crypto.createHmac('sha256', serverSecret()).update(`lab6-otp:${label}:${normal(email)}`).digest('hex').slice(0, 40);

const CREW_KEY = 'lab6:crew';
export const opaqueAddress = email => keyed('identity', email);

async function eligible(address, store, channel) {
  const {text} = await loadRules(store);
  const {rules} = parseRules(text);
  if (evaluate(rules, address).rule?.trim().startsWith('!')) return false;
  const internal = address.endsWith('@corvus.gent') && await store(['GET', CREW_KEY]) !== '0';
  if (channel === 'internal') return internal;
  if (!channel && internal) return true;
  return evaluate(rules.filter(rule => rule.type !== 'domain' || rule.value !== 'corvus.gent'), address).allowed;
}

const issueCode = `
local n = redis.call('INCR', KEYS[3])
if redis.call('TTL', KEYS[3]) < 0 then redis.call('EXPIRE', KEYS[3], 90000) end
if n > tonumber(ARGV[3]) then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
redis.call('DEL', KEYS[2])
return 1`;

export async function requestCode(email, {store = redis, send = mail, now = Date.now(), channel} = {}) {
  const address = normal(email);
  if (!await eligible(address, store, channel)) return false;
  const day = new Date(now).toISOString().slice(0, 10);
  const sends = `lab6:otp:sent:${keyed('sent', address)}:${day}`;
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const id = keyed('code', address);
  const issued = await store(['EVAL', issueCode, '3', 'lab6:otp:' + id, 'lab6:otp:tries:' + id, sends,
    keyed('value:' + code, address), String(CODE_TTL), String(SENDS_PER_DAY)]);
  if (Number(issued) !== 1) return false;
  await send(address, code);
  return true;
}

const consumeCode = `
local stored = redis.call('GET', KEYS[1])
if not stored then return 0 end
local tries = redis.call('INCR', KEYS[2])
if tries == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
local valid = tries <= tonumber(ARGV[2]) and stored == ARGV[1]
if valid or tries >= tonumber(ARGV[2]) then redis.call('DEL', KEYS[1], KEYS[2]) end
if valid then return 1 end
return 0`;

export async function verifyCode(email, code, {store = redis} = {}) {
  const address = normal(email);
  if (!/^\d{6}$/.test(String(code || '')) || !await eligible(address, store)) return false;
  const id = keyed('code', address);
  return Number(await store(['EVAL', consumeCode, '2', 'lab6:otp:' + id, 'lab6:otp:tries:' + id,
    keyed('value:' + code, address), String(TRIES), String(CODE_TTL)])) === 1;
}

export const addressValid = email => typeof email === 'string' && email.length <= 254 &&
  /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);

async function mail(to, code) {
  if (!process.env.RESEND_API_KEY) throw new Error('mail not configured');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      from: process.env.LOGIN_FROM || 'corvus <login@corvus.gent>',
      to: [to],
      subject: `Your Lab 6 code: ${code}`,
      text: `Your one-time code for the Lab 6 research room:\n\n${code}\n\nIt works once, for ${CODE_TTL / 60} minutes. Didn't ask for it? Ignore this mail.\n\n— Gabriel · Corvus Lab 6`,
    }),
  });
  if (!r.ok) throw new Error('mail failed');
}

// admin.corvus.gent/research → /api/stats?researchAccess=1 (owner only)
export function createAdminHandler({store = redis, isOwner = authorized, activity = recentActivity} = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isOwner(req)) return res.status(401).json({error: 'Owner login required.'});
    if (req.method === 'GET') {
      const {text, custom} = await loadRules(store);
      const crew = await store(['GET', CREW_KEY]) !== '0';
      const invites = await currentInvites(store);
      return res.status(200).json({rules: storedRules(text), custom, crew, invites, activity: await activity(store)});
    }
    if (req.method !== 'POST') return res.status(405).json({error: 'method'});
    if (!ORIGINS.includes(req.headers.origin || '')) return res.status(403).json({error: 'origin'});
    const {action, rules, email, enabled, id} = req.body || {};
    if (action === 'test') {
      const address = normal(email);
      if (!addressValid(address)) return res.status(400).json({error: 'Enter a valid email address.'});
      return res.status(200).json({allowed: await eligible(address, store)});
    }
    if (action === 'issue') {
      const invite = await createInvite(store);
      if (!invite) return res.status(409).json({error: 'Too many active invites.'});
      await recordActivity('invite-created', store).catch(() => {});
      return res.status(201).json(invite);
    }
    if (action === 'revoke') return res.status(200).json({removed: await revokeInvite(id, store)});
    if (action === 'crew' && typeof enabled === 'boolean') {
      await store(['SET', CREW_KEY, enabled ? '1' : '0']);
      return res.status(200).json({ok: true, crew: enabled});
    }
    if (action === 'save') {
      if (typeof rules !== 'string' || rules.length > 8000 || rules.split('\n').length > 300)
        return res.status(400).json({error: 'Too many rules.'});
      const parsed = parseRules(rules);
      if (parsed.errors.length || parsed.rules.some(rule => !['domain','sub'].includes(rule.type)))
        return res.status(400).json({error: 'Enter domain rules only. Share individual access by invite.'});
      const safe = storedRules(rules);
      await store(['SET', RULES_KEY, safe]);
      return res.status(200).json({ok: true, rules: safe, custom: true});
    }
    return res.status(400).json({error: 'action'});
  };
}

// Keep legacy rules working until the owner next saves domain-only rules.
function storedRules(text) {
  return parseRules(text).rules.filter(rule => rule.type === 'domain' || rule.type === 'sub')
    .map(({type, value, deny}) => (deny ? '!' : '') + (type === 'sub' ? '@*.' : '@') + value).join('\n');
}

export default createAdminHandler();
