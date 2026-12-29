"""Offline regression checks. No official dataset, credentials or service required."""
import hashlib
import itertools
import json
import math
import sys
import unittest
from fractions import Fraction as F
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import archive_task_oracle as ref
import rescue_extended as ext
import rescue_repairs as fix
import rescue_replay as rr


def read(name):
    return json.loads((ROOT/name).read_bytes())

class RescueTests(unittest.TestCase):
    def test_manifest(self):
        data = read("rescue-extra.json")
        self.assertEqual(rr.sha((ROOT/"rescue-extra.json").read_bytes()),"c2bda37db8d2d215c1253d8677bac9592b90d9320416a88119c9d09164e35198")
        self.assertEqual(data["files"]["rescue-lock.json"],rr.LOCK)
        for name,h in {**data["files"],**read("rescue-lock.json")}.items():
            self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),h)

    def test_all_first_scores(self):
        initial = read("rescue-study.json")["tasks"]
        cases = read("retry-study.json")["rows"]
        failed = {r["id"].split("/")[1] for r in cases if not any(a==b=="pass" for bundle in r["samples"] for _,a,b in bundle)}
        self.assertEqual(set(initial),failed)
        self.assertEqual(len(initial),25)
        self.assertEqual([sum(t[k] for t in initial.values()) for k in ["base","plus","unique"]],[301,18269,18528])
        for key,t in initial.items():
            for r in t["methods"].values():
                for k in ["base","plus"]:
                    self.assertEqual(len(r[k]["bits"]),t[k])
                    self.assertEqual(r[k]["bits"].count("1"),r[k]["passed"])
                    self.assertLessEqual(sum(r[k]["exceptions"].values()),t[k]-r[k]["passed"])
                self.assertEqual(r["all"],all(r[k]["passed"]==t[k] for k in ["base","plus"]))
                self.assertEqual(r["all"],int(key) not in [32,91,132,151])

    def test_stream_evidence(self):
        streams=read("rescue-extra.json")["streams"]
        self.assertEqual(sum(r["tested"] for r in streams.values()),3986)
        self.assertEqual(sum(r["outside"] for r in streams.values()),3164)
        for i,r in streams.items():
            for fit in r["fits"]:
                self.assertEqual(len(fit["bits"]),r["tested"])
                self.assertEqual(fit["bits"].count("1"),fit["correct"])
                self.assertEqual(r["tested"]-fit["correct"],30 if i=="132" else 0)
                self.assertEqual(r["outside"]-fit["newCorrect"],27 if i=="132" else 0)

    def test_monotone_domains(self):
        proofs=read("rescue-extra.json")["polynomial"]["proofs"]
        self.assertEqual(len(proofs),4)
        for proof in proofs:
            xs,x=proof["coefficients"],proof["x"]
            self.assertEqual(ref.expected(32,[xs]),x)
            self.assertEqual(ref._poly(xs,x),0)
            self.assertGreater(abs(fix.certificate(xs,x)),ext.LIMIT)
            lo,hi=map(F,proof["interval"])
            left,right=proof["points"]
            self.assertEqual(math.nextafter(left,math.inf),right)
            self.assertTrue(0<lo<left<right<hi)
            self.assertGreater(hi-F(x),F(1,10000)+abs(F(x))/10000000)
            deriv=[[i*c*t**(i-1) for t in (lo,hi)] for i,c in enumerate(xs) if i]
            bounds=[sum(map(fn,deriv)) for fn in (min,max)]
            self.assertEqual(list(map(str,bounds)),proof["bounds"])
            self.assertGreater(bounds[0]*bounds[1],0)
            a,b=[sum(c*F(p)**i for i,c in enumerate(xs)) for p in [left,right]]
            self.assertLess(a*b,0)
            self.assertGreater(min(abs(a),abs(b)),ext.LIMIT)
            self.assertEqual([str(a),str(b)],proof["errors"])
            f=F(proof["fraction"])
            self.assertEqual(f,fix.certified_zero(xs))
            self.assertLessEqual(abs(sum(c*f**i for i,c in enumerate(xs))),F(1,10**8))

    def test_fraction_boundaries(self):
        for xs in [[-2,0,1],[-1,3],[1,3],[0],[0,0],[-1,1,0]]:
            p=fix.certified_zero(xs)
            self.assertLessEqual(abs(fix.certificate(xs,p)),F(1,10**8))
        for xs in [[1],[1,0,1],[9,-6,1]]:
            self.assertIsNone(fix.certified_zero(xs))
        for xs in [[],[True],[1.3],[2**128],[0]*65]:
            with self.assertRaises(ValueError):
                fix.certified_zero(xs)

    def test_contiguous(self):
        for n in range(13):
            for word in itertools.product("[]",repeat=n):
                text="".join(word)
                self.assertEqual(fix.nested_contiguous(text),ref.expected(132,[text]))
        self.assertFalse(fix.nested_contiguous("[][][]"))
        self.assertTrue(fix.nested_contiguous("[[][]]"))
        self.assertEqual(fix.sentence_literal("I. I agree? I "),1)
        self.assertEqual(fix.odd_including_booleans([True,False,3,3.0,-1]),10)


if __name__=="__main__":
    unittest.main()
