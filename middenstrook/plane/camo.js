const beacons = ['crow', 'moon', 'sun', 'cloud'];

async function prove(session, goal) {
  await new Promise((success, error) => session.query(goal, {success, error}));
  return new Promise((resolve, reject) => session.answer({
    success: () => resolve(true), fail: () => resolve(false), error: reject, limit: reject,
  }));
}

async function loadProlog() {
  if (window.pl) return window.pl;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/js/vendor/tau-prolog.js';
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return window.pl;
}

export async function openCamo() {
  const [pl, response] = await Promise.all([
    loadProlog(),
    fetch('/middenstrook/plane/camo-lookup.pl', {credentials: 'omit', redirect: 'error'}),
  ]);
  if (!response.ok) throw new Error('CAMO rules unavailable');
  const session = pl.create(2000);
  const rules = await response.text();
  await new Promise((success, error) => session.consult(rules, {success, error}));

  const form = document.querySelector('#camo-puzzle');
  const result = document.querySelector('#camo-result');
  const slots = document.querySelector('#camo-slots');
  const picks = beacons.map((_, index) => {
    const label = document.createElement('label');
    label.textContent = ['First', 'Second', 'Third', 'Fourth'][index];
    const select = document.createElement('select');
    select.add(new Option('Choose', ''));
    for (const beacon of beacons) select.add(new Option(beacon, beacon));
    label.append(select);
    slots.append(label);
    return select;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const order = picks.map(select => select.value);
    if (order.some(beacon => !beacons.includes(beacon))) {
      result.textContent = 'Choose a beacon for every slot.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const solved = await prove(session, 'eclipse_lookup(' + order.join(',') + ').');
      result.textContent = solved ? 'Eclipse decoded. Signal acquired.' : 'That order breaks a clue. Try again.';
    } catch {
      result.textContent = 'The Prolog checker could not finish. Try again.';
    } finally {
      button.disabled = false;
    }
  });
  form.hidden = false;
}
