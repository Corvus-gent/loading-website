import {packQuestion} from './flyweight-crow.js';
import {flyweight} from './flyweight-limits.js';
const form = document.querySelector('#chat');
const question = document.querySelector('#question');
const send = form.querySelector('button');
const status = document.querySelector('#chat-status');
const dialogue = document.querySelector('#dialogue');
let history = [];

function show(speaker, content) {
  const turn = document.createElement('p');
  const label = document.createElement('strong');
  label.textContent = speaker + ' · ';
  turn.append(label, document.createTextNode(content));
  dialogue.append(turn);
  dialogue.scrollTop = dialogue.scrollHeight;
}

send.disabled = false;
form.addEventListener('submit', async event => {
  event.preventDefault();
  const content = question.value.trim();
  if (send.disabled || !content) return;
  send.disabled = true;
  question.readOnly = true;
  status.textContent = 'Diogenes is thinking…';
  const messages = [...history, {role:'user', content:packQuestion(content)}].slice(-flyweight.messages);
  try {
    const response = await fetch('/api/diogenes', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({persona:'diogenes', tier:'flyweight', messages}),
      signal:AbortSignal.timeout(20000), cache:'no-store',
    });
    if (response.status === 429) {
      status.textContent = 'Diogenes is resting. Try again later.';
      return;
    }
    if (!response.ok) throw new Error('Chat unavailable');
    const {reply, mode, xray} = await response.json();
    if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty reply');
    show('You', content);
    show(mode === 'crow' ? 'Flyweight · Crow Code' : mode === 'fallback' || mode === 'scripted' ? 'Flyweight · scripted' : 'Flyweight · LLM', reply);
    if (xray) {
      const details = document.createElement('details');
      const heading = document.createElement('summary');
      heading.textContent = 'X-ray';
      const report = document.createElement('p');
      const pct = n => n == null ? 'unavailable' : (n * 100).toFixed(1) + '%';
      report.textContent = [xray.mode, 'Prompt tokens ' + (xray.promptTokens ?? 'unavailable'),
        'Completion tokens ' + (xray.completionTokens ?? 'unavailable') + ' / ' + xray.completionLimit + ' (' + pct(xray.completionShare) + ')',
        'Model calls today (UTC) ' + (xray.callsToday ?? 'unavailable') + ' / ' + xray.dailyLimit + ' (' + pct(xray.dailyShare) + ')'].join(' · ');
      details.append(heading, report);
      dialogue.append(details);
    }
    history = [...messages, {role:'assistant', content:reply}].slice(-flyweight.messages);
    status.textContent = '';
    question.value = '';
  } catch {
    status.textContent = 'No reply received. Your question is ready to retry.';
  } finally {
    send.disabled = false;
    question.readOnly = false;
  }
});
