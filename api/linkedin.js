// Gabe's own LinkedIn positions and education, through LinkedIn's EU data portability API.
// Needs LINKEDIN_TOKEN. Without it, or when LinkedIn fails, the CV keeps its built-in text.
const pick = (o, ...names) => { const k = Object.keys(o).find(k => names.includes(k.toLowerCase().replace(/[^a-z]/g, ''))); return k ? String(o[k] ?? '').trim() : ''; };
const M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const when = s => { const y = +(s.match(/\d{4}/)?.[0] || 0), m = M.indexOf(s.slice(0, 3).toLowerCase()); return y * 12 + Math.max(0, m); };

export async function domain(name, token, get = fetch) {
  const rows = [];
  for (let start = 0; start < 10; start++) { // LinkedIn says: keep paging until it answers "no data"
    const r = await get(`https://api.linkedin.com/rest/memberSnapshotData?q=criteria&domain=${name}&start=${start}`, { headers: { Authorization: `Bearer ${token}`, 'Linkedin-Version': '202312' }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) break;
    if (!r.ok) throw new Error(`LinkedIn answered ${r.status}`);
    const data = await r.json(), got = data.elements?.flatMap(e => e.snapshotData || []) || [];
    if (!got.length) break; rows.push(...got);
    if (!data.paging?.links?.some(l => l.rel === 'next')) break;
  }
  return rows;
}
// Only these fields ever leave this function.
export const shape = (positions, education) => ({
  positions: positions.map(p => ({ title: pick(p, 'title'), company: pick(p, 'companyname', 'company'), place: pick(p, 'location'), from: pick(p, 'startedon', 'startdate'), to: pick(p, 'finishedon', 'enddate'), text: pick(p, 'description') })).filter(p => p.title || p.company).sort((a, b) => !!a.to - !!b.to || when(b.from) - when(a.from)),
  education: education.map(e => ({ school: pick(e, 'schoolname', 'school'), degree: pick(e, 'degreename', 'degree'), from: pick(e, 'startdate', 'startedon'), to: pick(e, 'enddate', 'finishedon') })).filter(e => e.school).sort((a, b) => when(b.from) - when(a.from))
});
const reply = (body, status, cache) => new Response(body && JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } });
export async function GET() {
  const token = process.env.LINKEDIN_TOKEN;
  if (!token) return reply(null, 204, 'no-store');
  try {
    const [p, e] = await Promise.all([domain('POSITIONS', token), domain('EDUCATION', token)]), out = shape(p, e);
    if (!out.positions.length) return reply(null, 204, 'no-store');
    return reply(out, 200, 'public, s-maxage=900, stale-while-revalidate=86400');
  } catch (err) { console.error('linkedin', err.message); return reply({ error: 'LinkedIn is not answering' }, 502, 'no-store'); }
}
