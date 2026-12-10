export const SHENZHEN_DEPARTURE = '2026-12-15T00:00:00+01:00';
const clock = globalThis.document?.querySelector('[data-shenzhen-clock]');
if (clock) {
  function draw() {
    const seconds = Math.max(0, Math.ceil((Date.parse(SHENZHEN_DEPARTURE) - Date.now()) / 1000));
    const days = Math.floor(seconds/86400);
    const hours = Math.floor(seconds/3600)%24;
    const minutes = Math.floor(seconds/60)%60;
    clock.textContent = seconds ? days+'d '+hours+'h '+minutes+'m '+seconds%60+'s to Shenzhen' : 'Wheels up.';
    if (seconds) setTimeout(draw,1000);
  }
  draw();
}

const switcher = globalThis.document?.querySelector('[data-train-switch]');
if (switcher && !document.querySelector('#train')) {
  const enabled = document.documentElement.dataset.train === 'on';
  switcher.hidden = false;
  switcher.setAttribute('aria-pressed',String(enabled));
  document.querySelector('[data-train-motto]').hidden = !enabled;
  switcher.onclick = () => {
    const value = enabled ? '0' : '1';
    try { localStorage.setItem('corvus.train',value); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('train',value);
    location.replace(url);
  };
}
