import {decoratePage} from '../lib/site/page.js';
// Research page: after the code gate, a visitor asks for read access to the private corgi-os repo.
// Flow: POST {code, login} -> code re-checked server-side (hash in CORGI_CODE_SHA256) -> one-time
// approval link mailed to the owner (CORGI_APPROVER) -> GET ?approve=<token> invites the user read-only.
// Env: CORGI_CODE_SHA256, CORGI_APPROVER, CORGI_GITHUB_TOKEN (fine-grained PAT, Administration: write
// on corgi-os only), RESEND_API_KEY (already used for login mail).
import crypto from "node:crypto";
import { connected, redis } from "./_redis.js";
import { ORIGINS, dailyIPHash, rateLimit } from "./_privacy.js";

const REPO = "gabe-maxxing/corgi-os";
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const KEY = t => "corgi-invite:" + t;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function codeOK(code) {
  const want = String(process.env.CORGI_CODE_SHA256 || "");
  if (want.length !== 64) return false;
  const got = crypto.createHash("sha256").update(String(code || "")).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

const gh = (path, init = {}) => fetch("https://api.github.com" + path, {
  ...init,
  headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + process.env.CORGI_GITHUB_TOKEN,
    "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "corvus.gent", ...(init.headers || {}) },
});

async function mail(subject, text) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.LOGIN_FROM || "corvus <login@corvus.gent>", to: [process.env.CORGI_APPROVER], subject, text }),
  });
  if (!r.ok) throw new Error("mail failed");
}

function page(res, status, title, line) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(status).send(decoratePage(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><body style="font:18px system-ui;background:#FFF6E9;color:#3B2416;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center"><div><div style="font-size:48px">🐾</div><h1 style="font-size:24px">${esc(title)}</h1><p>${esc(line)}</p></div>`));
}

async function approve(req, res) {
  const token = String(req.query.approve || "");
  if (!/^[a-f0-9]{64}$/.test(token)) return page(res, 400, "Bad link", "This approval link is not valid.");
  if (!process.env.CORGI_GITHUB_TOKEN) return page(res, 503, "Not switched on", "Set CORGI_GITHUB_TOKEN in Vercel first.");
  const raw = await redis(["GETDEL", KEY(token)]);
  if (!raw) return page(res, 410, "Already used or expired", "This link works once and lasts 7 days.");
  const { login } = JSON.parse(raw);
  const r = await gh(`/repos/${REPO}/collaborators/${encodeURIComponent(login)}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permission: "pull" }) });
  if (r.status === 201) return page(res, 200, `@${login} invited`, `GitHub sent @${login} an invite to ${REPO} (read access).`);
  if (r.status === 204) return page(res, 200, `@${login} already has access`, "Nothing to do.");
  await redis(["SET", KEY(token), raw, "EX", "604800"]);
  return page(res, 502, "GitHub said no", `Status ${r.status}. The link still works; try again or add @${login} by hand.`);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!connected() || !process.env.CORGI_APPROVER) return res.status(503).json({ error: "Requests are offline right now. Use the mail link below instead." });
  if (req.method === "GET" && req.query.approve) return approve(req, res);
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!ORIGINS.includes(req.headers.origin || "")) return res.status(403).json({ error: "forbidden" });
  let body = req.body;
  try { if (typeof body === "string") body = JSON.parse(body); } catch { return res.status(400).json({ error: "Invalid request." }); }
  if (!(await rateLimit(`corgi-invite:rate:${dailyIPHash(req, "corgi-invite")}`, 6, 3600))) return res.status(429).json({ error: "Slow down, good dog." });
  if (!codeOK(body?.code)) return res.status(401).json({ error: "Code first." });

  const input = String(body?.login || "").trim().replace(/^@/, "").slice(0, 254);
  let login = null, email = null;
  if (EMAIL.test(input)) {
    email = input.toLowerCase();
    if (process.env.CORGI_GITHUB_TOKEN) {
      const r = await gh(`/search/users?q=${encodeURIComponent(email + " in:email")}`);
      const j = r.ok ? await r.json() : null;
      if (j && j.total_count === 1) login = j.items[0].login;
    }
  } else if (LOGIN.test(input)) login = input;
  else return res.status(400).json({ error: "Drop a GitHub username or the email on your GitHub account." });

  const token = crypto.randomBytes(32).toString("hex");
  const link = `https://corvus.gent/api/access?grant=corgi&approve=${token}`;
  if (login) await redis(["SET", KEY(token), JSON.stringify({ login, email, at: Date.now() }), "EX", "604800"]);
  try {
    await mail(`🐾 Repo access request: ${login ? "@" + login : email}`,
      login
        ? `Someone passed the code on the research page and asks for read access to ${REPO}.\n\nGitHub: @${login}${email ? `\nEmail: ${email}` : ""}\n\nApprove (one click, works once, 7 days):\n${link}\n\nIgnore this mail to decline.\n\n— the crow`
        : `Someone passed the code on the research page and asks for access to ${REPO}.\n\nEmail: ${email}\nNo public GitHub account matches this email, so invite them by hand: https://github.com/${REPO}/settings/access\n\n— the crow`);
  } catch { return res.status(502).json({ error: "Couldn't reach the mailbox. Use the mail link below instead." }); }
  return res.status(200).json({ ok: true, message: `Request for approval has been sent to ${process.env.CORGI_APPROVER}.` });
}
