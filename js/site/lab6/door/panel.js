const url = new URL(location.href);
if (url.searchParams.has('code')) {
  url.searchParams.delete('code');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

const revealWord = document.querySelector('[data-reveal-word]');
if (revealWord) {
  const word = document.getElementById(revealWord.getAttribute('aria-controls'));
  revealWord.hidden = false;
  revealWord.addEventListener('click', () => {
    const visible = word.type === 'password';
    word.type = visible ? 'text' : 'password';
    revealWord.setAttribute('aria-pressed', String(visible));
  });
  addEventListener('pagehide', () => {
    word.type = 'password';
    revealWord.setAttribute('aria-pressed', 'false');
  });
}

const tabs = Array.from(document.querySelectorAll('[role=tab]'));
for (const tab of tabs) {
  const panel = document.getElementById(tab.getAttribute('aria-controls'));
  tab.addEventListener('click', () => {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
    }
  });
  tab.addEventListener('keydown', event => {
    const index = tabs.indexOf(tab);
    const next = {
      ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length],
      ArrowRight: tabs[(index + 1) % tabs.length],
      Home: tabs[0],
      End: tabs.at(-1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    next.click();
    next.focus();
  });
  if (panel.querySelector('[data-mail]')) bindAccess(panel);
}
const invite = document.querySelector('[data-lab6-invite]');
invite?.addEventListener('submit', event => {
  event.preventDefault();
  const status = invite.querySelector('[role=status]');
  const button = invite.querySelector('button');
  const code = invite.elements.code.value;
  void post({step:'invite', code}, status, button, 'Checking…', async response => {
    invite.reset();
    if (response.ok) location.assign('/6/research/');
    else status.textContent = response.status === 400 ? 'Wrong or expired invite.' : 'Try again shortly.';
  });
});

async function post(data, status, button, pending, action) {
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = pending;
  try {
    const response = await fetch('/api/access', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({topic:'research', ...data}),
    });
    if (response.status === 429) status.textContent = 'Please wait before trying again.';
    else await action(response);
  } catch {
    status.textContent = 'Something went wrong. Try again shortly.';
  } finally {
    button.disabled = false;
  }
}

function bindAccess(panel) {
  const form = panel.querySelector('[data-mail]');
  const check = panel.querySelector('[data-code]');
  const status = panel.querySelector('[role=status]');
  let address;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const email = form.elements.email.value.trim();
    void post({email, channel:'internal', step:'send'}, status, form.querySelector('button'), 'Sending…', async response => {
      if (!response.ok) throw Error();
      address = email;
      status.textContent = 'If you’re on the list, check your mail for a pass.';
      check.hidden = false;
      check.elements.code.focus();
    });
  });
  check?.addEventListener('submit', event => {
    event.preventDefault();
    void post({email: address, code: check.elements.code.value, step: 'verify'}, status, check.querySelector('button'), 'Checking…', async response => {
      if (!response.ok) {
        status.textContent = response.status === 400 ? 'Wrong or expired pass. Ask for a new one.' : 'Try again shortly.';
        return;
      }
      status.textContent = 'Opening the room…';
      location.assign('/6/research/');
    });
  });
}

if ('serviceWorker' in navigator) {
  const version = new URL(import.meta.url).searchParams.get('v');
  if (version) void navigator.serviceWorker.register('/6/lab6-door-sw.js?v=' + encodeURIComponent(version), {scope: '/6/'}).catch(() => {});
}

const radio = document.querySelector('[data-lab6-radio]');
if (radio) mountRadio(radio);

function mountRadio(radio) {
  const sound = {};
  let fm, wantsSound = false, startingSound = false;
  let visible = false;
  const active = () => visible && !document.hidden;

  function audioVisibility() {
    if (!sound.fm) return;
    const context = sound.fm.ctx;
    void (active() ? context.resume() : context.suspend()).catch(() => {});
  }

  function stopAudio() {
    wantsSound = false;
    fm?.stopHarbourFm(sound);
    radio.setAttribute('aria-pressed', 'false');
  }

  radio.addEventListener('click', async () => {
    if (wantsSound) {
      stopAudio();
      return;
    }
    if (startingSound) return;
    wantsSound = true;
    startingSound = true;
    try {
      fm ??= await import('./fm.js');
      if (!wantsSound) return;
      if (!fm.startHarbourFm(sound)) throw Error('Audio unavailable');
      radio.setAttribute('aria-pressed', 'true');
      audioVisibility();
    } catch {
      stopAudio();
      radio.textContent = 'Harbour FM unavailable';
    } finally {
      startingSound = false;
    }
  });

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    audioVisibility();
  });
  observer.observe(radio.closest('[data-lab6-scene]') || radio);
  document.addEventListener('visibilitychange', audioVisibility);
  addEventListener('pagehide', stopAudio);
}
