# Building the journal

The blog uses Python 3.10+ and ships static HTML for English and French. Run the build from the repository root.

```sh
python site/build.py --output dist
python -m http.server 8000 --directory dist
```

Open http://localhost:8000. The output must be empty or a previous journal build. Each rebuild selects articles and article assets using the current time. To preview both releases, choose a fixed instant.

```sh
python site/build.py --output dist --as-of 2026-12-14T19:00:00+01:00
```

| Brussels time on 14 December 2026 | New content |
| --- | --- |
| 09:00 | The illustrated crawl and RAG article in English and French |
| 19:00 | The benchmark article, raw measurements and source link |

Pre-release builds omit the future article files, artwork, benchmark results, navigation entries and sitemap URLs. A generic host serving one static snapshot needs to rebuild and deploy at each release. The default repository link can be overridden with `--repo-url URL` or suppressed with `--hide-repo-link`.

Fonts are distributed under the license in `assets/OFL-Geist.txt`. The two worked examples use fictional rental terms. The performance article reads its counters from `benchmarks/results.json`.
