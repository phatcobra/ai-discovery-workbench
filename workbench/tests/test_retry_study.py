"""Offline reconstruction of the WONI comparison, including order sensitivity."""
import json
import sys
import unittest
from collections import Counter
from fractions import Fraction
from itertools import permutations, product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import functools
import operator

import retry_study as study


class RetryStudy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / "retry-study.json").read_bytes())
        cls.rows = cls.data["rows"]

    def test_all_rows_and_totals(self):
        self.assertEqual([r["id"] for r in self.rows], [f"HumanEval/{n}" for n in range(32,164)])
        expected = study.build(json.loads(json.dumps(self.rows)))
        self.assertEqual(json.loads(study.encode(expected)), self.data)
        summary = self.data["summary"]
        t = summary["all"]
        self.assertEqual((t["n"],t["noFirst"],t["failed"],t["kept"]), (264,92,22,150))
        self.assertEqual([t[k]["total"] for k in ("same","other","hybrid")], [155,163,164])
        self.assertEqual(t["shared"], {"n": 11,"onlySame": 0,"onlyOther": 5,"both": 4,"neither": 2})
        self.assertEqual([x["solved"] for x in summary["pools"]], [105,54,107])
        self.assertEqual([x["sole"] for x in summary["pools"]], [9,21,10])
        self.assertEqual([x["distinct"] for x in summary["pools"]], [533,144,677])
        for r in [summary, self.data["sensitivity"]]:
            for u in [r["all"], *r["byModel"]]:
                self.assertAlmostEqual(u["n"],u["noFirst"]+u["kept"]+u["failed"],places=5)
                for m in ("same","other","hybrid"):
                    self.assertAlmostEqual(u[m]["missing"]+u[m]["attempts"],u["failed"],places=5)
                    self.assertAlmostEqual(u["kept"]+u[m]["rescued"],u[m]["total"],places=5)

    def test_reference_selection(self):
        # Independently scan in archive order and mask extra labels when choosing.
        both_available, only_second = set(), set()
        labels = Counter()
        for r in self.rows:
            flat = functools.reduce(operator.iadd, r["samples"], [])
            self.assertEqual(len(flat), 16)
            labels.update((b,e) for i,b,e in flat)
            solved = {i//8 for i,(_,b,e) in enumerate(flat) if b == e == "pass"}
            if solved == {1}:
                only_second.add(r["id"])
            for m,a in enumerate(r["starts"]):
                options = {0:[],1:[]}
                for j,(_,b,e) in enumerate(flat):
                    if b=="pass":
                        options[j//8].append(j)
                first = options[m][0] if options[m] else None
                self.assertEqual(a["first"],first)
                s = o = None
                if first is not None and flat[first][2]=="fail":
                    s = next((k for k in options[m] if flat[k][0]!=flat[first][0]),None)
                    o = next((k for k in options[1-m] if flat[k][0]!=flat[first][0]),None)
                    if s is not None and o is not None:
                        both_available.add(r["id"])
                self.assertEqual((a["same"],a["other"],a["hybrid"]),(s,o,s if o is None else o))
        self.assertEqual(labels, {("pass","pass"):783, ("pass","fail"):90,
                                  ("fail","pass"):3, ("fail","fail"):1236})
        self.assertEqual(len(both_available),10)
        self.assertEqual(only_second, {"HumanEval/49","HumanEval/55"})

    def test_duplicates_and_no_lookahead(self):
        f = [1,"pass","fail"]
        g = [2,"pass","fail"]
        u = [3,"fail","pass"]
        v = [4,"pass","pass"]
        w = [5,"pass","pass"]
        samples = [[f,f,u,g,v,u,u,u],[f,u,w,u,u,u,u,u]]
        expected = {"first": 0,"same": 3,"other": 10,"hybrid": 10}
        self.assertEqual(study.start(samples,0),expected)
        g[2],w[2]="pass","fail"
        self.assertEqual(study.start(samples,0),expected)
        samples[1]=[u]*8
        self.assertEqual(study.start(samples,0),{"first": 0,"same": 3,"other": None,"hybrid": 3})
        self.assertEqual(study.start(samples,1),{"first": None,"same": None,"other": None,"hybrid": None})

    def test_shuffle_expectation_matches_explicit_permutations(self):
        samples = [[[1,"pass","fail"],[1,"pass","fail"],[2,"pass","pass"],[3,"pass","fail"]],
                   [[1,"pass","fail"],[4,"pass","pass"],[5,"pass","fail"]]]
        def padded(seq):
            return list(seq)+[[6,"fail","fail"]]*(8-len(seq))
        permutations_by_start = []
        for pair in product(*[permutations(x) for x in samples]):
            trial = [padded(seq) for seq in pair]
            permutations_by_start.append({"samples": trial, "starts": [study.start(trial,i) for i in (0,1)]})
        def divide(x):
            if isinstance(x,dict):
                return {k:divide(v) for k,v in x.items()}
            return Fraction(x,len(permutations_by_start))
        for m in (0,1):
            brute = divide(study.summary(permutations_by_start,(m,)))
            actual = study.summary([{"samples": [padded(seq) for seq in samples]}],(m,),True)
            self.assertEqual(brute,actual)

    @unittest.skipUnless((study.CACHE / "MANIFEST.json").is_file(), "External WONI cache absent")
    def test_hash_checked_reconstruction_and_bad_rows(self):
        docs, license_bytes = study.load(False)
        self.assertEqual(license_bytes,(ROOT/"WONI-LICENSE.txt").read_bytes())
        self.assertEqual(study.encode(study.build(study.extract(docs))), (ROOT/"retry-study.json").read_bytes())
        r = docs[0]["eval"]["HumanEval/32"]
        r[1]["sample_index"]=0
        with self.assertRaisesRegex(ValueError,"Unmatched"):
            study.extract(docs)
        r[1]["sample_index"]=1
        r[1]["solution_sha256"]=r[0]["solution_sha256"]
        r[1]["base_status"]="pass" if r[0]["base_status"]=="fail" else "fail"
        with self.assertRaisesRegex(ValueError,"Conflicting"):
            study.extract(docs)


if __name__ == "__main__":
    unittest.main()
