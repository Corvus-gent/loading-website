"""Run from any directory with Python 3.10+; no internet or API keys required."""
import argparse
from collections import Counter
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

from fixture import Fixture, MODEL, QUESTIONS


ROOT = Path(__file__).resolve().parents[1]
FIELDS = ("page_requests", "page_body_bytes", "not_modified", "robots_requests", "passages_embedded", "query_vectors", "correct")


def cli(*args):
    run = subprocess.run([sys.executable, "-m", "kaoly", *map(str, args)], cwd=ROOT, capture_output=True, text=True, timeout=30)
    if run.returncode:
        raise RuntimeError(f"kaoly {args[0]} failed: {run.stderr or run.stdout}")
    return json.loads(run.stdout)


def crawl(site, db):
    before = site.counts.copy()
    result = cli("crawl", site.url + "/", "--db", db, "--max-pages", 20, "--delay", 0,
                 "--embed-model", MODEL, "--ollama-url", site.url)
    observed = site.counts - before
    for key, actual in (("page_requests", "page_requests"), ("downloaded_bytes", "page_body_bytes"),
                        ("not_modified", "not_modified"), ("passages_embedded", "vectors_computed")):
        if result[key] != observed[actual]:
            raise RuntimeError(f"{key}: CLI={result[key]}, fixture={observed[actual]}")
    if result["errors"]:
        raise RuntimeError(f"Crawl errors: {result['errors']}")
    observed["passages_embedded"] = observed.pop("vectors_computed", 0)
    return observed


def ask(site, db, case):
    question, expected_path, clause = case
    before = site.counts.copy()
    result = cli("ask", question, "--db", db, "--top-k", 1, "--ollama-url", site.url)
    observed = site.counts - before
    sources = result["sources"]
    got = [(urlsplit(s["url"]).path, s["text"]) for s in sources]
    if len(got) != 1 or got[0][0] != expected_path or clause.casefold() not in got[0][1].casefold():
        raise RuntimeError(f"Incorrect top result for {question!r}: expected {expected_path!r} with {clause!r}, got {got!r}")
    if observed["page_requests"] or observed["robots_requests"] or observed["vectors_computed"] != 1:
        raise RuntimeError(f"Unexpected query work: {observed}")
    observed["correct"] = 1
    observed["query_vectors"] = observed.pop("vectors_computed")
    return observed, got[0]


def report(counter):
    return {name: counter[name] for name in FIELDS}


def benchmark():
    with tempfile.TemporaryDirectory() as tmp, Fixture() as site:
        folder = Path(tmp)
        scenarios = {}
        cold, cold_sources = Counter(), []
        for n, case in enumerate(QUESTIONS):
            db = folder / f"cold-{n}.sqlite"
            cold += crawl(site, db)
            counts, source = ask(site, db, case)
            cold += counts
            cold_sources.append(source)
        scenarios["cold_each"] = report(cold)

        shared = folder / "reuse.sqlite"
        initial = crawl(site, shared)
        scenarios["initial_build"] = report(initial)
        warm = Counter()
        for case, cold_source in zip(QUESTIONS, cold_sources):
            counts, warm_source = ask(site, shared, case)
            if warm_source != cold_source:
                raise RuntimeError(f"Cold and reused sources differ for {case[0]!r}")
            warm += counts
        scenarios["warm_queries"] = report(warm)
        scenarios["reuse_once"] = report(initial + warm)
        unchanged = crawl(site, shared)
        if unchanged["not_modified"] != len(site.pages) or unchanged["passages_embedded"]:
            raise RuntimeError(f"Unchanged refresh reprocessed pages: {unchanged}")
        scenarios["refresh_unchanged"] = report(unchanged)

        site.pages["/battery"] = site.pages["/battery"].replace("70 percent", "80 percent")
        changed = crawl(site, shared)
        counts, updated = ask(site, shared, (QUESTIONS[0][0], "/battery", "80 percent"))
        if ("70 percent" in updated[1] or changed["not_modified"] != len(site.pages)-1
                or changed["passages_embedded"] <= 0 or changed["passages_embedded"] >= initial["passages_embedded"]):
            raise RuntimeError(f"Expected a selective update: {changed}, {updated}")
        scenarios["refresh_one"] = report(changed + counts)

        return {"format_version": 1, "questions": len(QUESTIONS), "pages": len(site.pages),
                "backend": MODEL, "scenarios": scenarios}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Optional destination for deterministic JSON")
    args = parser.parse_args()
    rendered = json.dumps(benchmark(), indent=2) + "\n"
    if args.out:
        args.out.write_text(rendered, encoding="utf-8")
    print(rendered, end="")
