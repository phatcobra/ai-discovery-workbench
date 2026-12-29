"""Retrospective shortlist audit of the nine individual runs, entirely offline."""
import json
import sys
import unittest
from collections import Counter
from fractions import Fraction
from functools import lru_cache
from itertools import combinations, combinations_with_replacement
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import node_output, run_node

if __package__:
    from .verify_feedback import CONTROL, _score, submissions
else:
    from verify_feedback import CONTROL, _score, submissions


ROOT = Path(__file__).resolve().parents[1]
REPORT = json.loads((ROOT / "family-corrected.json").read_bytes())
MODELS = tuple(REPORT["plan"]["models"])
METHODS = ("popular", "rare", "blind", "verified")


@lru_cache(None)
def overlap(left, right):
    """Exact set similarity, discarding delivery endpoints and repeated parts."""
    a, b = set(left) - set("ST"), set(right) - set("ST")
    return Fraction(len(a & b), len(a | b))


def pick(task, candidates, slots, behavior=None):
    available = set(candidates)
    if behavior is not None:
        available.intersection_update(behavior)
    history = [CONTROL[task]]
    while available and len(history) <= slots:
        def priority(k):
            return max(overlap(k, h) for h in history), len(k), k
        code = min(available, key=priority)
        history.append(code)
        available.remove(code)
        if behavior is not None:
            available = {k for k in available if behavior[k] != behavior[code]}
    return history[1:]


def reference(raw, team, task, slots):
    # One vote per submitting model, including distinct sizes of one family.
    votes = Counter(k for model in team for k in raw[task, model])
    passed = {}
    for code in votes:
        score = _score(task, code)
        if score["ok"]:
            passed[code] = frozenset(score["passes"])

    def grade(codes):
        good = [passed[c] for c in codes if c in passed]
        return [codes, len(good), len(set(good))]

    popular = sorted(votes, key=lambda k: (-votes[k], k))
    rare = sorted(votes, key=lambda k: (votes[k], k))
    return [grade(popular[:slots]), grade(rare[:slots]),
            grade(pick(task, votes, slots)), grade(pick(task, votes, slots, passed))]


class BlindRank(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Restore directly from normalized model replies. Ignore the software's
        # edits, exploration attempts, relay entries and final shortlisted rows.
        cls.raw = {}
        for task in CONTROL:
            for model in MODELS:
                cls.raw[task, model] = {
                    _score(task, code)["canonical"]
                    for turn in REPORT["runs"][model][task]
                    for code in submissions(task, turn["reply"])
                    if "A" not in _score(task, code)["canonical"]
                }

    def test_source_and_physical_checks(self):
        self.assertEqual(len(MODELS), 9)
        self.assertEqual(set(CONTROL), {"routes", "stock", "news"})
        for task in CONTROL:
            working = set()
            for model in MODELS:
                turns = REPORT["runs"][model][task]
                self.assertEqual(len(turns), 3)
                for turn in turns:
                    rows = [r for r in turn["rows"] if r["via"] == "model"]
                    self.assertEqual(len(rows), 4)
                    self.assertEqual([r["code"] for r in rows], submissions(task, turn["reply"]))
                    for r in rows:
                        score = _score(task, r["code"])
                        key = score["canonical"]
                        self.assertEqual(key, r["key"])
                        self.assertEqual(score["passes"], r["passes"])
                        valid = score["ok"] and "A" not in key
                        self.assertEqual(valid, r["status"] in ("valid", "duplicate"))
                        if valid:
                            working.add(key)
            self.assertEqual(len(working), {"routes": 7, "stock": 3, "news": 6}[task])

    def compare(self, jobs):
        expected = [reference(self.raw, *job) for job in jobs]
        script = """
            const data = require("./family-corrected.json");
            const {study} = require("./blind-rank.js");
            const [methods, jobs] = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
            process.stdout.write(JSON.stringify(jobs.map(([team, task, slots]) => {
                const result = study(data, team, task, slots);
                return methods.map(method => {
                    const x = result[method];
                    return [x.codes, x.working, x.behaviors];
                });
            })));
        """
        run = run_node(["-e", script], cwd=ROOT,
                             stdin_data=json.dumps([METHODS, jobs]), capture_output=True,
                             text=True, check=False, timeout=60)
        self.assertEqual(run.returncode, 0, run.stderr)
        actual = json.loads(run.stdout)
        self.assertEqual(len(actual), len(jobs))
        for job, found, want in zip(jobs, actual, expected):
            with self.subTest(job=job):
                self.assertEqual(found, want)

    def test_all_nonempty_teams(self):
        jobs = [(group, task, 4) for size in range(1, len(MODELS) + 1)
                for group in combinations(MODELS, size) for task in CONTROL]
        self.assertEqual(len(jobs), 1533)
        self.compare(jobs)

    def test_smaller_budgets_and_team_order(self):
        self.compare([(group, task, size) for group in (MODELS, MODELS[::-1])
                      for task in CONTROL for size in range(1, 4)])

    def test_recheck_single_model_and_unsolved_lunch_changes(self):
        script = """
            const d=require('./family-corrected.json'), b=require('./blind-rank');
            const s=b.study(d,Object.keys(d.plan.models),'stock');
            console.log(JSON.stringify(b.challenge(d,'stock',s)));
        """
        result = json.loads(node_output(["-e", script], cwd=ROOT))
        all_codes = ["".join(c) for size in range(1, 7)
                     for c in combinations_with_replacement("BCDEFG", size)]
        valid = {code: _score("stock", code)["passes"] for code in all_codes
                 if _score("stock", code)["ok"]}
        self.assertEqual((result["checked"], result["valid"]), (len(all_codes), len(valid)))
        self.assertEqual(len(result["answers"]), 3)
        seen = {codigo for m in MODELS for codigo in self.raw["stock", m]}
        for answer in result["answers"]:
            passing = {code for code in valid if answer["change"] in valid[code]}
            self.assertEqual(set(answer["removed"]), passing & seen)
            self.assertEqual({x["code"] for x in answer["others"]}, passing - seen)


if __name__ == "__main__":
    unittest.main()
