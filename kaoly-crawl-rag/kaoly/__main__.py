"""Command line entry points for the website index."""

import argparse
from contextlib import closing
import json
import math
import os
from pathlib import Path
import sqlite3
import sys

from .crawler import crawl
from .index import connect, query


def main():
    parser = argparse.ArgumentParser(description="Crawl a public website and search its saved passages.")
    commands = parser.add_subparsers(dest="command", required=True)
    fetch = commands.add_parser("crawl", help="Build or refresh a single website index")
    fetch.add_argument("url")
    fetch.add_argument("--max-pages", type=int, default=30)
    fetch.add_argument("--delay", type=float, default=0.25, help="Minimum seconds between requests")
    fetch.add_argument("--embed-model", help="Installed Ollama embedding model; inferred on refresh")
    ask = commands.add_parser("ask", help="Retrieve excerpts and optionally generate a cited answer")
    ask.add_argument("question")
    ask.add_argument("--top-k", type=int, default=3)
    ask.add_argument("--generate-model", help="Installed Ollama chat model")
    for command in [fetch, ask]:
        command.add_argument("--db", default="kaoly.sqlite", help="Path to the SQLite index")
        command.add_argument("--ollama-url", default=os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434"))
    args = parser.parse_args()
    try:
        if args.command == "crawl":
            if args.max_pages < 1 or args.delay < 0 or not math.isfinite(args.delay):
                parser.error("--max-pages must be positive and --delay finite and nonnegative")
            result = crawl(args.url, args.db, args.max_pages, args.delay, args.embed_model, args.ollama_url)
        else:
            if args.top_k < 1 or not args.question.strip():
                parser.error("Provide a nonempty question and a positive --top-k")
            if not Path(args.db).is_file():
                parser.error("Index not found. Run the crawl command first.")
            with closing(connect(args.db)) as db:
                result = query(db, args.question, args.top_k, args.ollama_url, args.generate_model)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 1 if result.get("errors") else 0
    except (ValueError, KeyError, sqlite3.Error, OSError) as exc:
        print(f"kaoly: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
