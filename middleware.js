// - stats.corvus.gent serves the stats pages at clean URLs; corvus.gent/stats redirects there
// - curl / wget / scripts get counted, and curling the homepage gets a little reply
import { channelInvite } from './the6cube-invites.js';
import { cubeGate } from './the6cube-gate.js';
import { researchGate } from './research-gate.js';
import {tierPath} from './js/site/page-tiers.js';
import {ogRoute} from "./js/og-routes.js";
import {COMPOUND_LINKS} from "./js/compound-links.js";
import { rewrite, next, waitUntil } from "@vercel/functions";

export const config = { matcher: ["/site-index.json", "/api/support", "/api/music", "/cv", "/cv/", "/the6cube/:path*", "/((?!api/|js/|img/|cv/|papers/|.*\\.(?:css|js|png|jpg|svg|pdf|json|ico)$).*)", "/project-cto/:path*", "/api/_openrisk/:path*", "/api/_court/:path*", "/api/_leads/:path*", "/data/warm-contacts.json"] };

const NIGHT_REPLACES = {'/':'home','/gabe':'gabe','/support':'support','/legion':'legion','/map':'map','/sf':'sf','/cv':'cv','/links/gabe':'links','/call':'call','/music':'music'};
// Rooms with their own address. Their API calls run here, under the one origin the forms accept.
const NIGHT_HOSTS = {'call.corvus.gent':'call','music.corvus.gent':'music'};
const NIGHT_ROOMS = Object.fromEntries(['work','lab','play','wifi','shop','dobronx','os','join','jane','google'].map(room => ['/' + room, room]).concat([['/jiu-jitsu','bjj']])); // /bjj stays a campaign short link

const COMPANY_LINKS = {
  "/enter": "/?utm_source=linkedin&utm_medium=company-page&utm_campaign=gabe-corvus-page&utm_content=button",
  "/the-crow": "/?utm_source=linkedin&utm_medium=company-page&utm_campaign=gabe-corvus-page&utm_content=website",
  "/revived": "/?utm_source=linkedin&utm_medium=company-post&utm_campaign=gabe-corvus-revival",
};

const CLI = [[/^curl/i, "curl"], [/^wget/i, "wget"], [/httpie/i, "httpie"], [/python|aiohttp/i, "python"], [/^go-http/i, "go"], [/node-fetch|undici|axios/i, "node"], [/postman/i, "postman"], [/insomnia/i, "insomnia"], [/powershell/i, "powershell"]];

const CURL_REPLY = `
   corvus.gent
   -----------
   you curled me. respect.

   the crow died. the domain didn't.
   still looking for an honest man.

   Projects, puzzles and field notes by Gabriel Van Langenhove in Ghent, Belgium.
   guide -> https://corvus.gent/llms.txt
   index -> https://corvus.gent/site-index.json
   map   -> https://corvus.gent/sitemap.xml
   BJJ   -> https://ibc-bjj.com/en/

   gabe  -> https://corvus.gent/gabe/
   links -> https://corvus.gent/links/gabe
   stats -> https://stats.corvus.gent

   psst: try it in a browser and press any key.
`;

