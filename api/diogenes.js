// Diogenes at the curtain: a short, public-facts-only chat. Nothing is stored.
import {flyweight as caps, budget} from '../lib/diogenes/budget.js';
import {dailyIPHash, rateLimit} from './_privacy.js';
import {answerCrow} from '../lib/diogenes/flyweight-crow.js';
import {readQuestion} from '../js/site/flyweight-crow.js';
import {PERSONAS, fallbackReply} from '../lib/diogenes/knowledge.js';

const clean = (value, max) => typeof value === 'string' ? value.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ').trim().slice(0, max) : '';

export function createHandler({send = fetch, count = budget, limit = rateLimit, ip = dailyIPHash, key = () => process.env.DIOGENES_OPENAI_API_KEY || process.env.OPENAI_API_KEY, model = () => process.env.DIOGENES_MODEL || 'gpt-4.1-mini'} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.query?.health === '1') {
      return res.status(200).json({configured: Boolean(key()), model: model()});
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({error: 'Speak with a POST.'}); }
    const origins = ['https://corvus.gent', 'https://www.corvus.gent', ...['VERCEL_URL', 'VERCEL_BRANCH_URL'].map(k => process.env[k] && 'https://' + process.env[k])];
    if (!origins.includes(req.headers.origin) || !String(req.headers['content-type'] || '').startsWith('application/json')) return res.status(403).json({error: 'Diogenes only talks at the curtain.'});
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    const flyweight = body.tier === 'flyweight';
    const persona = body.persona === 'gabe' ? 'gabe' : 'diogenes';
    const messages = (Array.isArray(body.messages) ? body.messages : []).slice(flyweight ? -caps.messages : -10)
      .map(m => ({role: m?.role === 'assistant' ? 'assistant' : 'user', content: clean(m?.content, caps.characters)}))
      .filter(m => m.content);
    const last = messages.filter(m => m.role === 'user').at(-1);
    if (!last) return res.status(400).json({error: 'Say something first.'});
    let used;
    let attempted = false;
    async function answer(reply, mode, usage) {
      if (!flyweight) return res.status(200).json({reply, mode});
      if (used == null) try { used = await count(); } catch { used = null; }
      const completion = usage?.completion_tokens ?? (attempted ? null : 0);
      return res.status(200).json({reply, mode, xray:{
        mode: mode === 'crow' || mode === 'scripted' ? 'scripted' : mode,
        promptTokens: usage?.prompt_tokens ?? (attempted ? null : 0),
        completionTokens: completion, callsToday: used, dailyLimit: caps.daily,
        completionLimit: caps.tokens, completionShare: completion == null ? null : completion / caps.tokens,
        dailyShare: used == null ? null : used / caps.daily
      }});
    }
    if (flyweight && messages.at(-1)?.role === 'user') {
      const reply = answerCrow(last.content);
      if (reply) return answer(reply, 'crow');
    }
    // Ordinary follow-ups see the expanded meaning of earlier compact questions.
    if (flyweight) for (const message of messages) {
      if (message.role === 'user') message.content = readQuestion(message.content)?.phrase ?? message.content;
    }
    const turn = messages.filter(m => m.role === 'user').length - 1;
    const selectedModel = flyweight ? process.env.DIOGENES_FLYWEIGHT_MODEL : model();
    const scripted = (mode='fallback') => answer(fallbackReply(last.content, turn), mode);
    if (flyweight && (!selectedModel || !key())) return scripted('scripted');
    try {
      if (!await limit('diogenes:hour:' + ip(req, 'diogenes'), 30, 3600) || !await limit('diogenes:global', 3000, 86400))
        return res.status(429).json({reply: 'My lantern needs oil. Come back in a while, or enter the realm.', mode: 'resting'});
      if (flyweight) {
        used = await count(true);
        if (used < 0) { used = caps.daily; return scripted(); }
      }
    } catch { /* No Redis: answer with the scripted lines only. */ return scripted(); }
    if (!key()) return scripted();
    try {
      attempted = true;
      const r = await send('https://api.openai.com/v1/chat/completions', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json'},
        body: JSON.stringify(flyweight ? {
          model: selectedModel, max_completion_tokens: caps.tokens,
          messages: [{role: 'system', content: "You are Diogenes × Gabe, Flyweight, an AI character on Gabriel's E40 arcade page. Answer in the visitor's language, in one or two short sentences. Be direct, curious and dry. You are not the real Gabriel."}, ...messages],
        } : {model: selectedModel, max_tokens: 160, temperature: 0.8, messages: [{role: 'system', content: PERSONAS[persona]}, ...messages]})
      });
      if (!r.ok) throw Error('model');
      const data = await r.json();
      const reply = clean(data?.choices?.[0]?.message?.content, 700);
      if (!reply) throw Error('empty');
      return answer(reply, 'llm', data.usage);
    } catch {
      return scripted();
    }
  };
}
export default createHandler();
