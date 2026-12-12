export default async function supportRates(req,res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow','GET, HEAD');
    return res.status(405).end();
  }
  res.setHeader('Cache-Control','no-store');
  try {
    const response = await fetch('https://api.frankfurter.app/latest?from=EUR',{signal:AbortSignal.timeout(4500)});
    if (!response.ok) throw Error('Rates unavailable');
    const {base,rates,date} = await response.json();
    if (base !== 'EUR' || !rates || !Object.keys(rates).length ||
        !Object.entries(rates).every(([iso,rate]) => /^[A-Z]{3}$/.test(iso) && Number.isFinite(rate) && rate > 0)) throw Error('Invalid rates');
    res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
    res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=43200');
    return res.status(200).json({base,date,rates});
  } catch {
    return res.status(503).json({error:'Currency estimates unavailable'});
  }
}
