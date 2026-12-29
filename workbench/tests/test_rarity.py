"""Offline arithmetic and archive checks, no provider or PyArrow needed."""
import json
import unittest
from collections import Counter
from decimal import Decimal as D
from itertools import combinations

import rarity_replay as rr


class RarityTests(unittest.TestCase):
    def test_integer_denominator_matches_enumerating_every_shortlist(self):
        keys=[None,0,0,1,1,2,2,2,2,3]*2
        r=rr.tally(keys,[D(".05")]*20,{1},[1]*80)
        self.assertEqual(r["scores"]["first"],r["scores"]["low"])
        self.assertEqual(r["scores"]["first"],r["scores"]["high"])
        self.assertEqual(r["scores"]["first"],[rr.DEN,2*rr.DEN])
        self.assertEqual(r["scores"]["verified"],[rr.DEN*3]*2)
        sums=[0,0]
        for slots in combinations(keys,5):
            keep=[k for k in slots if k not in {None,1}]
            sums[0]+=len(set(keep))
            sums[1]+=len(keep)
        self.assertEqual(r["scores"]["uniform"],sums)

    def test_zero_is_neither_positive_nor_high_and_ten_percent_is_excluded(self):
        p=[D(0),D(".10"),D(".09999999999999999999")]+[D(".047")]*17
        direct=[1]*8+[2]*7+[None]*65
        a=rr.tally(list(range(20)),p,{2},direct)
        b=rr.tally(list(range(20)),[x*100 for x in p],{2},direct)
        self.assertEqual((a["unit"],b["unit"]),(1,100))
        self.assertEqual(a["scores"],b["scores"])
        self.assertEqual(a["checks"],{"zero": 1,"highFrequent": 1,"lowInfrequent": 18})
        self.assertEqual(a["scores"]["tail"],[4*rr.DEN]*2)  # no refill after excluding 2
        self.assertEqual(a["below"],18)

    def test_do_not_infer_units_by_renormalizing_or_filling_short_lists(self):
        r=rr.analyze([[D(".05")]*20,[D(1)]*20,[D(".05")]*21,[D(".05")]*19,[None]*20],
                     list(range(100)),[0]*100)
        self.assertEqual((r["rank"]["n"],r["unfiltered"]["n"],r["cutoff"]["n"]),(2,2,1))
        self.assertEqual((r["checks"]["invalid"],r["checks"]["irregular"]),(1,2))
        self.assertIsNone(rr.scale([D(1)]*20))
        self.assertIsNone(rr.scale([D("1.01")]+[D(0)]*19))
        a=rr.tally(list(range(20)),[D(".1")]*10+[D(0)]*10,set(),[1]*80)
        self.assertEqual(a["scores"]["tail"],[0,0])
        self.assertEqual(a["below"],0)

    def test_saved_totals_and_per_list_bounds(self):
        data=json.loads(rr.OUT.read_bytes())
        self.assertEqual(data["denominator"],15504)
        rows=data["rows"]
        self.assertEqual(len({(r["model"],r["topic"]) for r in rows}),320)
        checks=Counter()
        for r in rows:
            checks.update(r["checks"])
            self.assertEqual(r["unfiltered"]["n"],r["rank"]["n"])
            self.assertLessEqual(r["cutoff"]["n"],r["rank"]["n"])
            for k in ("rank","unfiltered","cutoff"):
                g=r[k]
                self.assertLessEqual(g["wins"]+g["losses"],g["n"])
                for unique,hits in g["scores"].values():
                    self.assertTrue(0<=unique<=hits<=5*g["n"]*rr.DEN)
                    self.assertLessEqual(unique,g["scores"]["verified"][0])
        self.assertEqual((checks["irregular"],checks["invalid"],checks["fraction"],checks["percent"]),(23,1,143,258))
        self.assertEqual(sum(checks[x] for x in ("lowFrequent","lowInfrequent","highFrequent","highInfrequent","unmatched","zero")),8020)
        self.assertEqual(checks["below"],7231)

