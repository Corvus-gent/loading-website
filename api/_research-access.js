// Lab 6 research room (corvus.gent/6/research) · access by email.
// @corvus.gent  -> one-time code by mail -> signed cookie, straight in.
// anyone else   -> request mailed to RESEARCH_APPROVER (default hello@corvus.gent) with an Accept button
//               -> Accept (a POST, so mail scanners can't approve) mails the requester a 30-day entry link.
// Env: RESEARCH_SECRET or REDIS_PRIVACY_SEED (signing), RESEND_API_KEY, optional RESEARCH_APPROVER, LOGIN_FROM.
import crypto from "node:crypto";
import { connected, redis } from "./_redis.js";
import { ORIGINS, dailyIPHash, rateLimit, appendPrivateLog } from "./_privacy.js";
import { sendCode } from "./_login-mail.js";
import { signResearch, verifyResearch, researchCookie, researchSecret, RESEARCH_PATH } from "../research-token.js";

const SITE = "https://corvus.gent";
const EMAIL = /^[^@\s<>"']+@[^@\s<>"']+\.[^@\s<>"']+$/;
const INTERNAL = /^[a-z0-9._%+-]+@corvus\.gent$/i;
const approver = () => process.env.RESEARCH_APPROVER || "hello@corvus.gent";
const sha = v => crypto.createHash("sha256").update(String(v) + (researchSecret())).digest("hex");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function mail(to, subject, text, html) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.LOGIN_FROM || "corvus <login@corvus.gent>", to: [to], subject, text, html }),
  });
  if (!r.ok) throw new Error("mail failed");
}

const button = (href, label) => `<a href="${esc(href)}" style="display:inline-block;background:#ffd76a;color:#1a1206;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">${esc(label)}</a>`;
const shell = inner => `<div style="font:15px/1.5 system-ui,sans-serif;background:#060509;color:#efe7d2;padding:32px"><p style="font:12px Georgia,serif;letter-spacing:.5em;color:#bfa457;margin:0 0 18px">LAB · 6</p>${inner}<p style="color:#8a8170;font-size:12px;margin-top:28px">— the crow · corvus.gent</p></div>`;

function page(res, status, title, line, extra = "") {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(status).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;background:#060509;color:#efe7d2;font:16px system-ui,sans-serif;padding:24px;box-sizing:border-box"><div><p style="font:12px Georgia,serif;letter-spacing:.6em;color:rgba(255,215,106,.6)">LAB · 6</p><h1 style="font:italic 400 30px Georgia,serif">${esc(title)}</h1><p style="color:rgba(239,231,210,.65)">${esc(line)}</p>${extra}</div>`);
}

// GET ?approve=<t>  -> confirm page with a POST button (link scanners only GET).
// POST ?approve=<t> -> grant: mail the requester their entry link.
async function approve(req, res) {
  const token = String(req.query.approve || "");
  if (!/^[a-f0-9]{64}$/.test(token)) return page(res, 400, "Bad link", "This approval link is not valid.");
  const key = `research:req:${token}`;
  if (req.method === "GET") {
    const raw = await redis(["GET", key]);
    if (!raw) return page(res, 410, "Already handled or expired", "Approval links work once and last 14 days.");
    const { email } = JSON.parse(raw);
    return page(res, 200, "Give access?", `${email} asked to see the research room.`,
      `<form method="post"><button style="background:#ffd76a;color:#1a1206;border:0;border-radius:999px;padding:12px 24px;font-weight:600;font-size:15px;cursor:pointer">Accept</button></form>`);
  }
  const raw = await redis(["GETDEL", key]);
  if (!raw) return page(res, 410, "Already handled or expired", "Approval links work once and last 14 days.");
  const { email } = JSON.parse(raw);
  const link = `${SITE}/api/access?grant=research&enter=${encodeURIComponent(await signResearch(email))}`;
  try {
    await mail(email, "You're in: Lab 6 research room",
      `Gabe approved your request. Open the research room (link works for 30 days):\n${link}\n\n— the crow`,
      shell(`<h1 style="font:italic 400 26px Georgia,serif;margin:0 0 12px">You're in.</h1><p>Gabe approved your request for the Lab 6 research room.</p><p style="margin:24px 0">${button(link, "Open the research room")}</p><p style="color:#8a8170;font-size:13px">The link works for 30 days. Questions: hello@corvus.gent</p>`));
  } catch {
    await redis(["SET", key, raw, "EX", "1209600"]);
    return page(res, 502, "Mail failed", `Could not mail ${email}. The approval link still works; try again.`);
  }
  return page(res, 200, "Access given", `${email} got an email with their entry link.`);
}

