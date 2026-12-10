// Public stats per day (Brussels time). Past days cached a week, today five minutes.
import sections from "./_stats-sections.js";
import { redis, connected } from "./_redis.js";
import { hogql, posthogReady, REAL } from "./_posthog.js";

const FIRST = "2026-11-02";
const tzDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(d);

async function handler(req, res) {
  if (req.query.court === "gallery" || req.query.court === "manage") return (await import("./_court/handler.js")).default(req, res);
  if (req.query.recapChat === "1") return (await import("./_recap-chat.js")).default(req, res);
  if (req.query.recap) return (await import("./_recap.js")).default(req, res);
  if (req.query.weekAuth === "1") return (await import("./_week-auth.js")).default(req, res);
  if (req.query.weekItinerary === "1") return res.status(410).json({error:"Use /api/recap."});
  if(req.query.leadhunter === "1") return (await import("./_leads/handler.js")).default(req,res);
  if (req.query.oli) return (await import("./_oli/handler.js")).default(req, res);
  if(req.query.storageAudit==="1")return (await import('./_storage-audit.js')).default(req,res);
  if(req.query.cvSocial === "1") return (await import("./_cv-social.js")).default(req,res);
  if(req.query.creature === "1") return (await import("./_curious-creature.js")).default(req,res);
  if(req.query.curiosityVision === "1") return (await import("./_curiosity-vision.js")).default(req,res);
  if(req.query.worldcraft === "1") return (await import("./_worldcraft.js")).default(req,res);
  if(req.query.legion === "1") return (await import("./_legion/handler.js")).default(req,res);
  if(req.query.compoundSummary === "1") return (await import("./_compound-v2/summary.js")).default(req,res);
  if(req.query.og === "1" || req.query.ogPage === "1") return (await import("./_og/handler.js")).default(req,res);
  if(req.query.compoundV2 === "1") return (await import("./_compound-v2/handler.js")).default(req,res);
  if(req.query.live === "1") return (await import("./_live.js")).default(req,res);
  if(req.query.build === "1") return (await import("./_build-stats.js")).default(req,res);
  if(req.query.support === "1") return (await import("./_support.js")).default(req,res);
  if(req.query.plethora === "1") return (await import("./_plethora.js")).default(req,res);
  if(req.query.battle === "1") return (await import("./_battle.js")).default(req,res);
  if(req.query.nameVote === "1") return (await import("./_name-vote.js")).default(req,res);
  if(req.query.compound === "1") return (await import("./_compound/handler.js")).default(req,res);
  if(req.query.hack === "1") return (await import("./_hack.js")).default(req,res);
  if(req.query.report==='1')return (await import('./_report.js')).default(req,res);
  if(req.query.notice==='1')return (await import('./_visitor-counts.js')).noticeOK(req,res);
  if(req.query.healthMetrics==="1")return (await import('./_health-metrics.js')).default(req,res);
  if(req.query.healthHistory==="1")return (await import('./_health-history.js')).default(req,res);
  if(req.query.health==="1")return (await import('./_health.js')).default(req,res);
  if(req.query.snapJob==="1")return (await import('./_stats-snap.js')).job(req,res);
  if(req.query.sf === "1") return (await import("./_sf.js")).default(req,res);
  if(req.query.hit === "1") return (await import("./_hit.js")).default(req,res);
  if(req.query.middenstrookVisits === "1") return (await import("./_middenstrook-visits.js")).default(req,res);
  if (req.query.lab6Health === "1") {
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=30");
    if (req.method !== "GET") return res.status(405).end();
    const {redisHealth} = await import("./_redis.js");
    const {ready} = await redisHealth();
    return res.status(ready ? 200 : 503).json({ready});
  }
  if(req.query.researchAccess === "1") return (await import("./_research-access.js")).default(req,res);
  if(req.query.game === "1") return (await import("./_game.js")).default(req,res);
  if(["1", "beacon"].includes(req.query.observability)) return (await import("./_observability.js")).default(req,res);
  if(req.query.section === "coffee") return (await import("./_coffee.js")).default(req,res);
  if(req.query.section) return sections(req,res);
  if(req.query.page)return (await import('./_stats-snap.js')).default(req,res);
  if (!connected() || !posthogReady()) return res.status(503).json({ error: "stats not connected yet" });
  const today = tzDay();
  let day = String((req.query && req.query.day) || today);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < FIRST || day > today) day = today;
  res.setHeader("Cache-Control", day === today ? "public, max-age=60" : "public, max-age=86400");
  try {
    const key = `stats:v5:${day}`;
    let body = await redis(["GET", key]);
    if (!body) {
      const {dailyTasks,counters}=await import('./_stats-daily.js');
      const parts=await Promise.all([...Object.values(dailyTasks(day)).map(task=>task()),counters(day)]);
      const data=Object.assign({day,first:FIRST,today,updated:new Date().toISOString()},...parts);
      body = JSON.stringify(data);
      await redis(["SET", key, body, "EX", day === today ? "300" : String(7 * 86400)]);
    }
    return res.status(200).send(body);
  } catch {
    return res.status(500).json({ error: "stats error" });
  }
}

export default async function guarded(req,res){try{return await handler(req,res);}catch{await (await import('./_function-errors.js')).recordError('stats','unhandled');return res.status(503).json({error:'service unavailable'});}}
