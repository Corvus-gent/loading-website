import unittest
from unittest.mock import patch

from pr_labels import derived, resolve_unknown


def example(**changes):
    return {
        "state": "OPEN", "isDraft": False, "baseRefName": "main", "changedFiles": 3,
        "mergeable": "MERGEABLE", "mergeStateStatus": "CLEAN", "reviewDecision": None,
        "reviewRequests": {"totalCount": 0},
        "commits": {"nodes": [{"commit": {"oid": "head", "statusCheckRollup": {"state": "SUCCESS", "contexts": {"totalCount": 2}}}}]},
    } | changes


class PullRequestLabels(unittest.TestCase):
    triaged = {"type: fix", "area: platform", "priority: P2"}

    def test_readiness_requires_positive_evidence(self):
        self.assertEqual(derived(example(), "main", self.triaged), {"ready to merge", "ci: passing", "size: S"})
        cases = [
            ({"mergeable": "UNKNOWN"}, "merge: waiting"),
            ({"mergeStateStatus": "BLOCKED"}, "merge: blocked"),
            ({"mergeStateStatus": "BEHIND"}, "merge: update branch"),
            ({"mergeStateStatus": "UNSTABLE"}, "merge: checks failing"),
            ({"reviewDecision": "CHANGES_REQUESTED"}, "merge: needs review"),
            ({"reviewRequests": {"totalCount": 1}}, "merge: needs review"),
            ({"commits": {"nodes": []}}, "ci: no result"),
            ({"commits": {"nodes": [{"commit": {"statusCheckRollup": None}}]}}, "ci: no result"),
        ]
        for change, expected in cases:
            with self.subTest(change=change):
                labels = derived(example(**change), "main", self.triaged)
                self.assertIn(expected, labels)
                self.assertNotIn("ready to merge", labels)

    def test_independent_flags_and_manual_hold(self):
        pr = example(isDraft=True, baseRefName="parent", mergeable="CONFLICTING")
        self.assertEqual(derived(pr, "main", self.triaged),
                         {"merge: conflicts", "ci: passing", "size: S", "flow: draft", "flow: stacked"})
        for hold in ["hold: owner decision", "hold: closure review"]:
            self.assertIn("merge: on hold", derived(example(), "main", self.triaged | {hold}))

    def test_ci_changes_and_lifecycle(self):
        pr = example()
        for state, expected in [("FAILURE", "ci: failing"), ("ERROR", "ci: failing"), ("PENDING", "ci: pending")]:
            pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["state"] = state
            labels = derived(pr, "main", self.triaged)
            self.assertIn(expected, labels)
            self.assertNotIn("ready to merge", labels)
        self.assertEqual(derived(example(state="MERGED"), "main", self.triaged), {"merge: merged"})
        self.assertEqual(derived(example(state="CLOSED"), "main", self.triaged), {"merge: closed"})

    def test_unknown_list_state_uses_individual_pr(self):
        pr = example(number=175, mergeable="UNKNOWN", mergeStateStatus="UNKNOWN")
        detail = {"state": "open", "head": {"sha": "head"}, "base": {"ref": "main"},
                  "mergeable": False, "mergeable_state": "dirty"}
        with patch("pr_labels.api", return_value=detail):
            self.assertIn("merge: conflicts", derived(resolve_unknown("org/site", pr), "main", self.triaged))
        with patch("pr_labels.api", return_value=detail | {"head": {"sha": "new"}}), \
             patch("pr_labels.pull_requests", return_value=iter([("main", example(state="MERGED"))])):
            self.assertEqual(resolve_unknown("org/site", pr)["state"], "MERGED")

    def test_triage_and_size_boundaries(self):
        self.assertIn("triage: needed", derived(example(), "main", set()))
        self.assertIn("triage: needed", derived(example(), "main", self.triaged | {"priority: P1"}))
        for count, size in [(5, "S"), (6, "M"), (25, "M"), (26, "L"), (99, "L"), (100, "XL")]:
            self.assertIn("size: " + size, derived(example(changedFiles=count), "main", self.triaged))
