const status = document.querySelector('[data-plane-status]');

export function requestPlane(worker, action) {
  return new Promise(resolve => {
    const {port1, port2} = new MessageChannel();
    const finish = ready => {
      clearTimeout(timer);
      port1.close();
      resolve(ready);
    };
    const timer = setTimeout(() => finish(false), 8000);
    port1.onmessage = ({data}) => finish(data === true);
    worker.postMessage(action, [port2]);
  });
}

export const planeReady = (async () => {
  if (!navigator.serviceWorker) {
    status.textContent = 'Offline saving is unavailable in this browser.';
    return null;
  }

  try {
    const scope = new URL('/middenstrook', location.origin);
    const existing = await navigator.serviceWorker.getRegistration();
    const registration = existing?.scope === scope.href && existing.active
      ? existing
      : await navigator.serviceWorker.register('/middenstrook/plane/sw.js', {scope: scope.href});
    const active = await activatedWorker(registration);
    if (!active || !await requestPlane(active, 'status')) {
      throw new Error('Offline cache missing');
    }
    status.textContent = 'Saved for offline use in this browser.';
    return active;
  } catch {
    status.textContent = 'Connect and reload to save for offline use.';
    return null;
  }
})();

function activatedWorker(registration) {
  const worker = registration.active || registration.waiting || registration.installing;
  if (!worker || worker.state === 'activated') return Promise.resolve(worker);
  return new Promise(resolve => {
    const finish = () => {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      worker.removeEventListener('statechange', finish);
      resolve(worker.state === 'activated' ? worker : null);
    };
    worker.addEventListener('statechange', finish);
    finish();
  });
}
