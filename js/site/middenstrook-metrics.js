import { analyticsAllowed } from '../analytics-consent.js';

// Use the site's consent-gated PostHog client even if it is still starting.
export function raceMetric(props) {
  if (!analyticsAllowed()) return;
  if (window.corvusRaceMetric) window.corvusRaceMetric(props);
  else (window.corvusRaceQueue ||= []).push(props);
}

if (location.pathname.replace(/\/$/, '') === '/middenstrook') {
  const match = /^#e40-(warm|control)$/.exec(location.hash);
  const arm = match?.[1] || 'direct';
  if (match) history.replaceState(history.state, '', location.pathname + location.search);
  const image = document.querySelector('img[src="/middenstrook.gif"]');
  image?.decode().then(() => {
    if (image.currentSrc !== image.src || !analyticsAllowed()) return;
    const entry = performance.getEntriesByName(image.src, 'resource').at(-1);
    let result = 'unknown';
    if (entry?.deliveryType === 'cache' || (entry?.transferSize === 0 && entry.decodedBodySize > 0)) result = 'hit';
    else if (entry?.transferSize > 0 && entry.encodedBodySize > 0) result = 'transfer';
    raceMetric({stage:'view', arm, result, ready_ms: Math.round(performance.now())});
    // Load measurement after the GIF, so the SDK never blocks the image.
    import('../analytics.js?v=20261209e40').catch(() => {});
  }).catch(() => {});
}
