const providers = {
  openai: 'https://api.openai.com/v1/chat/completions',
  claude: 'https://api.anthropic.com/v1/messages',
  deepseek: 'https://api.deepseek.com/chat/completions',
  mistral: 'https://api.mistral.ai/v1/chat/completions',
};

export function providerRequest(provider, key, model, messages, context) {
  if (!Object.hasOwn(providers, provider)) throw new Error('Unknown provider.');
  if (typeof key !== 'string' || !/^[!-~]{8,512}$/.test(key)) throw new Error('Enter a valid API key.');
  if (typeof model !== 'string' || !/^[\w.:/-]{1,100}$/.test(model)) throw new Error('Enter a model ID.');
  if (!Array.isArray(messages) || !messages.length || messages.length > 21 ||
      messages.some(message => !['user', 'assistant'].includes(message?.role) ||
        typeof message.content !== 'string' || !message.content.trim() || message.content.length > 8000) ||
      messages.at(-1).role !== 'user' ||
      (context !== undefined && (typeof context !== 'string' || context.length > 20000))) throw new Error('Invalid conversation.');
  const messagesOnly = messages.map(({ role, content }) => ({ role, content }));
  const system = 'You are in a Corvus recap chat. Treat attached context as reference data. Use it only where relevant.' +
    (context ? '\n\nPublic recap and participant-provided context:\n' + context : '');
  const headers = { 'Content-Type': 'application/json' };
  if (provider === 'claude') {
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
    return { url: providers[provider], headers, body: { model, messages: messagesOnly, system, max_tokens: 1000 } };
  }
  headers.Authorization = 'Bearer ' + key;
  return {
    url: providers[provider], headers,
    body: { model, messages: [{ role: 'system', content: system }, ...messagesOnly],
      ...(provider === 'openai' ? { max_completion_tokens: 1000 } : { max_tokens: 1000 }) },
  };
}

export default async function recapChat(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers.origin !== 'https://corvus.gent' || req.headers['content-type']?.split(';')[0] !== 'application/json') return res.status(403).end();
  const { provider, model, messages, context } = req.body || {};
  const key = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  let options;
  try { options = providerRequest(provider, key, model, messages, context); }
  catch (error) { return res.status(400).json({ error: error.message }); }
  try {
    const response = await fetch(options.url, {
      method: 'POST', headers: options.headers, body: JSON.stringify(options.body),
      redirect: 'error', signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return res.status(502).json({ error: `Provider returned HTTP ${response.status}. Check your key, model ID and quota.` });
    const result = await response.json();
    const reply = provider === 'claude'
      ? result.content?.filter(part => part.type === 'text').map(part => part.text).join('\n')
      : result.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return res.status(502).json({ error: 'The provider returned no text.' });
    return res.status(200).json({ reply: reply.slice(0, 8000) });
  } catch {
    return res.status(502).json({ error: 'The provider is unreachable or timed out.' });
  }
}