// GET ?enter=<signed> -> cookie + into the room.
async function enter(req, res) {
  const token = String(req.query.enter || "");
  if (!await verifyResearch(token)) return page(res, 410, "Link expired", "Ask again on the research page.", `<p><a style="color:#ffd76a" href="${RESEARCH_PATH}">corvus.gent${RESEARCH_PATH}</a></p>`);
  res.setHeader("Set-Cookie", researchCookie(token));
  res.setHeader("Location", RESEARCH_PATH + "/");
  return res.status(303).end();
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!connected() || !researchSecret() || !process.env.RESEND_API_KEY) return res.status(503).json({ error: "Requests are offline. Mail hello@corvus.gent." });
  if (req.query.approve) return approve(req, res);
  if (req.method === "GET" && req.query.enter) return enter(req, res);
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!ORIGINS.includes(req.headers.origin || "")) return res.status(403).json({ error: "forbidden" });
  let body = req.body;
  try { if (typeof body === "string") body = JSON.parse(body); } catch { return res.status(400).json({ error: "Invalid request." }); }
  const email = String(body?.email || "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return res.status(400).json({ error: "That email doesn't look right." });
  if (!(await rateLimit(`research:rate:${dailyIPHash(req, "research")}`, 10, 3600))) return res.status(429).json({ error: "Slow down. Try again later." });

  if (body?.action === "verify") {
    if (!INTERNAL.test(email) || !/^\d{6}$/.test(String(body?.code || ""))) return res.status(400).json({ error: "Wrong code." });
    const key = `research:otp:${sha(email)}`;
    const script = `local raw=redis.call('GET',KEYS[1]); if not raw then return -2 end
local r=cjson.decode(raw); if r.h==ARGV[1] then redis.call('DEL',KEYS[1]); return 1 end
r.t=r.t+1; if r.t>=3 then redis.call('DEL',KEYS[1]); return -1 end
redis.call('SET',KEYS[1],cjson.encode(r),'KEEPTTL'); return 0`;
    const ok = Number(await redis(["EVAL", script, "1", key, sha(body.code)]));
    if (ok !== 1) return res.status(ok === -1 ? 429 : 400).json({ error: ok === -2 ? "Code expired. Ask a new one." : ok === -1 ? "Too many tries. Ask a new code." : "Wrong code." });
    res.setHeader("Set-Cookie", researchCookie(await signResearch(email)));
    await appendPrivateLog("access", email, undefined, undefined, "research").catch(() => {});
    return res.status(200).json({ ok: true, enter: RESEARCH_PATH + "/" });
  }

  if (INTERNAL.test(email)) {
    if (!(await rateLimit(`research:rate:mail:${sha(email)}`, 3, 900))) return res.status(429).json({ error: "Slow down. Try again in a few minutes." });
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    await redis(["SET", `research:otp:${sha(email)}`, JSON.stringify({ h: sha(code), t: 0 }), "EX", "600"]);
    try { await sendCode(email, code); } catch { return res.status(502).json({ error: "Could not send the code." }); }
    return res.status(200).json({ ok: true, mode: "code", message: "Code sent. Check your corvus.gent inbox." });
  }

  if (!(await rateLimit(`research:rate:req:${sha(email)}`, 2, 86400))) return res.status(200).json({ ok: true, mode: "pending", message: "Request already sent. You'll get an email once Gabe approves." });
  const token = crypto.randomBytes(32).toString("hex");
  await redis(["SET", `research:req:${token}`, JSON.stringify({ email, at: Date.now() }), "EX", "1209600"]);
  const link = `${SITE}/api/access?grant=research&approve=${token}`;
  try {
    await mail(approver(), `${email} requested access to the research room`,
      `${email} requested access to Lab 6 research (corvus.gent${RESEARCH_PATH}).\n\nAccept: ${link}\n\nIgnore this mail to decline. The link lasts 14 days.\n\n— the crow`,
      shell(`<h1 style="font:italic 400 24px Georgia,serif;margin:0 0 12px">Access request</h1><p><b>${esc(email)}</b> requested access to the Lab 6 research room.</p><p style="margin:24px 0">${button(link, "Accept")}</p><p style="color:#8a8170;font-size:13px">Ignore this mail to decline. The link lasts 14 days.</p>`));
  } catch { await redis(["DEL", `research:req:${token}`]); return res.status(502).json({ error: "Could not send the request. Mail hello@corvus.gent." }); }
  await appendPrivateLog("access", email, undefined, undefined, "research").catch(() => {});
  return res.status(200).json({ ok: true, mode: "pending", message: "Request sent. You'll get an email once Gabe approves." });
}
