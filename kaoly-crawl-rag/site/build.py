"""Generate the EN/FR Kaoly journal. Publication gates use aware timestamps."""
import argparse
import html
import json
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

HERE = Path(__file__).resolve().parent
REPO = "https://github.com/Corvus-gent/loading-website/tree/codex/kaoly-crawl-rag/kaoly-crawl-rag"
ORIGIN = "https://kaoly.corvus.gent"
ASSETS = "/journal-assets"
SLUGS = ("from-crawl-to-answer", "reuse-the-index")
RELEASES = tuple(datetime.fromisoformat(f"2026-12-14T{hour}:00:00+01:00") for hour in ("09", "19"))
STATIC_FILES = ("Geist.woff2", "GeistMono.woff2", "OFL-Geist.txt", "kaoly.svg", "style.css")
MARKER = ".kaoly-site-build"
LANGS = ("en", "fr")


def esc(value):
    return html.escape(str(value), quote=True)


def path_for(lang, article=None):
    return f"/{lang}/" + (f"{SLUGS[article]}/" if article is not None else "")


def article_link(lang, entry, index):
    return (f'<a class="item" href="{path_for(lang, index)}">'
            f'<span class="kind">{esc(entry["short"])}<small>14.12.26 · {esc(entry["time"])}</small></span>'
            f'<strong>{esc(entry["title"])}</strong><span class="arrow" aria-hidden="true">→</span></a>')


def vector_map(c):
    points = [(80, 84, "var(--orange)", c["figure_query"]), (114, 125, "#171719", c["figure_hit"]),
              (285, 58, "#fff", c["figure_miss"])]
    markers = "".join(f'<circle cx="{x}" cy="{y}" r="6.5" fill="{fill}" stroke="#171719"/>'
                      f'<text x="{x + 12}" y="{y + 4}" fill="#171719" font-weight="550" '
                      f'stroke="#fafafa" stroke-width="4" paint-order="stroke">{esc(label)}</text>'
                      for x, y, fill, label in points)
    return (f'<figure class="map"><div class="map-head">{esc(c["figure_title"])}<b aria-hidden="true"></b></div>'
            f'<svg class="map-plot" viewBox="0 0 400 180" role="img" aria-label="{esc(c["figure"])}">'
            '<defs><pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse">'
            '<circle cx="7" cy="7" r=".8" fill="#c9c9cd"/></pattern></defs>'
            '<rect width="400" height="180" fill="#fafafa"/><rect width="400" height="180" fill="url(#grid)"/>'
            '<ellipse cx="97" cy="104" rx="38" ry="48" transform="rotate(-32 97 104)" '
            'fill="#fff1e8" fill-opacity=".72" stroke="#e8a27a" stroke-dasharray="3 4"/>'
            '<path d="M80 84L114 125" stroke="#9e471a" stroke-width="1.5"/>'
            f'<g font-family="Geist,Arial,sans-serif" font-size="12">{markers}</g></svg>'
            f'<figcaption>{esc(c["figure_caption"])}</figcaption></figure>')


def home(lang, c, released):
    a, b = c["headline"]
    articles = "".join(article_link(lang, c["articles_data"][i], i) for i in released)
    if not articles:
        articles = f'<div class="pending"><span class="kind">{esc(c["upcoming"])}</span><p>{esc(c["upcoming_detail"])}</p></div>'
    return (f'<main><section class="hero"><div><p class="kind">{esc(c["category"])}</p>'
            f'<h1><span>{esc(a)}</span><span>{esc(b)}</span></h1><p class="deck">{esc(c["deck"])}</p></div>'
            f'{vector_map(c)}</section><section class="index"><h2>{esc(c["articles"])}</h2>{articles}</section></main>')


