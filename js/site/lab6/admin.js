const api = '/api/stats?researchAccess=1';
const element = id => document.getElementById(id);
const say = text => { element('desk-status').textContent = text; };
let invites = [];

const post = (body, url = api) => fetch(url, {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify(body),
});

async function load() {
  const response = await fetch(api, {cache: 'no-store'});
  if (response.status === 401) {
    element('login').hidden = false;
    element('desk').hidden = true;
    return;
  }
  if (!response.ok) throw Error();
  const data = await response.json();
  element('login').hidden = true;
  element('desk').hidden = false;
  element('rules').value = data.rules;
  element('crew-enabled').checked = data.crew;
  invites = data.invites;
  renderInvites();
  const rows = data.activity.map(({date, counts}) => {
    const row = document.createElement('tr');
    for (const value of [date, counts['pass-request'], counts.opened,counts['invite-used'] || 0]) {
      row.insertCell().textContent = value;
    }
    return row;
  });
  element('activity').replaceChildren(...rows);
}

element('owner').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const secret = form.elements.secret.value;
  form.reset();
  void post({secret}, '/api/recap-auth').then(async response => {
    if (!response.ok) {
      say('Sign-in failed.');
      return;
    }
    await load();
    say('Signed in.');
  }).catch(() => say('Access desk unavailable.'));
});

function onSubmit(id, action) {
  element(id).addEventListener('submit', event => {
    event.preventDefault();
    void action(event.currentTarget, event.submitter).catch(() => say('The change could not be saved.'));
  });
}

function renderInvites() {
  const filter = element('invite-search').value.trim().toLowerCase();
  const list = invites.filter(({id}) => id.includes(filter)).map(({id, expires}) => {
    const row = document.createElement('li');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Revoke';
    remove.setAttribute('aria-label', 'Revoke invite ' + id);
    remove.addEventListener('click', async () => {
      try {
        if (!(await post({action:'revoke',id})).ok) throw Error();
        await load();
        say('Invite revoked.');
      } catch {
        say('The invite could not be revoked.');
      }
    });
    row.append(id + ' · ' + new Date(expires).toLocaleDateString() + ' ', remove);
    return row;
  });
  element('invite-list').replaceChildren(...list);
}
element('invite-search').addEventListener('input', renderInvites);
element('copy-invite').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(element('new-invite').value);
    say('Invite copied.');
  } catch {
    element('new-invite').select();
    say('Select and copy the code.');
  }
});
onSubmit('issue', async () => {
  const response = await post({action:'issue'});
  if (!response.ok) throw Error();
  const data = await response.json();
  element('new-invite').value = data.code;
  element('invite-result').hidden = false;
  await load();
  element('new-invite').focus();
});
onSubmit('guest', async form => {
  const response = await post({action:'test',email:form.elements.email.value});
  if (!response.ok) throw Error();
  say((await response.json()).allowed ? 'Eligible for a pass.' : 'No match.');
});
onSubmit('crew', async () => {
  if (!(await post({action: 'crew', enabled: element('crew-enabled').checked})).ok) throw Error();
  say('Crew access saved.');
});
onSubmit('rules-form', async form => {
  const response = await post({action: 'save', rules: form.elements.rules.value});
  if (!response.ok) throw Error();
  form.elements.rules.value = (await response.json()).rules;
  say('Rules saved.');
});
void load().catch(() => say('Access desk unavailable.'));
