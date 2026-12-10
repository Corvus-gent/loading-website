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
import {ORIGINS, privateLogs, serverSecret} from './_privacy.js';
import {authorized} from './_recap-auth.js';

export const RULES_KEY = 'lab6:access:rules';
export const DEFAULT_RULES = `# Lab 6 · who may unlock the full research room
@corvus.gent
sha256:8b51a826d2738ea4c5934cdfb56ea490a23021b68c8c340c3bb69b3f5a20675d  # UGent professor
`;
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
    if (/^sha256:[a-f0-9]{64}$/.test(body)) rule = {type: 'hash', value: body.slice(7)};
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

export async function requestCode(email, {store = redis, send = mail, now = Date.now()} = {}) {
  const address = normal(email);
  const {text} = await loadRules(store);
  if (!evaluate(parseRules(text).rules, address).allowed) return false;
  const day = new Date(now).toISOString().slice(0, 10), sends = `lab6:otp:sent:${keyed('sent', address)}:${day}`;
  const n = Number(await store(['INCR', sends]));
  if (n === 1) await store(['EXPIRE', sends, '90000']);
  if (n > SENDS_PER_DAY) return false;
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const id = keyed('code', address);
  await store(['EVAL', "redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[2]);return redis.call('DEL',KEYS[2])",
    '2', 'lab6:otp:'+id, 'lab6:otp:tries:'+id, keyed('value:' + code, address), String(CODE_TTL)]);
  await send(address, code);
  return true;
}

const verifyOnce = `
 local stored = redis.call('GET', KEYS[1])
 if not stored then return 0 end
 local tries = redis.call('INCR', KEYS[2])
 if tries == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
 local valid = tries <= tonumber(ARGV[2]) and stored == ARGV[1]
 if valid or tries >= tonumber(ARGV[2]) then redis.call('DEL', KEYS[1], KEYS[2]) end
 if valid then return 1 end
 return 0`;

// One use: a right code is deleted at once; five wrong tries delete it too.
export async function verifyCode(email, code, {store = redis} = {}) {
  const address = normal(email), id = keyed('code', address);
  if (!/^\d{6}$/.test(String(code || ''))) return false;
  // Compare and consume inside Redis so concurrent requests share one decision.
  const result = await store(['EVAL', verifyOnce, '2', 'lab6:otp:' + id,
    'lab6:otp:tries:' + id, keyed('value:' + code, address), String(TRIES), String(CODE_TTL)]);
  return Number(result) === 1;
}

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
export function createAdminHandler({store = redis, isOwner = authorized, logs = privateLogs} = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isOwner(req)) return res.status(401).json({error: 'Owner login required.'});
    if (req.method === 'GET') {
      const {text, custom} = await loadRules(store);
      const events = (await logs('access').catch(() => [])).filter(e => String(e.topic || '').startsWith('research')).map(({at, topic}) => ({at, topic}));
      return res.status(200).json({rules: text, custom, events});
    }
    if (req.method !== 'POST') return res.status(405).json({error: 'method'});
    if (!ORIGINS.includes(req.headers.origin || '')) return res.status(403).json({error: 'origin'});
    const {action, rules, email} = req.body || {};
    if (action === 'test') {
      if (typeof email !== 'string' || email.length > 254) return res.status(400).json({error: 'email'});
      const {text} = await loadRules(store);
      return res.status(200).json(evaluate(parseRules(text).rules, email));
    }
    if (action === 'save') {
      if (typeof rules !== 'string' || rules.length > 8000 || rules.split('\n').length > 300) return res.status(400).json({error: 'Too many rules.'});
      const {rules: parsed, errors} = parseRules(rules);
      if (errors.length) return res.status(400).json({error: 'Rules I could not read', errors});
      const saved = parsed.map(r => {
        const value = r.type === 'email' ? 'sha256:'+hashAddress(r.value) :
          ({domain:'@', sub:'@*.', hash:'sha256:'}[r.type] + r.value);
        return (r.deny ? '!' : '') + value;
      }).join('\n');
      await store(['SET', RULES_KEY, saved]);
      return res.status(200).json({ok: true, rules: saved, custom: true});
    }
    return res.status(400).json({error: 'action'});
  };
}

export default createAdminHandler();
