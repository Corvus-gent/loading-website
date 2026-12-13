# Publish the blog on Vercel

The deploy package turns the bilingual static site into a small Node.js function. It uses the server clock to select the prelaunch, morning or evening files. HTML, diagrams, sitemap and benchmark JSON share the same gate. There is no client clock override, scheduled rebuild or API key. Server responses use `no-store` so old 404s cannot mask a new release. The source and dated snapshots live outside the public file directory.

From the repository root, build into an empty directory and check the Brussels release boundaries:

```sh
python deploy/package.py --output /tmp/kaoly-blog
node deploy/check.cjs /tmp/kaoly-blog
```

By default only the educational release at 09:00 Brussels time on 14 December 2026 is armed. Once the source repository and benchmark are publicly reachable, add `--public-release` to also arm the 19:00 release. The check covers both modes. Keep the packager's timestamps aligned with the editorial schedule in `site/build.py`.

The directory is ready to deploy to the standalone `kaoly-crawl-rag` Vercel project. Keep the existing domain assigned to its current shared project. A host-specific external rewrite sends only the blog home, language/article paths, journal assets and metadata to the blog origin. Existing shop and voting routes are handled by the shared project.