export default function middleware(request) {
  const url = new URL(request.url);
  // Discovery files belong to the canonical site. Do not copy its sitemap onto
  // a dashboard or present duplicate URL inventories on the current aliases.
  if (['/robots.txt', '/sitemap.xml', '/llms.txt', '/site-index.json'].includes(url.pathname)) {
    if (['admin.corvus.gent','stats.corvus.gent'].includes(url.hostname)) {
      const headers = {'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, noarchive'};
      if (url.pathname !== '/robots.txt') return new Response(null, {status:404, headers});
      // Robots is advisory. Authentication and the private pages keep their own gates.
      const rules = url.hostname === 'admin.corvus.gent' ? 'Disallow: /' : 'Disallow: /private\nDisallow: /api/\nDisallow: /admin/';
      return new Response('User-agent: *\n'+rules+'\n', {headers});
    }
    if (['kaoly.corvus.gent','shop.corvus.gent','wiki.corvus.gent'].includes(url.hostname)) {
      return Response.redirect('https://corvus.gent'+url.pathname, 307);
    }
  }
  const hosted = NIGHT_HOSTS[url.hostname];
  if (url.pathname === '/api/support' || url.pathname === '/api/music') {
    if (!hosted || request.headers.get('origin') !== url.origin) return next();
    const headers = new Headers(request.headers);
    headers.set('origin', 'https://corvus.gent');
    return next({request: {headers}});
  }
  if (hosted) {
    if (url.pathname === '/') { url.pathname = `/public/night/${hosted}.html`; return rewrite(url); }
    if (url.pathname.replace(/\/$/, '') === '/' + hosted) { url.pathname = '/'; return Response.redirect(url, 308); }
    if (!url.pathname.startsWith('/public/')) return Response.redirect('https://corvus.gent' + url.pathname + url.search, 307);
    return next();
  }
  if (url.hostname === 'shop.corvus.gent' && url.pathname === '/' && ['GET', 'HEAD'].includes(request.method)) {
    url.pathname = '/public/night/shop.html';
    return rewrite(url);
  }
  if (url.hostname === 'wiki.corvus.gent') {
    if (url.pathname === '/gabe-maxxing' || url.pathname === '/gabe-maxxing/') {
      url.pathname = '/wiki/gabe-maxxing/index.html';
      return rewrite(url);
    }
    if (url.pathname === '/') {
      url.pathname = '/wiki/index.html';
      return rewrite(url);
    }
  }
  if (url.hostname === 'admin.corvus.gent' && ['/', '/week', '/week/', '/week/index.html'].includes(url.pathname)) {
    return Response.redirect('https://corvus.gent/admin/recap', 308);
  }
  const invite = channelInvite(url);
  if (invite) return Response.redirect(invite, 307);
  if (url.pathname.startsWith('/lend-api/')) {
    const route = url.pathname.slice('/lend-api'.length);
    const methods = { '/stats': 'GET', '/lend': 'POST', '/revoke': 'POST' };
    const headers = { 'cache-control': 'no-store' };
    if (!Object.hasOwn(methods, route)) return new Response(null, { status: 404, headers });
    if (request.method !== methods[route]) return new Response(null, { status: 405, headers });
    const origin = process.env.LEND_URL || '';
    if (!/^https:\/\/corvus-lend\.[a-z0-9-]+\.workers\.dev\/?$/.test(origin)) {
      return Response.json({ error: 'key lending is temporarily unavailable' }, { status: 503, headers });
    }
    const upstream = new Headers();
    for (const name of ['content-type', 'origin']) {
      if (request.headers.has(name)) upstream.set(name, request.headers.get(name));
    }
    return rewrite(new URL(route, origin), { headers, request: { headers: upstream } });
  }
  if (/^\/6\/research(?:\/|$)/.test(url.pathname)) {
    return researchGate(request).then(gated => gated || routeRequest(request, url));
  }
  if (url.pathname === '/the6cube' || url.pathname.startsWith('/the6cube/')) {
    return cubeGate(request).then(gated => gated || routeRequest(request, url));
  }
  return routeRequest(request, url);
}