def educational(lang, c, entry):
    image = f"{ASSETS}/Kaoly-RAG-{lang.upper()}"
    sections = "".join(f'<h2>{esc(head)}</h2><p>{esc(text)}</p>' for head, text in entry["sections"])
    gif = HERE / "assets" / f"Kaoly-RAG-{lang.upper()}.gif"
    animation = ""
    if gif.is_file():
        label = "Open the animated diagram" if lang == "en" else "Ouvrir le schéma animé"
        animation = f'<a href="{image}.gif">{label}</a>'
    sources = (
        "https://developers.google.com/search/docs/fundamentals/how-search-works",
        "https://learn.microsoft.com/azure/architecture/ai-ml/guide/rag/rag-generate-embeddings",
    )
    refs = "".join(f'<a href="{url}">{esc(label)}</a>' for url, label in zip(sources, entry["sources"]))
    return (f'<div class="prose">{sections}</div><figure class="diagram"><a href="{image}.png">'
            f'<img src="{image}.png" width="2256" height="4782" loading="lazy" decoding="async" alt="{esc(entry["diagram_alt"])}">'
            f'</a><figcaption>{esc(entry["figcaption"])}</figcaption></figure>'
            f'<div class="image-links"><a href="{image}.png">{esc(c["view"])}</a>{animation}'
            f'<a href="{ASSETS}/AI-agent-crawling-bottlenecks.png">{esc(entry["crawl_link"])}</a></div>'
            f'<div class="prose"><h2>{esc(entry["sources_title"])}</h2><div class="linkrow">{refs}</div></div>')


def performance(lang, c, entry, data, repo_url):
    repo_link = f'<a href="{esc(repo_url)}">{esc(c["repo_label"])} ↗</a>' if repo_url else ""
    scenarios = data["scenarios"]
    delta = (scenarios["cold_each"]["page_requests"] - scenarios["reuse_once"]["page_requests"]) / scenarios["cold_each"]["page_requests"]
    percent = f"{delta:.1%}"
    if lang == "fr":
        percent = percent.replace(".", ",").replace("%", " %")
    release = f'<p>{esc(entry["open"])}</p>' if repo_url else ""
    rows = []
    for metric, label in [("page_requests", "requests"), ("page_body_bytes", "bytes"),
                          ("passages_embedded", "embeddings"), ("correct", "correct")]:
        values = [str(scenarios[s][metric]) for s in ("cold_each", "reuse_once")]
        if metric == "correct":
            values = [f'{v}/{data["questions"]}' for v in values]
        rows.append(f'<tr><th scope="row">{esc(c[label])}</th><td>{values[0]}</td><td>{values[1]}</td></tr>')
    intro = entry["context"].format(pages=data["pages"], questions=data["questions"])
    refresh = c["refresh_copy"].format(**scenarios["refresh_one"])
    return (f'<section class="metric"><div class="measured"><strong>{esc(percent)}</strong><span>{esc(entry["reduction"])}</span></div>'
            f'<p>{esc(intro)}</p><table><thead><tr><th scope="col">{esc(c["measure"])}</th>'
            f'<th scope="col">{esc(c["baseline"])}</th><th scope="col">{esc(c["reuse"])}</th></tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></section><div class="prose">'
            f'<h2>{esc(entry["why_title"])}</h2><p>{esc(entry["why"])}</p>'
            f'<h2>{esc(c["refresh"])}</h2><p>{esc(refresh)}</p>'
            f'<h2>{esc(entry["scope_title"])}</h2><p>{esc(entry["scope"])}</p>'
            f'<h2>{esc(entry["modes_title"])}</h2>{release}<p>{esc(entry["modes"])}</p>'
            f'<h2>{esc(c["method"])}</h2><p>{esc(entry["run"])}</p>'
            '<pre><code>python benchmarks/run.py --out local-results.json</code></pre>'
            f'<div class="linkrow">{repo_link}'
            f'<a href="{ASSETS}/results.json">{esc(c["measurement"])}</a></div></div>')


def article_page(lang, c, i, released, data, repo_url):
    entry = c["articles_data"][i]
    content = educational(lang, c, entry) if i == 0 else performance(lang, c, entry, data, repo_url)
    others = [j for j in released if j != i]
    next_link = ""
    if others:
        j = others[0]
        next_link = (f'<aside class="next"><p>{esc(c["related"])}</p>'
                     f'<a href="{path_for(lang, j)}">{esc(c["articles_data"][j]["title"])} →</a></aside>')
    return (f'<main class="article"><div class="article-nav"><a href="/{lang}/">← {esc(c["home"])}</a>'
            f'<time datetime="{RELEASES[i].isoformat()}">14.12.26 · {esc(entry["time"])}</time></div>'
            f'<header><p class="kind">{esc(entry["short"])}</p><h1>{esc(entry["title"])}</h1>'
            f'<p class="deck">{esc(entry["subtitle"])}</p></header>{content}{next_link}</main>')


