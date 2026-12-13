const fs = require("node:fs");
const path = require("node:path");

const snapshots = require("../private/releases.json");

function chooseRelease(now) {
  let selected = snapshots[0];
  for (const release of snapshots.slice(1)) {
    if (Date.parse(release.from) <= now) selected = release;
  }
  return selected;
}

function safePath(requestUrl) {
  const request = new URL(requestUrl, "https://kaoly.corvus.gent");
  const route = request.pathname === "/api/serve" || request.searchParams.has("__kaoly_path")
    ? "/" + (request.searchParams.get("__kaoly_path") || "").replace(/^\/+/, "")
    : request.pathname;
  try {
    return decodeURIComponent(route);
  } catch {
    return "";
  }
}

function handle(req, res) {
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.statusCode = 405;
    return res.end();
  }
  const route = safePath(req.url);
  const release = chooseRelease(Date.now());
  const file = Object.hasOwn(release.paths, route) ? release.paths[route] : undefined;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!file) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end(method === "HEAD" ? undefined : "Page not found.");
  }
  res.setHeader("Content-Type", file.type);
  res.setHeader("Content-Length", String(file.size));
  if (method === "HEAD") return res.end();
  const data = fs.readFileSync(path.join(process.cwd(), "private", "files", file.id));
  res.end(data);
}

module.exports = handle;
module.exports.chooseRelease = chooseRelease;
