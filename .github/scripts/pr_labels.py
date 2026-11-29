"""Synchronize Corvus pull request labels using the authenticated GitHub CLI."""
import argparse
import json
import os
import subprocess
import time
from urllib.parse import quote, urlencode


def group(prefix, color, descriptions):
    return {prefix + name: (color, description) for name, description in descriptions.items()}


MERGE = {
    "ready to merge": ("0E8A16", "Targets production, GitHub is CLEAN, checks passed, reviews and holds cleared."),
    "merge: conflicts": ("B60205", "GitHub reports a conflict with the PR's current base branch."),
    "merge: draft": ("6E7781", "Still a draft. The author controls when it is ready for review."),
    "merge: on hold": ("A33382", "A maintainer recorded a decision or closure review before merging."),
    "merge: stacked": ("7958A8", "Targets another branch. Integrate the parent before releasing to production."),
    "merge: needs review": ("D4A72C", "A review is outstanding or a reviewer requested changes."),
    "merge: checks failing": ("CF222E", "One or more checks failed or GitHub reports an unstable merge."),
    "merge: waiting": ("D4A72C", "Checks are pending, missing or GitHub is still calculating readiness."),
    "merge: update branch": ("B76E00", "GitHub reports that the branch must be updated against its base."),
    "merge: blocked": ("953800", "GitHub reports a merge rule, merge hook or other unsatisfied condition."),
    "merge: merged": ("8250DF", "GitHub recorded the merge. Deployment is tracked separately."),
    "merge: closed": ("6E7781", "Closed without merging."),
}
CI = {
    "ci: passing": ("1A7F37", "GitHub reports a successful combined check status for the current head."),
    "ci: failing": ("CF222E", "GitHub reports a failed or errored combined check status for the current head."),
    "ci: pending": ("D4A72C", "Reported checks are pending or expected on the current head."),
    "ci: no result": ("6E7781", "The current head has no reported checks or no usable combined status."),
}
FLAGS = group("flow: ", "D8C7F0", {
    "draft": "GitHub draft. Can coexist with conflicts and failing checks.",
    "stacked": "The PR base differs from the repository's default branch.",
})
SIZE = group("size: ", "C5DAF5", {
    "S": "Up to 5 changed files.", "M": "6–25 changed files.",
    "L": "26–99 changed files.", "XL": "100 or more changed files.",
})
TRIAGE = {"triage: needed": ("EDEDED", "Needs an area, exactly one type and exactly one priority.")}
PRIORITY = {
    "priority: P0": ("B60205", "Active production incident or immediate release blocker."),
    "priority: P1": ("D93F0B", "Next review or release priority."),
    "priority: P2": ("FBCA04", "Normal review queue."),
    "priority: P3": ("C2E0C6", "Backlog or lower urgency."),
}
AREAS = group("area: ", "C5DEF5", {
    "payments": "Donations, support tiers and checkout.",
    "platform": "Hosting, routing, CI, deployment and repository tooling.",
    "security": "Authentication, privacy, CSP and access control.",
    "assets": "Media, delivery and site assets.",
    "cube": "Cube pages, game engine and experiments.",
    "court": "The Court gallery, portrait reporting and takedown handling.",
    "interface": "Shared browser UI, accessibility and interaction design.",
    "leadhunter": "The private Leadhunter dashboard and its browser flows.",
    "rust": "Rust application migration and its engineering ledger.",
    "email": "Mail delivery, addresses and email domains.",
    "localization": "Language selection, translations and localized UI.",
    "discovery": "Navigation, SEO, social previews and paths into the site.",
    "editorial": "Site copy, profile pages, wiki and published documentation.",
    "hackathons": "Hackathon pages, projects and partner credits.",
    "community": "Legion, accounts, daily engagement and community features.",
    "data": "Storage, Redis, data migration and analytics.",
})
TYPES = group("type: ", "BFDADC", {
    "fix": "Corrects existing behavior or published content.",
    "feature": "Adds visitor-facing or operator-facing functionality.",
    "infrastructure": "Changes delivery, runtime or storage infrastructure.",
    "documentation": "Primarily changes guides, records or technical documentation.",
    "content": "Primarily creates or revises editorial or visual material.",
})
REVIEWS = group("review: ", "E4D0F5", {
    "technical": "Needs engineering judgment on implementation or compatibility.",
    "creative": "Needs editorial, content or visual judgment.",
    "security": "Needs authentication, privacy or security review.",
})
HOLDS = group("hold: ", "F6BFD3", {
    "owner decision": "An explicit product or publication decision is pending.",
    "closure review": "Check whether this PR is obsolete before integrating it.",
})
AUTOMATIC = MERGE | CI | FLAGS | SIZE | TRIAGE
CATALOG = AUTOMATIC | PRIORITY | AREAS | TYPES | REVIEWS | HOLDS