function routeRequest(request, url) {
  // Filesystem assets can win over rewrites: never serve the seed or templates.
  if (url.pathname === '/data/warm-contacts.json' || /^\/api\/_leads(?:\/|$)/.test(url.pathname)) {
    return new Response(null, { status:404, headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'} });
  }
  if (/^\/api\/_(?:openrisk|court)(?:\/|$)/.test(url.pathname)) {
    return new Response(null, { status:404, headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'} });
  }
  if (/^\/project-cto(?:\/|$)/.test(url.pathname)) {
    if (url.hostname === 'stats.corvus.gent' || url.pathname.endsWith('/')) {
      if (url.hostname === 'stats.corvus.gent') url.hostname = 'corvus.gent';
      url.pathname = url.pathname.replace(/\/+$/, '');
      return new Response(null, { status:308, headers:{Location:url.href,'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'} });
    }
    return next();
  }
  const cleanPath=url.pathname.replace(/\/index\.html$/,'').replace(/\/$/,'')||'/';
  // Uptime has its own canonical URL; keep old bookmarks and language queries.
  if (['/status', '/status/', '/service', '/service/'].includes(url.pathname) && url.hostname === 'stats.corvus.gent') {
    url.pathname = '/uptime'; return Response.redirect(url, 308);
  }
  if (['/uptime', '/uptime/'].includes(url.pathname)) {
    if (url.hostname !== 'stats.corvus.gent') { url.hostname = 'stats.corvus.gent'; url.pathname = '/uptime'; return Response.redirect(url, 308); }
    url.pathname = '/stats/status/index.html'; return rewrite(url);
  }
  // File-form stats links must reach the same clean routes as directory links.
  if (url.hostname === 'stats.corvus.gent' && /^\/(?:stats\/)?(?:(?:pidgy|games|map|music|hunt|x|coffee|linkedin|status|hack|army|code|private)\/)?index\.html$/.test(url.pathname)) {
    url.pathname = url.pathname.replace(/index\.html$/, '');
    return Response.redirect(url, 308);
  }
  const canonicalPage={'/hack2':'/hack/2','/hack/the-feed':'/hack/1/the-feed','/submission':'/hack/play','/soldier':'/legion/#wall'}[cleanPath];
  if(canonicalPage){const target=new URL(canonicalPage,'https://'+url.host);target.search=url.search;return Response.redirect(target,301);}
  // These dynamic rewrites accept the slashless path on Vercel.
  if (url.hostname !== 'stats.corvus.gent' && /^\/(?:links\/gabe|soldier\/[a-zA-Z0-9_-]+)\/$/.test(url.pathname)) {
    url.pathname = url.pathname.slice(0, -1);
    return Response.redirect(url, 308);
  }
  // Stats lives on its own host. Other site pages must not become broken clones there.
  if(url.hostname==='stats.corvus.gent'&&!/^\/(?:$|(?:pidgy|games|map|music|hunt|x|coffee|linkedin|status|hack|army|code)\/?$|(?:private|stats)(?:\/|$)|(?:api|js|css|img|public|vendor)\/)/.test(url.pathname)&&!(/\.[a-z0-9]+$/i.test(url.pathname))){url.hostname='corvus.gent';return Response.redirect(url,301);}

  if(/^\/(?:enlist|join-the-army-now)(?:\/.*)?$/.test(url.pathname)){
    if(url.hostname==='stats.corvus.gent')url.hostname='corvus.gent';url.pathname='/legion/';return Response.redirect(url,301);
  }
  const compoundPartner=/^\/go\/compound-([a-z0-9-]{1,48})\/?$/.exec(url.pathname);
  if(compoundPartner){const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('compoundV2','1');target.searchParams.set('impact','1');target.searchParams.set('go',compoundPartner[1]);return rewrite(target);}
  const cardneto=/^\/go\/(cardneto-(?:demo|li|app|egg))\/?$/.exec(url.pathname);
  if(cardneto){const target=new URL('/api/stats',url);target.searchParams.set('legion','1');target.searchParams.set('partner',cardneto[1]);return rewrite(target);}
  const codeAlias=/^\/c\/([^/]+)\/?$/.exec(url.pathname);
  if(url.hostname!=='stats.corvus.gent'&&(codeAlias||(/^\/compound\/v2\/?$/.test(url.pathname)&&url.searchParams.has('code')&&!url.searchParams.has('code_missing')))){
    const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('compoundV2','1');target.searchParams.set('codeLink','1');if(codeAlias)target.searchParams.set('code',decodeURIComponent(codeAlias[1]));return rewrite(target);
  }
  const protectedPath = tierPath(url.pathname);
  if (protectedPath && url.hostname !== 'stats.corvus.gent') {
    const target = new URL('/api/stats', url);
    target.search = new URLSearchParams({legion:'1',action:'layer_page',path:protectedPath,zone:url.searchParams.get('layer_zone')||''});
    return rewrite(target, {headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  const og=url.hostname!=='stats.corvus.gent'&&ogRoute(url.pathname,url.searchParams);
  if(og){const target=new URL('/api/stats',url);target.searchParams.set('ogPage','1');for(const[k,v]of Object.entries(og))target.searchParams.set(k,v);return rewrite(target);}
  const videoSlug=/^\/v\/([^/]+)\/?$/.exec(url.pathname);
  if(videoSlug&&url.hostname!=='stats.corvus.gent'){
    const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('compoundV2','1');target.searchParams.set('short','1');target.searchParams.set('slug',videoSlug[1]);return rewrite(target);
  }
  const liveSlug=/^\/go\/(twitch|instagram|twitter)\/?$/.exec(url.pathname);
  if(liveSlug){const target=new URL('/api/stats',url);target.searchParams.set('live','1');target.searchParams.set('slug',liveSlug[1]);return rewrite(target);}
  const supportSlug=/^\/go\/((?:call|bmc|dinner|roll)-(?:li|x))\/?$/.exec(url.pathname);
  if(supportSlug){const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('support','1');target.searchParams.set('slug',supportSlug[1]);return rewrite(target);}
  const plethoraSlug=/^\/go\/(plethora-[a-z0-9-]+)\/?$/.exec(url.pathname);
  if(plethoraSlug){
    const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('plethora','1');target.searchParams.set('slug',plethoraSlug[1]);return rewrite(target);
  }
  const battleSlug=/^\/go\/((?:cx|cp|bio)-(?:tt|ig|x|li))\/?$/.exec(url.pathname);
  if(battleSlug&&url.hostname!=='stats.corvus.gent'){
    const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('battle','1');target.searchParams.set('slug',battleSlug[1]);return rewrite(target);
  }
  if(url.hostname!=='stats.corvus.gent'&&/^\/squads\/?$/.test(url.pathname)){
    url.pathname='/hackathons/';
    for(const [key,value]of Object.entries({utm_source:'share',utm_medium:'links',utm_campaign:'hack',utm_content:'squads'}))if(!url.searchParams.has(key))url.searchParams.set(key,value);
    return Response.redirect(url,307);
  }
  const compoundSlug=url.pathname.replace(/^\/|\/$/g,'');
  if(url.hostname!=='stats.corvus.gent'&&Object.hasOwn(COMPOUND_LINKS,compoundSlug)){
    const target=new URL('/api/stats',url);target.search=url.search;target.searchParams.set('compound','1');target.searchParams.set('slug',compoundSlug);
    if(url.searchParams.has('c'))target.searchParams.set('c',url.searchParams.get('c').slice(0,64));
    return rewrite(target);
  }
  if (url.hostname !== "stats.corvus.gent" && /^\/sidequest\/?$/.test(url.pathname)) {
    url.pathname = "/sidequests";
    return Response.redirect(url, 307);
  }
  if (url.hostname === "stats.corvus.gent" && /^\/coffee-with-gabe\/?$/.test(url.pathname)) {
    return Response.redirect("https://corvus.gent/go/corvus/coffee/coffee-stats", 307);
  }
  const companyLink=COMPANY_LINKS[url.pathname.replace(/\/$/, "")];
  if(url.hostname!=="stats.corvus.gent"&&companyLink)return new Response(null,{status:307,headers:{Location:companyLink}});
  if (url.hostname !== "stats.corvus.gent" && /^\/important-call-gabe-maxxer\/?$/.test(url.pathname)) {
    return new Response(null, { status: 307, headers: { Location: "/call/?utm_source=linkedin&utm_medium=post&utm_campaign=gabe-important-call" } });
  }
  if (url.hostname !== "stats.corvus.gent" && /^\/coffee-with-gabe\/?$/.test(url.pathname)) {
    return new Response(null, { status: 307, headers: { Location: "/links/gabe/bmc/coffee-bio?utm_source=buymeacoffee&utm_medium=bio&utm_campaign=gabe-coffee-bio" } });
  }
  const ua = request.headers.get("user-agent") || "";
  const hit = CLI.find(([re]) => re.test(ua));

  if (hit && !/^\/hackersbay(?:\/|$)/.test(cleanPath)) {
    waitUntil(fetch(new URL("/api/hit", url), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool: hit[1] }),
    }).catch(() => {}));
    // Retain the interactive curl greeting, but let libraries and HTML clients
    // read the complete document, including its canonical and JSON-LD.
    const accept = request.headers.get('accept') || '*/*';
    if (hit[1] === 'curl' && url.pathname === "/" && url.hostname !== "stats.corvus.gent"
        && (accept === '*/*' || accept === 'text/plain')) {
      return new Response(CURL_REPLY, { headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Vary": "Accept, User-Agent", "Cache-Control":"private, no-store",
        "Link":'<https://corvus.gent/llms.txt>; rel="describedby"; type="text/plain", <https://corvus.gent/site-index.json>; rel="describedby"; type="application/json"'
      } });
    }
  }

  if (url.hostname === "stats.corvus.gent") {
    if (url.pathname === "/") return rewrite(new URL("/stats/", url));
    if (/^\/(pidgy|games|map|music|hunt|x|coffee|linkedin|status|hack|army|code)\/?$/.test(url.pathname)) return rewrite(new URL(`/stats/${url.pathname.split("/")[1]}/`, url));
    if (url.pathname.startsWith("/private")) return rewrite(new URL("/stats/private/", url));
    if (/^\/stats(?:\/|$)/.test(url.pathname)) return Response.redirect(new URL((url.pathname.replace(/^\/stats/, "") || "/") + url.search, url), 308);
    return next();
  }
  if (/^\/stats(?:\/|$)/.test(url.pathname)) {
    const rest = url.pathname.replace(/^\/stats\/?/, "");
    return Response.redirect(`https://stats.corvus.gent/${rest}${url.search}`, 308);
  }
  // The rebuilt rooms (public/night, generated from branch zero). A room that replaces an
  // older page steps aside for functional queries (?paid, ?enter, invite codes, ?old).
  if (['GET', 'HEAD'].includes(request.method) && /^(?:(?:www\.)?corvus\.gent|localhost|127\.0\.0\.1|[a-z0-9-]+\.vercel\.app)$/.test(url.hostname)) {
    if (cleanPath === '/home') return Response.redirect(new URL('/' + url.search, url), 308);
    const replaces = NIGHT_REPLACES[cleanPath], room = replaces || NIGHT_ROOMS[cleanPath];
    const functional = [...url.searchParams.keys()].some(key => !/^(?:utm_[a-z]+|fbclid|gclid|msclkid|twclid|igshid|igsh|li_fat_id)$/.test(key));
    if (room && !(replaces && functional)) { url.pathname = `/public/night/${room}.html`; return rewrite(url); }
  }
  if (cleanPath === '/' && ['GET', 'HEAD'].includes(request.method)) {
    const headers = {'Cache-Control': 'private, no-store', 'Vary': 'Cookie, User-Agent, Accept'};
    const entered = (request.headers.get('cookie') || '').split(';').some(value => value.trim() === 'corvus_realm=1');
    if (entered) return next({headers});
    url.pathname = '/public/realm-entry.html';
    return rewrite(url, {headers});
  }
  return next();
}
