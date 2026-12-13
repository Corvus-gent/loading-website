# Reproduce the comparison

From the repository root, run:

```sh
python benchmarks/run.py --out benchmarks/results.json
```

The runner starts two local test endpoints on one ephemeral loopback port and uses the public `python -m kaoly` CLI in fresh processes. No accounts, external sites, or downloaded models are required. The JSON contains work counts and is deterministic. A wrong clause, changed ranking between cold and warm runs, or surprise network request fails the command.

## What changes between runs

The five-page fictional rental site has a directory and four policy pages. Eight questions cover charges, keys, mileage, and pickup documents. Every question has one expected source path and a required phrase from its clause. Both paths use the same crawler, index code, vector backend, question order, and top-one retrieval.

| Scenario | What it measures |
| --- | --- |
| `cold_each` | Rebuild a fresh index before each of the eight questions. |
| `initial_build` | Crawl and index the site once. |
| `warm_queries` | Ask all eight questions against that persisted index. |
| `reuse_once` | Initial build plus all eight warm queries, including the cost to build the index. |
| `refresh_unchanged` | Revalidate every page using ETags, with no changed content. |
| `refresh_one` | Change the battery threshold from 70 to 80 percent, refresh, then ask the battery question again. The new clause must be returned and the answer passage must no longer contain the old threshold. |

## How to read the counters

The fixture counts page requests and HTML response-body bytes. Robots requests are reported separately. Byte counts exclude HTTP headers, robots, and embedding API traffic. `not_modified` counts HTTP 304 responses. `passages_embedded` and `query_vectors` count text inputs to the embedding endpoint, not HTTP batch calls. Server and CLI counters are cross-checked. `correct` counts queries whose first result contains the expected clause at the expected source path. Cold and warm source text must match exactly.

The fixture implements the Ollama embedding request format using 256-dimensional hashed word counts. The actual CLI handles crawling, persistence, passage deduplication, query embedding, ranking, and source selection. This fixture keeps model inference deterministic so the comparison isolates repeated work. It measures neither production latency nor semantic model quality, generated answers, GPU cost, tokens, or RAM. Production gains depend on query repetition, page changes, freshness policy, and model choice. A system that already reuses its index would not exhibit the cold baseline's repeated work.
