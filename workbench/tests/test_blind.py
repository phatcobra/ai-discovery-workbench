"""Check the critique study and the minimal pair using independent table enumeration."""
from collections import defaultdict
from itertools import combinations
import json
import sys
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import blind_replay as study


class Blind(unittest.TestCase):
    def test_reconstruct_totals(self):
        d=json.loads((ROOT/"blind-data.json").read_bytes())
        self.assertEqual((len(d["missing"]),len(d["unmatched"])),(2,0))
        for s,expect in [("G",(219,109,94,199,204)),("K",(218,39,3,209,214))]:
            g=d["groups"][s]
            total=g["total"]
            self.assertEqual(len(g["byModel"]),36)
            self.assertEqual((total["n"],total["opening"]["social"],total["opening"]["control"],
                              total["objection"]["social"],total["objection"]["control"]),expect)
            for label in ["opening","mixed","objection","simpson"]:
                x=total[label]
                self.assertEqual(x["controlOnly"]+x["both"],x["control"])
                self.assertEqual(x["socialOnly"]+x["both"],x["social"])
                for name in x:
                    self.assertEqual(x[name],sum(o[label][name] for o in g["byModel"].values()))
            self.assertEqual(total["simpson"]["control"]+total["simpson"]["social"],0)

    def test_scope_and_negation(self):
        self.assertEqual(study.markers("This is not a strong claim. Consider reverse causality.","G"),
                         [True,True,True,False])
        self.assertEqual(study.markers("Maybe "*25+"good, but survival is unclear.","K"),[False]*4)
        self.assertEqual(study.markers("Selection bias and Simpson’s paradox","K"),[False,False,True,True])
        self.assertEqual(study.markers("The confounding is real","K"),[False]*4)

    @unittest.skipUnless((study.CACHE/"results-2026-12-16.json.gz").exists(),"External archive absent")
    def test_full_archive(self):
        self.assertEqual(study.build(),(ROOT/"blind-data.json").read_bytes())

    def test_smallest_pair(self):
        # All positive integer tables, including both group orders. Cut a
        # sequence of N cases in seven places to generate eight positive cells.
        checked=0
        for total in range(8,20):
            possible=defaultdict(set)
            for cuts in combinations(range(1,total),7):
                checked+=1
                a,b,c,d,e,f,g,h=(v-u for u,v in zip((0,*cuts),(*cuts,total)))
                if (a+e)*(d+h)==(b+f)*(c+g):
                    continue
                left,right=a*d-b*c,e*h-f*g
                if left*right>0:
                    key=(a+e,a+b+e+f,c+g,c+d+g+h,a+b,c+d)
                    possible[key].add(left>0)
            both={key for key,signs in possible.items() if len(signs)>1}
            if total<19:
                self.assertFalse(both)
            else:
                self.assertIn((4,8,5,11,3,8),both)
        self.assertEqual(checked,75582)
