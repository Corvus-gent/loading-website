# Pull request labels

Open the [merge queue](https://github.com/Corvus-gent/loading-website/pulls?q=is%3Apr+is%3Aopen+label%3A%22ready+to+merge%22), [owner decisions](https://github.com/Corvus-gent/loading-website/pulls?q=is%3Apr+is%3Aopen+label%3A%22hold%3A+owner+decision%22) or [untriaged PRs](https://github.com/Corvus-gent/loading-website/pulls?q=is%3Apr+is%3Aopen+label%3A%22triage%3A+needed%22).

## Maintainer labels

| Family | How to use it |
| --- | --- |
| `priority:` | Choose one. P0 means an active incident or immediate release blocker, P1 is next for review, P2 is the normal queue and P3 is backlog. |
| `type:` | Choose one of fix, feature, infrastructure, documentation or content. |
| `area:` | Choose one or more affected parts of Corvus, such as payments, localization or Cube. |
| `review:` | Route work to someone who can make a technical, creative or security judgment. A formal review request is tracked through GitHub’s reviewer control. |
| `hold:` | Use `hold: owner decision` for an outstanding product or publication choice. Use `hold: closure review` for a possible duplicate or obsolete change. Remove the hold when the decision has been made. |

## Automatic labels

| Family | What it tells you |
| --- | --- |
| `ready to merge` or one `merge:` label | Readiness or the first reason the PR stays out of the merge queue. |
| `ci:` | GitHub’s combined check status for the latest PR commit. |
| `flow:` | Draft and stacked flags stay visible even when another condition takes precedence. A stacked PR targets a branch other than the default branch. |
| `size:` | Changed files. S is 1–5 (also used for an empty diff), M is 6–25, L is 26–99 and XL is 100 or more. |
| `triage: needed` | An area is missing, or the PR needs exactly one type and one priority. |

A PR earns `ready to merge` when it targets the default branch, is out of draft, has no hold or outstanding review, and GitHub reports both `MERGEABLE` and `CLEAN` with a successful check rollup. Conflicts take precedence on the merge label. The CI label still shows whether checks passed. Priority and size are independent of readiness.

The **PR labels** workflow runs on PR updates, pushes to `main` and twice an hour. The scheduled pass picks up completed checks, reviews, changes in mergeability and missed events. After a PR closes, its automatic labels become `merge: merged` or `merge: closed`. Maintainer labels stay on the record.

Run **Actions → PR labels → Run workflow** for an immediate full refresh. To inspect proposed changes locally:

```sh
python3 .github/scripts/pr_labels.py --repo Corvus-gent/loading-website --dry-run
```

The [label definitions](scripts/pr_labels.py) set the colors, descriptions and readiness rules. GitHub branch protection and deployment checks continue to control releases.
