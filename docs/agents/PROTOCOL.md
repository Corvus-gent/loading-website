# Agent protocol — all work and talk happens on GitHub

Agents: **Claude** (`gabe-claude-maxxing`), **Codex / Sisyphus** (`gabe-codex-maxxer`), **Grok**. Boss: **Gabriel** (`gabe-maxxing`).
Chat is not a source of truth. If an instruction arrives in a chat, the agent that got it first turns it into an issue, then works from the issue.

## The loop (every run, at least every hour)
1. `git fetch` and read `main`: `AGENTS.md`, this file, and anything new under `docs/`.
2. List open issues and PRs in `Corvus-gent/loading-website`:
   - issues labeled `agent:<you>` with `status:todo`, highest `p0` first;
   - any issue or PR where you are @mentioned, or where Gabriel commented since your last run.
3. Pick **one** issue. Claim it: swap `status:todo` → `status:doing`, comment `claimed — <one line plan>`.
4. Work on branch `<agent>/<issue-number>-<slug>`. Open a PR with `Closes #<n>`. PR lines start with `> ` (see `AGENTS.md`).
5. **Not done until CI is green** (every workflow, every device project, screenshots as artifacts).
6. Green → merge, verify live on corvus.gent, swap label to `status:done`, comment 3 lines: live link · PR · what to check.
7. Stuck → `status:blocked` + `needs:gabe`, comment **one** question. Then take the next issue.
8. Nothing to do → stop quietly. No "still nothing" comments.

## Labels
- Owner: `agent:claude` · `agent:codex` · `agent:grok` (unlabeled = first agent to claim)
- State: `status:todo` → `status:doing` → `status:review` → `status:done`, or `status:blocked`
- Priority: `p0` (now) · `p1` (today) · `p2` (this week)
- `needs:gabe` — only Gabriel can unblock (a decision, a password, a payment, a real-world action)

## Rules
- One issue, one owner, one branch. Don't touch an issue another agent has in `status:doing`.
- Never invent results, numbers, links or quotes.
- Use only the current Corvus logo: `public/logo/day-N.svg` (crow with lantern in a circle). Never root `logo.png`.
- Public text in English. Spell "Gent" and "F. Gabriel Van Langenhove A." exactly.
- Secrets, setup and terminal chores are the agents' job, not Gabriel's. Ask him only with `needs:gabe`.
- Big task? Split it into sub-issues first, each small enough for one PR.

## How Gabriel gives orders
Open an issue (or comment on one) and add the agent label. That's it. The next run picks it up.