PR_FIELDS = """
    number state isDraft baseRefName mergeable mergeStateStatus reviewDecision changedFiles
    reviewRequests(first: 1) { totalCount }
    labels(first: 100) { nodes { name } pageInfo { hasNextPage } }
    commits(last: 1) { nodes { commit { oid statusCheckRollup { state contexts(first: 1) { totalCount } } } } }
"""
OPEN = """
  query($owner:String!, $name:String!, $after:String) {
    repository(owner:$owner, name:$name) {
      defaultBranchRef { name }
      pullRequests(states:OPEN, first:50, after:$after) {
        nodes { %s }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
""" % PR_FIELDS
SINGLE = """
  query($owner:String!, $name:String!, $number:Int!) {
    repository(owner:$owner, name:$name) {
      defaultBranchRef { name }
      pullRequest(number:$number) { %s }
    }
  }
""" % PR_FIELDS


def api(path, method="GET", payload=None, paginate=False):
    args = ["gh", "api", "--method", method, path]
    if paginate:
        args.extend(["--paginate", "--slurp"])
    if payload is not None:
        args.extend(["--input", "-"])
    output = subprocess.check_output(args, input=json.dumps(payload) if payload is not None else None, text=True)
    return json.loads(output) if output.strip() else None


def ensure_catalog(repo):
    endpoint = f"repos/{repo}/labels"
    existing = {row["name"]: row for page in api(endpoint + "?per_page=100", paginate=True) for row in page}
    for name, (color, description) in CATALOG.items():
        row = existing.get(name)
        if row is None:
            api(endpoint, "POST", {"name": name, "color": color, "description": description})
        elif (row["color"].upper(), row["description"]) != (color, description):
            api(f"{endpoint}/{quote(name, safe='')}", "PATCH", {"color": color, "description": description})


def pull_requests(repo, number):
    owner, name = repo.split("/")
    variables = {"owner": owner, "name": name}
    if number:
        variables["number"] = number
    while True:
        root = api("graphql", "POST", {"query": SINGLE if number else OPEN, "variables": variables})["data"]["repository"]
        base = root["defaultBranchRef"]["name"]
        if number:
            yield base, root["pullRequest"]
            return
        page = root["pullRequests"]
        for pr in page["nodes"]:
            yield base, pr
        if not page["pageInfo"]["hasNextPage"]:
            return
        variables["after"] = page["pageInfo"]["endCursor"]


def resolve_unknown(repo, pr):
    if pr["state"] != "OPEN" or "UNKNOWN" not in (pr["mergeable"], pr["mergeStateStatus"]):
        return pr
    # Listing PRs can return UNKNOWN after a base push. Reading a PR by number
    # asks GitHub to compute the test merge. Match the head before using it.
    commits = pr["commits"]["nodes"]
    head = commits[-1]["commit"]["oid"] if commits else None
    for delay in (0, 1, 2):
        if delay:
            time.sleep(delay)
        detail = api(f"repos/{repo}/pulls/{pr['number']}")
        if detail["head"]["sha"] != head or detail["base"]["ref"] != pr["baseRefName"] or detail["state"] != "open":
            return next(pull_requests(repo, pr["number"]))[1]
        state = (detail.get("mergeable_state") or "unknown").upper()
        if detail.get("mergeable") is not None and state != "UNKNOWN":
            return pr | {"mergeable": "MERGEABLE" if detail["mergeable"] else "CONFLICTING", "mergeStateStatus": state}
    return pr