def page(lang, c, i, released, data, repo_url):
    entry = c["articles_data"][i] if i is not None else {}
    title = esc(entry.get("title", c["home_title"]) + " · Kaoly")
    description = esc(entry.get("subtitle", c["deck"]))
    canonical = ORIGIN + path_for(lang, i)
    alternates = "".join(f'<link rel="alternate" hreflang="{l}" href="{ORIGIN}{path_for(l, i)}">' for l in LANGS)
    alts = "".join(f'<a href="{path_for(l, i)}" lang="{l}" hreflang="{l}"'
                   + (' aria-current="true"' if l == lang else '') + f'>{l.upper()}</a>' for l in LANGS)
    github = f'<a href="{esc(repo_url)}">GitHub ↗</a>' if (repo_url and 1 in released) else ''
    body = home(lang, c, released) if i is None else article_page(lang, c, i, released, data, repo_url)
    og = ""
    if i == 0:
        url = f"{ORIGIN}{ASSETS}/Kaoly-RAG-{lang.upper()}.png"
        og = f'<meta property="og:image" content="{url}"><meta property="og:image:alt" content="{esc(entry["diagram_alt"])}">'
    return f'''<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{description}"><link rel="canonical" href="{canonical}">{alternates}
<meta property="og:type" content="{'article' if i is not None else 'website'}"><meta property="og:title" content="{title}">
<meta property="og:description" content="{description}"><meta property="og:url" content="{canonical}">{og}
<link rel="icon" href="{ASSETS}/kaoly.svg" type="image/svg+xml"><link rel="stylesheet" href="{ASSETS}/style.css">
</head><body><div class="wrap"><header class="top"><a class="logo" href="/{lang}/"><img src="{ASSETS}/kaoly.svg" alt="">Kaoly</a>
<nav class="tools" aria-label="Navigation"><a href="/{lang}/">{esc(c["nav"])}</a><span class="lang">{alts}</span></nav></header>
{body}<footer class="foot"><span>kaoly.corvus.gent</span>{github}</footer></div></body></html>'''


def build(dest, as_of, repo_url=REPO):
    released = [i for i, t in enumerate(RELEASES) if t <= as_of]
    data = {}
    if 1 in released:
        data = json.loads((HERE.parent / "benchmarks/results.json").read_text())
    dest = dest.resolve()
    if dest.exists() and (not dest.is_dir() or (any(dest.iterdir()) and not (dest / MARKER).is_file())):
        raise ValueError(f"Choose an empty output directory or an earlier Kaoly build: {dest}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        stage = Path(tmp) / "dist"
        assets = stage / ASSETS.lstrip("/")
        assets.mkdir(parents=True)
        for name in STATIC_FILES:
            shutil.copyfile(HERE / "assets" / name, assets / name)
        if 0 in released:
            for image in sorted((HERE / "assets").iterdir()):
                if image.suffix in (".png", ".gif"):
                    shutil.copyfile(image, assets / image.name)
        if 1 in released:
            shutil.copyfile(HERE.parent / "benchmarks/results.json", assets / "results.json")
        paths = []
        for lang in LANGS:
            c = json.loads((HERE / "content" / f"{lang}.json").read_text(encoding="utf-8"))
            for i in [None, *released]:
                p = path_for(lang, i)
                content = page(lang, c, i, released, data, repo_url)
                out = stage / p.strip("/") / "index.html"
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(content, encoding="utf-8")
                if i is None and lang == "en":
                    (stage / "index.html").write_text(content, encoding="utf-8")
                paths.append(p)
        sitemap = ''.join(f'<url><loc>{esc(urljoin(ORIGIN,p))}</loc></url>' for p in paths)
        (stage / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + sitemap + '</urlset>\n')
        (stage / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {ORIGIN}/sitemap.xml\n")
        (stage / MARKER).touch()
        if dest.exists():
            shutil.rmtree(dest)
        stage.rename(dest)
    print(f"{len(released)} released articles per language → {dest}")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path, default=HERE.parent / "dist")
    cli.add_argument("--as-of", help="ISO timestamp with UTC offset (default: current time)")
    cli.add_argument("--repo-url", default=REPO, help="Public source repository URL")
    cli.add_argument("--hide-repo-link", action="store_true", help="Omit external repository links")
    args = cli.parse_args()
    when = datetime.fromisoformat(args.as_of) if args.as_of else datetime.now(timezone.utc)
    if when.utcoffset() is None:
        cli.error("--as-of requires a time zone offset")
    build(args.output, when, None if args.hide_repo_link else args.repo_url)
