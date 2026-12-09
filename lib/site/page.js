const head = '<script src="/js/site/train-preference.js"></script>';
const loader = '<script async data-corvus-loading-tip src="/js/site/loading-tip.generated.js"></script>';
const footer = '<footer data-corvus-shenzhen style="position:relative;text-align:center;padding:1rem;font:normal .8rem/1.5 monospace;background:#0a1013;color:#b5edce"><a href="/shenzhen" style="color:inherit">Served from my own box — work in progress. <span data-shenzhen-clock></span></a> <button type="button" data-train-switch hidden>Train mode</button><small data-train-motto hidden>Built on a train. Works on a train.</small></footer><script type="module" src="/js/site/shenzhen.js"></script>';
export function decoratePage(html) {
  if (typeof html!=='string' || !/^\s*(?:<!doctype\s+html|<html\b)/i.test(html) || html.includes('data-corvus-shenzhen')) return html;
  if (/<head\b[^>]*>/i.test(html)) html=html.replace(/<head\b[^>]*>/i,m=>m+head);
  else html=html.replace(/<meta\b/i,head+'<meta');
  const start = /<body\b[^>]*>/i;
  const content = start.test(html) ? html.replace(start,m=>m+loader) : html.replace(/<\/head>/i,'</head>'+loader);
  if (/<\/body>/i.test(content)) return content.replace(/<\/body>/i,footer+'</body>');
  if (/<\/html>/i.test(content)) return content.replace(/<\/html>/i,footer+'</html>');
  return content+footer;
}
