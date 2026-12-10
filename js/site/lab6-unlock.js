// Lab 6 unlock: email → one-time pass (6-digit code) by mail → full research room.
// Used by the gate (research-gate.js) and /6/research/cv/. Server: api/access.js.
{
  const mailForm = document.getElementById('unlock-email');
  const codeForm = document.getElementById('unlock-code');
  const status = document.getElementById('unlock-status');
  let email = '';
  const say = (text, bad = false) => { status.textContent = text; status.style.color = bad ? '#ff8c8c' : ''; };
  const post = body => fetch('/api/access', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, credentials: 'same-origin',
    body: JSON.stringify({topic: 'research', ...body}),
  });

  mailForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = mailForm.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    say('Sending…');
    try {
      email = mailForm.elements.email.value.trim();
      const r = await post({email});
      if (r.status === 429) return say('Too many requests. Try again in an hour.', true);
      if (!r.ok) throw new Error(String(r.status));
      say(`If ${email} is on the guest list, a 6-digit pass is on its way. Otherwise Gabe gets your request.`);
      codeForm.hidden = false;
      codeForm.elements.code.focus();
    } catch {
      say('That did not go through. Try again, or email hello@corvus.gent.', true);
    } finally { button.disabled = false; }
  });

  codeForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = codeForm.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    say('Checking…');
    try {
      const r = await post({email, code: codeForm.elements.code.value.trim(), step: 'verify'});
      if (r.status === 429) return say('Too many tries. Try again in an hour.', true);
      if (!r.ok) return say('Wrong or expired pass. Check the mail, or ask for a new one.', true);
      say('You’re in. Opening the VIP room…');
      location.assign((await r.json()).next || '/6/research/');
    } catch {
      say('That did not go through. Try again.', true);
    } finally { button.disabled = false; }
  });
}
