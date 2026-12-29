"""Independent whole-list subsets on a small fixture, plus source integrity checks."""
import functools
import json
import operator
import unittest
from fractions import Fraction
from itertools import combinations, product

import budget_replay as m


class TestBudget(unittest.TestCase):
    def test_repeats_empty_lists_and_asymmetric_choices(self):
        a=[[0,0,1],[0],[1,2],[]]
        b=[[],[1,1],[0,1,2],[3,4]]
        rows=m.tally(a,b)
        for n in range(1,5):
            for k in range(n+1):
                draws=[functools.reduce(operator.iadd, x+y, []) for x,y in product(combinations(a,k),combinations(b,n-k))]
                expected=[Fraction(sum(len(set(x)) for x in draws),len(draws)),
                          Fraction(sum(map(len,draws)),len(draws))]
                self.assertEqual(rows[n-1][k],[x*m.DEN for x in expected])
        with self.assertRaises(ValueError):m.tally(a,b[:3])
        with self.assertRaises(ValueError):m.tally(a,[[0]*21]*4)

    def test_aggregate_yields_and_rates(self):
        saved=json.loads(m.OUT.read_bytes())
        self.assertEqual(saved['base'],m.qa.digest(m.qa.OUT.read_bytes()))
        self.assertEqual(len(saved["rows"]),320)
        large=json.loads((m.qa.ROOT/"allocation-results.json").read_bytes())
        for p,x in zip(saved["rows"],large["rows"],strict=True):
            self.assertEqual((p["model"],p["topic"]),(x["model"],x["topic"]))
            self.assertEqual([len(y) for y in p["budgets"]],[2,3,4])
            self.assertEqual(p["budgets"][0][1][1]*4,x["ordinary"][1])
            self.assertEqual(p["budgets"][0][0][1]*4,x["vs"][1])
            for i,items in enumerate(p["budgets"],1):
                for distinct,slots in items:self.assertTrue(0<=distinct<=slots<=20*i*m.DEN)
        for i,totals in enumerate([[5422,5528],[Fraction(12473,2),Fraction(104115,16),6129],
                                  [Fraction(26609,4),Fraction(165773,24),Fraction(40981,6),Fraction(25749,4)]]):
            for j,t in enumerate(totals):
                self.assertEqual(sum(p["budgets"][i][j][0] for p in saved["rows"]),t*m.DEN)

    def test_new_prompt_fits_both_legacy_and_checked_inputs(self):
        import modal_trial
        import probe_run
        text=(m.qa.ROOT/"search-with-checks.md").read_text(encoding="utf8")
        for mode in ("plan","fixedPlan"):
            for task in probe_run.TASKS:
                s=probe_run.bridge(mode,id=task,instructions=text,source=modal_trial.SOURCE)
                self.assertLessEqual(len(s["prompted"].encode()),3750)
                self.assertEqual(s["prompted"],text.strip()+"\n\n"+s["ordinary"])

