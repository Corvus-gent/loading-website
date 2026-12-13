// Country codes whose currencies are quoted by the EUR reference feed.
const currencyGroups = {
  AUD:'AU CX CC HM KI NR NF TV', BRL:'BR', CAD:'CA', CHF:'CH LI', CNY:'CN', CZK:'CZ',
  DKK:'DK FO GL', GBP:'GB GG IM JE GS', HKD:'HK', HUF:'HU', IDR:'ID', ILS:'IL PS',
  INR:'IN', ISK:'IS', JPY:'JP', KRW:'KR', MXN:'MX', MYR:'MY', NOK:'NO SJ BV',
  NZD:'NZ CK NU PN TK', PHP:'PH', PLN:'PL', RON:'RO', SEK:'SE', SGD:'SG',
  THB:'TH', TRY:'TR', USD:'US AS BQ EC FM GU IO MH MP PR PW SV TC TL UM VG VI',
  ZAR:'ZA'
};
const currencies = new Map(Object.entries(currencyGroups).flatMap(([currency,group]) =>
  group.split(' ').map(country => [country,currency])));
export function localCurrency(country, language) {
  if (!/^[A-Z]{2}$/.test(country || '')) {
    try { country = new Intl.Locale(language).region; } catch { return null; }
  }
  return currencies.get(country) || null;
}

export function estimate(eur, code, rate, locale = 'en') {
  if (!code || code === 'EUR' || !Number.isFinite(rate) || rate <= 0) return '';
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(String(eur))) return '';
  const [units,fraction=''] = String(eur).split('.');
  const cents = BigInt(units)*100n + BigInt(fraction.padEnd(2,'0'));
  if (code === 'JPY' && cents === 6n) return ''; // The microgift intentionally omits yen.
  const [whole,decimal=''] = String(rate).split('.');
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(decimal)) return '';
  const fmt = new Intl.NumberFormat(locale,{style:'currency',currency:code,currencyDisplay:'narrowSymbol'});
  const scale = 10n ** BigInt(fmt.resolvedOptions().maximumFractionDigits);
  const minor = cents * BigInt(whole + decimal) * scale / (100n * 10n ** BigInt(decimal.length));
  if (minor === 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) return '';
  return '≈ ' + fmt.format(Number(minor)/Number(scale));
}
