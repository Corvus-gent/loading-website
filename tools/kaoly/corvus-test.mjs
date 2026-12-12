import {mkdir, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import lighthouse from 'lighthouse';
import desktop from 'lighthouse/core/config/desktop-config.js';
import {launch} from 'chrome-launcher';
import {chromium} from 'playwright';

const base = new URL(process.env.KAOLY_AUDIT_ORIGIN || 'https://kaoly.shop').origin;
const output = process.env.KAOLY_AUDIT_OUTPUT || 'test-results/kaoly-corvus';
const categories = ['performance', 'accessibility', 'best-practices', 'seo'];
const minimumScore = 95;
const profiles = ['mobile', 'desktop'];
const sitemap = await fetch(base + '/sitemap.xml', {signal:AbortSignal.timeout(30000)});
if (!sitemap.ok) throw Error('Sitemap HTTP ' + sitemap.status);
const xml = await sitemap.text();
const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(match => new URL(match[1]));
if (!urls.length || urls.some(u => !['http:', 'https:'].includes(u.protocol) || u.origin !== urls[0].origin)) {
  throw Error('Invalid shop sitemap');
}
const paths = [...new Set(urls.map(url => url.pathname + url.search))];
const requested = process.argv.slice(2);
if (requested.some(p => !paths.includes(p))) throw Error('Requested path missing from sitemap');
const selected = requested.length ? [...new Set(requested)] : paths;
const report = {base, scope:requested.length ? 'selected routes' : 'complete sitemap', profiles, categories, minimumScore,
  startedAt:new Date().toISOString(), expected:selected.length * profiles.length, complete:false, passed:false, rows:[]};

await mkdir(output,{recursive:true});
async function save() {
  const temp = join(output, 'scores.tmp');
  await writeFile(temp, JSON.stringify(report,null,2)+'\n');
  await rename(temp,join(output,'scores.json'));
}
await save();
for (const path of selected) {
  for (const profile of profiles) {
    const url = new URL(path,base).href;
    const row = {path,profile,scores:{},failures:[]};
    let chrome, timer;
    try {
      chrome = await launch({chromePath:chromium.executablePath(),chromeFlags:['--headless','--no-sandbox','--disable-dev-shm-usage']});
      const flags = {port:chrome.port,onlyCategories:categories,logLevel:'error'};
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Lighthouse timed out after 120 seconds')), 120000);
      });
      const {lhr} = await Promise.race([lighthouse(url,flags,profile === 'desktop' ? desktop : undefined), timeout]);
      if (lhr.runtimeError) throw Error(lhr.runtimeError.message);
      if (lhr.finalDisplayedUrl !== url) throw Error('Unexpected final page: '+lhr.finalDisplayedUrl);
      const documentStatus = lhr.audits['http-status-code'];
      if (documentStatus?.score !== 1) throw Error('Invalid main document status');
      report.lighthouseVersion = lhr.lighthouseVersion;
      report.browser = lhr.environment.hostUserAgent;
      for (const id of categories) {
        const category = lhr.categories[id];
        if (!Number.isFinite(category?.score)) throw Error('Missing category score: '+id);
        row.scores[id] = Math.round(category.score*100);
        if (row.scores[id] >= minimumScore) continue;
        for (const ref of category.auditRefs) {
          const audit = lhr.audits[ref.id];
          if (!ref.weight || audit.score === 1 || audit.scoreDisplayMode === 'notApplicable') continue;
          row.failures.push({category:id,id:ref.id,title:audit.title,score:audit.score,
            detail:audit.displayValue || audit.explanation || audit.errorMessage,
            selectors:audit.details?.items?.map(it=>it.node?.selector).filter(Boolean).slice(0,8)});
        }
      }
      row.lcpMs = Math.round(lhr.audits['largest-contentful-paint'].numericValue);
      row.pass = categories.every(id => row.scores[id] >= minimumScore);
    } catch (error) {
      row.pass = false;
      row.error = error.message;
    } finally {
      clearTimeout(timer);
      if (chrome) await chrome.kill();
    }
    report.rows.push(row);
    console.log(path,profile,JSON.stringify(row.scores),row.error || '');
    await save();
  }
}
report.complete = report.rows.length === report.expected;
report.passed = report.complete && report.rows.every(row=>row.pass);
await save();
const summary = [
  '# Corvus · Kaoly', '',
  report.rows.filter(row => row.pass).length + '/' + report.expected + ' passing profiles · ' + report.scope,
  '', 'Minimum score per category: ' + minimumScore + '/100.',
  '', '| Page | Profile | Performance | Accessibility | Best practices | SEO |',
  '| --- | --- | ---: | ---: | ---: | ---: |',
  ...report.rows.map(row => '| ' + [row.path, row.profile, ...categories.map(id => row.scores[id] ?? 'error')].join(' | ') + ' |')
];
for (const row of report.rows.filter(row => !row.pass)) {
  summary.push('', '### ' + row.path + ' · ' + row.profile, '');
  if (row.error) summary.push(row.error);
  else for (const item of row.failures) {
    summary.push('- ' + item.title + (item.detail ? ' (' + item.detail + ')' : ''));
  }
}
await writeFile(join(output,'scores.md'), summary.join('\n')+'\n');
if (!report.passed) process.exitCode = 1;
