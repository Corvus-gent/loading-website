import { parsePath } from './model.js';

const $ = id => document.getElementById(id);
const defaults = { openai: 'gpt-5-mini', claude: 'claude-sonnet-4-6', deepseek: 'deepseek-chat', mistral: 'mistral-small-latest', ollama: '' };
const period = new URL(location.href).searchParams.get('period');
const route = period ? parsePath('/recap/' + period) : null;
const messages = [];
let publicContext = '';
let busy = false;
const report = text => { $('status').textContent = text; };
const context = () => [$('include-recap').checked ? publicContext : '', $('notes').value.trim()].filter(Boolean).join('\n\n').slice(0, 20000);

function providerChanged() {
  const provider = $('provider').value;
  const local = provider === 'ollama';
  $('model').value = defaults[provider];
  $('key').value = '';
  $('key-row').hidden = local;
  $('ollama-help').hidden = !local;
}
$('provider').onchange = providerChanged;
providerChanged();

function render() {
  $('messages').replaceChildren(...messages.map(({ role, content }) => {
    const item = document.createElement('li');
    const label = document.createElement('strong');
    label.textContent = role === 'user' ? 'You' : 'Model';
    const text = document.createElement('p');
    text.style.whiteSpace = 'pre-wrap';
    text.textContent = content;
    item.append(label, text);
    return item;
  }));
}

async function loadContext() {
  if (!route) {
    $('include-recap').checked = false;
    $('include-recap').disabled = true;
    return;
  }
  try {
    const response = await fetch('/api/recap?period=' + encodeURIComponent(period), { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const { week } = await response.json();
    const parts = [route.path, week.title];
    if (route.kind === 'week') {
      parts.push(week.goal, ...Object.entries(week.days).map(([date, day]) => date + ' · ' + day.title));
    } else {
      const day = week.days[route.date];
      parts.push(day?.title);
      for (const [key, hour] of Object.entries(day?.hours || {})) {
        if (route.hour && key !== route.hour) continue;
        if (['public', 'placeholder'].includes(hour.status)) parts.push(key + ':00 · ' + hour.line);
      }
    }
    publicContext = parts.filter(Boolean).join('\n');
    $('recap-status').textContent = 'Public context loaded from ' + route.path;
  } catch { $('recap-status').textContent = 'Public recap context is unavailable.'; }
}

async function send(provider, model, history, supplied) {
  if (provider === 'ollama') {
    const response = await fetch('http://localhost:11434/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, stream: false, messages: [
        ...(supplied ? [{ role: 'system', content: 'Reference context:\n' + supplied }] : []), ...history,
      ] }), signal: AbortSignal.timeout(90000),
    }).catch(() => { throw new Error('Could not connect to local Ollama. Check that Ollama is running and allows this origin.'); });
    if (!response.ok) throw new Error('Ollama returned HTTP ' + response.status + '. Check the installed model ID.');
    return (await response.json()).message?.content;
  }
  const response = await fetch('/api/recap-chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + $('key').value.trim() },
    body: JSON.stringify({ provider, model, messages: history, context: supplied }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result.reply;
}

$('compose').onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  const text = $('message').value.trim(), model = $('model').value.trim();
  if (!text || !model) return report('Enter a model ID and message.');
  busy = true;
  $('send').disabled = $('clear').disabled = true;
  report('Waiting for model…');
  const next = { role: 'user', content: text };
  try {
    const reply = await send($('provider').value, model, [...messages.slice(-20), next], context());
    if (!reply?.trim()) throw new Error('The model returned no text.');
    messages.push(next, { role: 'assistant', content: reply.slice(0, 8000) });
    $('message').value = '';
    render();
    report('');
  } catch (error) { report(error.message); }
  finally { busy = false; $('send').disabled = $('clear').disabled = false; }
};
$('clear').onclick = () => { messages.length = 0; render(); report('Chat cleared.'); };
async function copy(value, message) {
  try { await navigator.clipboard.writeText(value); report(message); }
  catch { report('Clipboard unavailable in this browser.'); }
}
$('copy').onclick = () => copy([context(), ...messages.map(item => item.role + ': ' + item.content)].filter(Boolean).join('\n\n'), 'Context and chat copied.');
$('share').onclick = () => copy(location.href, 'Chat link copied. Recipients connect their own model.');
await loadContext();
