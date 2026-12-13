# Kaoly Crawl & RAG

A small, runnable example of how a web agent can answer another question without crawling the same website again. Crawl one site into SQLite, retrieve source passages locally, and optionally pass the passages and question to an Ollama chat model.

## Get the code

The public release is in the Corvus launch repo. To download just this project from its dedicated branch:

```sh
git clone --filter=blob:none --sparse --single-branch --branch codex/kaoly-crawl-rag https://github.com/Corvus-gent/loading-website.git kaoly-launch
git -C kaoly-launch sparse-checkout set kaoly-crawl-rag
cd kaoly-launch/kaoly-crawl-rag
```

## Run it

Requires Python 3.10+ and SQLite with FTS5. The default CLI uses the Python standard library. Run the included end-to-end demo immediately after cloning:

```sh
python benchmarks/run.py --out /tmp/kaoly-results.json
```

The demo serves a fictional rental website on localhost, asks eight questions, changes one policy, and checks that the next refresh retrieves the new clause.

To index a website and query it:

```sh
python -m kaoly crawl https://example.org/ --db demo.sqlite --max-pages 10
python -m kaoly ask "What is this domain used for?" --db demo.sqlite
```

The default mode ranks passages with SQLite FTS5/BM25 and prints excerpts with source URLs. Re-run the same crawl to refresh. The crawler stays on the seed's origin, checks robots.txt, and reads up to 2 MiB per HTML page. JavaScript rendering and PDF extraction are outside this first version.

## Use embeddings and generate an answer

With an Ollama server running locally, install the two models you want to use. For example:

```sh
ollama pull nomic-embed-text
ollama pull llama3.2
python -m kaoly crawl https://example.org/ --db semantic.sqlite --embed-model nomic-embed-text
python -m kaoly ask "Why does this domain exist?" --db semantic.sqlite --generate-model llama3.2
```

The first command to the crawler saves the text, vectors, and source references. At query time the index supplies passages for the chosen chat model. This implementation uses exact similarity search, suitable for a small collection. Use a fresh database to change embedding models. The JSON includes the source excerpts so you can check a generated answer against the page.

## What we measured

The included fixture compares rebuilding the same index before each question with building it once and reusing it for all eight. Both paths use the same crawler and deterministic 256-dimensional feature-hash encoder. The published counts include the initial build.

| Eight questions over five local pages | Rebuild per question | Reuse index |
| --- | ---: | ---: |
| Page requests, excluding robots.txt | 40 | 5 |
| HTML body bytes | 6,248 | 781 |
| Passage vectors computed | 48 | 6 |
| Query vectors computed | 8 | 8 |
| Correct first passage and source | 8/8 | 8/8 |

One changed clause required one fresh passage vector. These counts quantify repeated work on the fixture. They do not measure production latency, memory, or generated-answer quality. [Method](benchmarks/README.md) · [Raw JSON](benchmarks/results.json)

## Blog and media

The English and French lessons explain the pipeline and then walk through the benchmark. Build the public snapshot for the current time, or preview the complete release:

```sh
python site/build.py --output dist
python site/build.py --as-of 2026-12-14T19:00:00+01:00 --output dist
python -m http.server 8000 --directory dist
```

The two article release times are 09:00 and 19:00 Europe/Brussels on 14 December 2026. A static export contains the articles available at its build time. The [Vercel package](deploy/README.md) selects the correct release at request time.

Both versions of the guided tour start on the full flyer and follow the arrows for 30 seconds. [English GIF](site/assets/Kaoly-RAG-EN.gif) · [Animation française](site/assets/Kaoly-RAG-FR.gif). Regenerate them with Pillow and `python tools/render_rag_tours.py`.

[Blog](https://kaoly.corvus.gent/) · [Social copy](social/)

## License

The software and original documentation are available under the [MIT License](LICENSE). Bundled fonts have their [own license](site/assets/OFL-Geist.txt). The Kaoly name and logo identify the project.