def ci_label(pr):
    commits = pr["commits"]["nodes"]
    rollup = commits[-1]["commit"]["statusCheckRollup"] if commits else None
    if not rollup or not rollup["contexts"]["totalCount"]:
        return "ci: no result"
    return {
        "SUCCESS": "ci: passing", "FAILURE": "ci: failing", "ERROR": "ci: failing",
        "PENDING": "ci: pending", "EXPECTED": "ci: pending",
    }.get(rollup["state"], "ci: no result")


def merge_label(pr, base, labels, ci):
    state = pr["mergeStateStatus"]
    if state == "DIRTY" or pr["mergeable"] == "CONFLICTING":
        return "merge: conflicts"
    if pr["isDraft"] or state == "DRAFT":
        return "merge: draft"
    if labels.intersection(HOLDS):
        return "merge: on hold"
    if pr["baseRefName"] != base:
        return "merge: stacked"
    if pr["reviewDecision"] in ("REVIEW_REQUIRED", "CHANGES_REQUESTED") or pr["reviewRequests"]["totalCount"]:
        return "merge: needs review"
    if state == "BEHIND":
        return "merge: update branch"
    if state in ("BLOCKED", "HAS_HOOKS"):
        return "merge: blocked"
    if ci == "ci: failing":
        return "merge: checks failing"
    if ci != "ci: passing" or pr["mergeable"] == "UNKNOWN" or state == "UNKNOWN":
        return "merge: waiting"
    if state == "UNSTABLE":
        return "merge: checks failing"
    if state == "CLEAN" and pr["mergeable"] == "MERGEABLE":
        return "ready to merge"
    return "merge: blocked"


def derived(pr, base, labels):
    if pr["state"] != "OPEN":
        return {"merge: merged" if pr["state"] == "MERGED" else "merge: closed"}
    ci = ci_label(pr)
    files = pr["changedFiles"]
    size = next((name for limit, name in [(5, "S"), (25, "M"), (99, "L")] if files <= limit), "XL")
    result = {ci, "size: " + size, merge_label(pr, base, labels, ci)}
    if pr["isDraft"]:
        result.add("flow: draft")
    if pr["baseRefName"] != base:
        result.add("flow: stacked")
    if not labels.intersection(AREAS) or len(labels.intersection(TYPES)) != 1 or len(labels.intersection(PRIORITY)) != 1:
        result.add("triage: needed")
    return result


def targets(repo, number):
    yield from pull_requests(repo, number)
    if number:
        return
    # Recover a missed close event. Search only closed PRs still carrying an open-state label.
    open_labels = sorted(MERGE.keys() - {"merge: merged", "merge: closed"})
    labels = ",".join(f'"{name}"' for name in open_labels)
    query = urlencode({"q": f"repo:{repo} is:pr is:closed label:{labels}", "per_page": 100})
    for page in api("search/issues?" + query, paginate=True):
        for issue in page["items"]:
            yield from pull_requests(repo, issue["number"])


def reconcile(repo, number=None, dry_run=False):
    for base, pr in targets(repo, number):
        pr = resolve_unknown(repo, pr)
        endpoint = f"repos/{repo}/issues/{pr['number']}/labels"
        labels = {row["name"] for row in pr["labels"]["nodes"]}
        if pr["labels"]["pageInfo"]["hasNextPage"]:
            labels = {row["name"] for page in api(endpoint + "?per_page=100", paginate=True) for row in page}
        desired = derived(pr, base, labels)
        remove = sorted(labels.intersection(AUTOMATIC) - desired)
        add = sorted(desired - labels)
        if not (add or remove):
            continue
        print(f"#{pr['number']} remove={remove} add={add}", flush=True)
        if not dry_run:
            for name in remove:
                api(f"{endpoint}/{quote(name, safe='')}", "DELETE")
            if add:
                api(endpoint, "POST", {"labels": add})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY"), required="GITHUB_REPOSITORY" not in os.environ)
    parser.add_argument("--number", type=int, help="Refresh one PR, including a recently closed PR.")
    parser.add_argument("--dry-run", action="store_true", help="Print proposed PR label changes.")
    parser.add_argument("--catalog-only", action="store_true", help="Create or update the repository's managed label definitions.")
    args = parser.parse_args()
    if args.catalog_only and args.dry_run:
        parser.error("--catalog-only writes label definitions and cannot be combined with --dry-run")
    if args.catalog_only:
        ensure_catalog(args.repo)
    else:
        reconcile(args.repo, args.number, args.dry_run)
