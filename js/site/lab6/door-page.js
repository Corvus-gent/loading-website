import version from './door-version.js';

const asset = path => `/lab6/${path}?v=${version}`;
const escaped = text => text.replace(/[&"<>]/g, c => ({'&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;'}[c]));
const message = {
  code: 'Your word is ready. Press Enter.',
  wrong: 'The door stayed closed. Check the word and try again.',
  link: 'This access link is invalid or has expired.',
};
const panel = (id, description, hidden) => `
<div role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}"${hidden ? ' hidden' : ''}>
  <p>${description}</p>
  <form data-mail method="post" action="/api/access">
    <input type="hidden" name="topic" value="research">
    <label for="email-${id}">Email</label>
    <div class="form-row">
      <input id="email-${id}" name="email" type="email" autocomplete="email" required maxlength="254">
      <button>Send a pass</button>
    </div>
  </form>
  <form data-code hidden method="post" action="/api/access">
    <input type="hidden" name="topic" value="research">
    <input type="hidden" name="step" value="verify">
    <label for="pass-${id}">Six-digit pass</label>
    <div class="form-row">
      <input id="pass-${id}" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
      <button>Verify pass</button>
    </div>
  </form>
  <p class="status" role="status"></p>
</div>`;

function wordForm(word, manual) {
  if (!word && !manual) return '<a href="/research">Enter a password</a>';
  const action = manual ? '/research' : '/6/research';
  const label = manual ? 'Password' : 'Access code';
  const attributes = manual ? 'autocomplete="current-password"' : `autocomplete="off" readonly value="${escaped(word)}"`;
  const reveal = word ? '<button class="word-reveal" data-reveal-word type="button" aria-label="Show access code" aria-controls="word" aria-pressed="false" hidden><span class="word-eye" aria-hidden="true"></span></button>' : '';
  return `<form method="post" action="${action}">
    <label for="word">${label}</label>
    <div class="form-row">
      <div class="word-field">
        <input id="word" name="key" type="password" maxlength="200" required ${attributes}>
        ${reveal}
      </div>
      <button class="word-submit"${word ? ' autofocus' : ''}>Enter</button>
    </div>
  </form>`;
}

export function doorPage(note, word, nonce, manual = false) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#0b0e2a">
  <title>Lab 6 · Corvus</title>
  <link rel="stylesheet" href="${asset('door.css')}">
</head>
<body>
<header class="door-header">
  <a href="/">Corvus</a>
  <button type="button" data-lab6-radio aria-pressed="false">Harbour FM</button>
</header>
<main>
  <figure class="scene" data-lab6-scene>
    <div class="scene-frame">
      <picture>
        <source media="(min-width:724px)" srcset="${asset('door-wide.png')}" width="640" height="360">
        <img src="${asset('door-narrow.png')}" width="400" height="472" fetchpriority="high"
          alt="A red door on a rainlit harbour, under a gold Lab 6 sign.">
      </picture>
    </div>
  </figure>
  <div class="door-panels">
    <dialog open class="door-card" aria-labelledby="door-title">
      <h1 id="door-title">Lab 6</h1>
      <p class="status" role="status">${message[note] || (manual ? 'Enter your Lab 6 password.' : 'Open an access link or sign in.')}</p>
      ${wordForm(word, manual)}
    </dialog>
    <section class="door-card" aria-labelledby="members-title">
      <h2 id="members-title">Members</h2>
      <div class="tabs" role="tablist" aria-label="Membership">
        <button type="button" role="tab" id="tab-internal" aria-controls="panel-internal" aria-selected="true">Internal</button>
        <button type="button" role="tab" id="tab-external" aria-controls="panel-external" aria-selected="false" tabindex="-1">External</button>
      </div>
      ${panel('internal', 'Use your @corvus.gent address.', false)}
      <div role="tabpanel" id="panel-external" aria-labelledby="tab-external" hidden>
        <p>Use an invite from your host.</p>
        <form data-lab6-invite method="post" action="/api/access">
          <input type="hidden" name="topic" value="research">
          <input type="hidden" name="step" value="invite">
          <label for="guest-invite">Invite code</label>
          <div class="form-row">
            <input id="guest-invite" name="code" type="password" maxlength="64" autocomplete="off" required>
            <button>Use invite</button>
          </div>
          <p class="status" role="status"></p>
        </form>
      </div>
      <details><summary>Not on the list yet?</summary><p>Ask your host for an invite.</p></details>
      <noscript><p>Enable JavaScript to request a pass or use an invite.</p></noscript>
    </section>
  </div>
  <footer><a href="/research/middenstrook">Public research</a></footer>
</main>
<script type="module" nonce="${nonce}" src="${asset('door/panel.js')}"></script>
<script type="module" nonce="${nonce}" src="${asset('door/loop.js')}"></script>
</body>
</html>`;
}
