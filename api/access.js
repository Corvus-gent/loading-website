// "Request access" (Goodreads list, Lab 6 research). Lab 6 research also mails a one-time code to listed addresses.
import { connected } from "./_redis.js";

import { ORIGINS, dailyIPHash, rateLimit, appendPrivateLog } from "./_privacy.js";

export default async function handler(req, res) {
  if (req.query?.grant === "corgi") return (await import("./_corgi-invite.js")).default(req, res);
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  if (!connected()) return res.status(503).json({ error: "storage not connected" });
  if (!ORIGINS.includes(req.headers.origin || "")) return res.status(403).json({ error: "forbidden" });
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "bad email" });
  try {
    const topic = req.body?.topic === "research" ? "research" : undefined;
    if (topic && req.body?.step === "verify") {
      // Lab 6: one-time email code → full research room (see api/_research-access.js).
      if (!await rateLimit(`access:verify:${dailyIPHash(req, "access-verify")}`, 20, 3600)) return res.status(429).json({ error: "slow down" });
      const { verifyCode } = await import("./_research-access.js");
      if (!await verifyCode(email, req.body?.code)) return res.status(400).json({ error: "wrong or expired code" });
      const cookie = await (await import("../research-gate.js")).mintSession("full");
      if (!cookie) return res.status(503).json({ error: "research room closed" });
      await appendPrivateLog("access", email, undefined, undefined, "research-unlocked");
      res.setHeader("Set-Cookie", cookie);
      return res.status(200).json({ ok: true, next: "/6/research/" });
    }
    if (!await rateLimit(`access:rate:${dailyIPHash(req, "access")}`, 5, 3600)) return res.status(429).json({ error: "slow down" });
    await appendPrivateLog("access", email, undefined, undefined, topic);
    if (topic) {
      // Same answer either way: the form never says who is on the list.
      try { await (await import("./_research-access.js")).requestCode(email); }
      catch { await (await import("./_function-errors.js")).recordError("access", "research-code").catch(() => {}); }
    }
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: "storage error" });
  }
}
