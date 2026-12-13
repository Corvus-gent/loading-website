// Final, deterministic pass over reviewed public documents only.
// Keep protected routes and experiments out of the web search index.
import fs from 'node:fs';
import { strict as assert } from 'node:assert';
import { tierPath } from '../../js/site/page-tiers.js';

const origin = 'https://corvus.gent';
const ibc = 'https://ibc.corvus.gent/';
const person = { '@type':'Person', '@id':origin+'/gabe/#person', name:'Gabe Maxxing',
  alternateName:'Gabriel Van Langenhove', url:origin+'/gabe/' };
const site = { '@type':'WebSite', '@id':origin+'/#website', url:origin+'/', name:'Corvus',
  alternateName:'corvus.gent', publisher:person, inLanguage:'en' };
const ghent = { '@type':'City', name:'Ghent', alternateName:'Gent', containedInPlace:{ '@type':'Country', name:'Belgium' } };
// Path, title, summary, schema type, optional parent page. Keep gallery URLs stable.
const pages = [
  ['/', 'Corvus · Projects, puzzles and field notes from Ghent', 'Explore Gabe’s projects in Ghent, Belgium. Meet the Legion, follow the hackathon teams or try today’s puzzle.'],
  ['/gabe/', 'Gabe Maxxing · Builder and jiu-jitsu competitor', 'Meet Gabe, a Belgian builder and Brazilian jiu-jitsu competitor. Find his projects, training notes and ways to get in touch.', 'ProfilePage'],
  ['/legion/', 'The Legion · Corvus community', 'Meet the people building projects with Gabe, explore the Legion’s ranks and find out how to join.', 'CollectionPage'],
  ['/quests/', 'Side quests · Builds and hackathon projects', 'Follow the experiments behind Corvus, from the San Francisco hackathons to the projects Gabe built with his teammates.', 'CollectionPage'],
  ['/hackathons/', 'Hackathon teams and projects · Corvus', 'Browse the teams Gabe joined, what they worked on and where each hackathon took place.', 'CollectionPage','/quests/'],
  ['/daily/', 'Daily puzzles, games and music · Corvus', 'Choose today’s challenge, visit the arcade or explore the songs in Gabe’s collection.', 'CollectionPage'],
  ['/games/', 'The daily lantern · Daily puzzle', 'Try the daily puzzle, make a guess and follow your streak. Eight types of challenge rotate through the lantern.', 'WebPage','/daily/'],
  ['/games/hub', 'The arcade · Games on Corvus', 'Play OSSMAN, pick a daily puzzle or find your next mobile game on Plethora.', 'CollectionPage','/daily/'],
  ['/music/', 'Gabe’s music collection · Corvus', 'Browse Gabe’s ranked songs, share a favourite or suggest a track for the collection.', 'CollectionPage','/daily/'],
  ['/languages/', 'Gabe’s language scores · Corvus', 'See the languages Gabe speaks and how he rates his progress in each one.', 'WebPage','/gabe/'],
  ['/map/', 'Corvus site map · Explore by topic', 'Browse the public rooms of Corvus by topic, from the Legion and side quests to daily games.', 'CollectionPage'],
  ['/wiki/', 'Corvuspedia · People and stories', 'Explore the stories behind Corvus, the birds of Ghent and the people featured in the project.', 'CollectionPage'],
  ['/wiki/generals/', 'The generals · Corvuspedia', 'Read about the historical figures and field notes collected in the generals section of Corvuspedia.', 'CollectionPage','/wiki/'],
  ['/wiki/gabe-maxxing/', 'Gabe Maxxing · Personal wiki', 'A guide to Gabriel Van Langenhove, creator of Kaoly, his projects and his Brazilian jiu-jitsu background.', 'ProfilePage','/wiki/'],
  ['/blog', 'The Corvus Gazette · Field notes from Ghent', 'Read Gabriel Van Langenhove’s field notes from Ghent, including the illustrated studies behind the Corvus lantern.', 'CollectionPage'],
  ['/blog-home', 'The Corvus Gazette · Story index', 'Find the stories and studies published in the Corvus Gazette, collected by topic in the blog hub.', 'CollectionPage','/blog'],
  ['/bjj/gabe', 'Gabe on the mats · Brazilian jiu-jitsu', 'Find Gabe’s Smoothcomp results, training updates and links to the IliasBJJ Competition in France.', 'ProfilePage','/gabe/'],
  ['/gabinho-rolls', 'Gabinho Rolls · Training and gym visits', 'Follow a Belgian Brazilian jiu-jitsu competitor on the road and get in touch about training or a gym visit.', 'WebPage','/bjj/gabe'],
  ['/corgi/gallery', 'Corgi Field Notes · Photo gallery', 'Browse the photographs from San Francisco, New York and London in November 2026.', 'ImageGallery'],
  ['/corgi/gallery/sf', 'San Francisco · Corgi Field Notes', 'Photographs from San Francisco, 11–13 November 2026, in the Corgi Field Notes travel gallery.', 'ImageGallery','/corgi/gallery'],
  ['/corgi/gallery/new-york', 'New York · Corgi Field Notes', 'Photographs from New York on 16 November 2026, in the Corgi Field Notes travel gallery.', 'ImageGallery','/corgi/gallery'],
  ['/corgi/gallery/london', 'London · Corgi Field Notes', 'Photographs from London, 23–24 November 2026, in the Corgi Field Notes travel gallery.', 'ImageGallery','/corgi/gallery'],
];
const titles = new Map(pages.map(([path,title])=>[path,title]));
const xml = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json = data => JSON.stringify(data).replaceAll('<','\\u003c');
const get = (tag,key) => tag.match(new RegExp('\\s'+key+'\\s*=\\s*["\x27]([^"\x27]+)["\x27]','i'))?.[1];
const ownsMeta = new Set(['description','og:title','og:type','og:description','og:site_name','og:url','og:image','twitter:card','twitter:title','twitter:description','twitter:image']);
function render(source, [path,title,description,type='WebPage',parent='/']) {
  const url = origin+path;
  const head = source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  assert(head && !/noindex/i.test(head), 'Invalid or restricted page '+path);
  let image = (head.match(/<meta\b[^>]+>/gi)||[]).find(tag=>get(tag,'property')==='og:image');
  image = image && get(image,'content');
  if (!image || !image.startsWith(origin+'/')) image = origin+'/og.png';
  const page = { '@type':type, '@id':url+'#page', url, name:title, description, inLanguage:'en', isPartOf:{'@id':site['@id']}, image };
  if (type==='ProfilePage') page.mainEntity = {'@id':person['@id']};
  if (path==='/' || path==='/blog') page.contentLocation = ghent;
  if (path==='/bjj/gabe') page.relatedLink = [ibc+'en/', 'https://smoothcomp.com/en/profile/1036381'];
  const graph = [site,page];
  if (path!=='/') {
    const trail = [path];
    for(let p=parent; ;p=pages.find(row=>row[0]===p)[4]||'/'){
      assert(titles.has(p) && !trail.includes(p),'Invalid breadcrumb for '+path);
      trail.unshift(p);
      if (p==='/') break;
    }
    page.breadcrumb = {'@id':url+'#breadcrumb'};
    graph.push({'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:trail.map((p,i)=>({
      '@type':'ListItem',position:i+1,name:p==='/'?'Corvus':titles.get(p).split(' · ')[0],item:origin+p
    }))});
  }
  const clean = head.replace(/<!-- search:start -->[\s\S]*?<!-- search:end -->/g,'')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,'')
    .replace(/<(?:meta|link)\b[^>]*>/gi,tag=>get(tag,'rel')==='canonical'||ownsMeta.has(get(tag,'name')||get(tag,'property'))?'':tag);
  const meta = [
    '<title>'+xml(title)+'</title>',
    '<meta name="description" content="'+xml(description)+'">',
    '<link rel="canonical" href="'+url+'">',
    '<link rel="describedby" type="text/plain" href="'+origin+'/llms.txt">',
    '<link rel="describedby" type="application/json" href="'+origin+'/site-index.json">',
    ...Object.entries({'og:type':'website','og:site_name':'Corvus','og:url':url,'og:title':title,'og:description':description,'og:image':image,
        'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,'twitter:image':image})
        .map(([key,val])=>'<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+xml(val)+'">'),
    '<script type="application/ld+json">'+json({'@context':'https://schema.org','@graph':graph})+'</script>'
  ];
  return source.replace(head,()=>clean.trimEnd()+'\n<!-- search:start -->\n'+meta.join('\n')+'\n<!-- search:end -->\n');
}
assert.equal(titles.size,pages.length);
assert.equal(new Set(pages.map(r=>r[1])).size,pages.length);
for (const row of pages) {
  const [path]=row;
  assert(/^\/[a-z\d\/-]*$/.test(path) && !tierPath(path) && !/^\/(?:admin|stats|clients|api|scraper|private|letters|cv|project-cto|6|auth)(?:\/|$)/.test(path));
  const file=path.slice(1).replace(/\/?$/,'/')+'index.html';
  for (const f of path==='/'?['index.html','public/realm-entry.html']:[file]){
    const result = render(fs.readFileSync(f,'utf8'),row);
    assert(result===render(result,row),'Unstable markup '+f);
    assert.equal(result.match(/rel=["']canonical["']/gi)?.length,1,f);
    fs.writeFileSync(f,result);
  }
}
fs.writeFileSync('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+pages.map(([p])=>'  <url><loc>'+origin+p+'</loc></url>').join('\n')+'\n</urlset>\n');
// Reuse the public page descriptions. Avoid indexing unreviewed routes from local search.
const catalog = {
  '@context':'https://schema.org', '@type':'ItemList', '@id':origin+'/site-index.json',
  name:'Corvus public pages', numberOfItems:pages.length,
  itemListElement:pages.map(([path,name,description,type='WebPage'],i)=>({
    '@type':'ListItem', position:i+1,
    item:{'@type':type, '@id':origin+path+'#page', url:origin+path, name, description,
      inLanguage:'en', isPartOf:{'@id':site['@id']},
      ...(path==='/bjj/gabe'?{relatedLink:[ibc+'en/',ibc+'event.json']}:{}),
    }
  }))
};
fs.writeFileSync('site-index.json',JSON.stringify(catalog,null,2)+'\n');
const guide=['# Corvus','','> Projects, games and field notes by Gabriel Van Langenhove in Ghent, Belgium.','',
 '## Source files','',
 '- [Public page index]('+origin+'/site-index.json) — Titles, descriptions, page types and canonical URLs in JSON-LD.',
 '- [Sitemap]('+origin+'/sitemap.xml) — Public URLs on corvus.gent.','','## Public pages','',
 ...pages.map(([path,title,description])=>'- ['+title+']('+origin+path+') — '+description),'',
 '## Brazilian jiu-jitsu','',
 '- [IliasBJJ Competition]('+ibc+'en/) — Competition dates, venue, divisions and official registration links in English. Also available in [French]('+ibc+') and [Dutch]('+ibc+'nl/).',
 '- [IBC event facts]('+ibc+'event.json) — Venue, Paris times, divisions, admission costs and official sources. The club is based in Brussels. IBC 5 Paris takes place in Bourg-la-Reine, France.',''];
fs.writeFileSync('llms.txt',guide.join('\n'));
console.log('Search metadata, sitemap and source guide for '+pages.length+' canonical pages.');

// Deployment rewrites can discard custom headers. Keep the explicit HTML policy
// on every dashboard, including nested pages, independent of edge cache state.
for (const name of fs.readdirSync('stats', {recursive:true})) {
  if (!/(^|\/)index\.html$/.test(name)) continue;
  const file='stats/'+name;
  const html=fs.readFileSync(file,'utf8');
  if (/<meta\s+name=["']robots["'][^>]*noindex/i.test(html)) continue;
  const out=html.replace(/<head>/i,'<head>\n  <meta name="robots" content="noindex, noarchive">');
  assert(out!==html, 'No head on '+file);
  fs.writeFileSync(file,out);
}
