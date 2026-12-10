// Runs at the start of the head, before media tags and page scripts.
(() => {
  const url = new URL(location.href);
  let stored;
  try { stored = localStorage.getItem('corvus.train'); } catch {}
  const preference = url.searchParams.get('train') ?? stored;
  const connection = navigator.connection;
  const train = preference == null
    ? Boolean(connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType))
    : preference === '1';
  document.documentElement.dataset.train = train ? 'on' : 'off';
  if (!train) return;
  const policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "img-src data:; media-src 'none'; frame-src 'none'; object-src 'none'; font-src 'none'";
  document.head.append(policy);
  const css = document.createElement('style');
  css.textContent = 'html[data-train=on] :is(video,audio,iframe,canvas,object,embed,svg,img){display:none!important}html[data-train=on] *{background-image:none!important;animation:none!important;transition:none!important}';
  document.head.append(css);
})();
