"""Synthetic fixtures plus arithmetic checks on published, non-textual summaries."""
import functools
import json
import operator
import unittest
from itertools import combinations
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import public_qa as qa


class ArchiveTests(unittest.TestCase):
    def test_keys(self):
        refs,count=qa.index_groups([["North","N"],["South"],[" south "]])
        self.assertEqual((refs["north"],refs["n"],refs["south"],count),(0,0,1,2))
        with self.assertRaises(ValueError):qa.index_groups([["a","b"],["c","B"]])
        with self.assertRaises(ValueError):qa.index_groups([[""]])

    def test_short_and_long_batches(self):
        data=[["n","s","north"],["x"],["","n"]]
        labels,counts=qa.score(data,2,{"n":0,"s":1,"north":0})
        self.assertEqual(labels,[0,1,None,None,None,0])
        self.assertEqual(counts,{"distinct": 2,"matched": 3,"missing": 2,"unmatched": 1,"extra": 1,"irregular": 2,"top": 2})

    def test_model_question_and_batch_integrity(self):
        raw=[{"model": "m","prompt": "q","responses": json.dumps([{"text": " North ","probability": 99}])}]*5
        self.assertEqual(qa.split_rows(raw,"Sequence","m",["q"])["q"],[["north"]]*5)
        for invalid in (raw[1:],raw+[raw[0]],[dict(raw[0],model="other")]+raw[1:],
                        [dict(raw[0],prompt="other")]+raw[1:],[dict(raw[0],responses="[1]")]+raw[1:]):
            with self.assertRaises(ValueError):qa.split_rows(invalid,"Sequence","m",["q"])

    def test_filter_uses_only_first_20_and_ties_use_first(self):
        single=[["abcde"[i%5]] for i in range(20)]+[["e"] for _ in range(80)]
        lists=[list("b"*20)]+[list("c"*19+"a") for _ in range(4)]
        vs=[list("b"*20)]+[list("c"*19+"e") for _ in range(4)]
        row=qa.compare([single,lists,vs],{a:i for i,a in enumerate("abcde")},5)
        self.assertEqual([x["outside"] for x in row["arms"]],[1,0,1])
        self.assertEqual([x["filtered"] for x in row["arms"]],[0,80,76])
        self.assertEqual((row["gained"],row["lost"]),(1,0))

    def test_mixture_is_uniform_over_whole_lists(self):
        a=[[i]*19+[None] for i in range(5)]
        b=[[i+3]*17+[1,1,1] for i in range(5)]
        brute=[]
        for k in (2,3):
            for c in combinations(a,k):
                for d in combinations(b,5-k):
                    brute.append(len({v for row in c+d for v in row if v is not None}))
        self.assertEqual(len(brute),200)
        self.assertEqual(qa.mixed_total(functools.reduce(operator.iadd, a, []),functools.reduce(operator.iadd, b, [])),sum(brute))

    def test_manifest_and_denominators(self):
        data=json.loads(qa.OUT.read_bytes())
        self.assertEqual(qa.digest(json.dumps(data["files"],sort_keys=True).encode()),qa.MANIFEST_HASH)
        self.assertEqual(data["revision"],qa.REV)
        self.assertEqual((data["models"],data["methods"]),(list(qa.MODELS),list(qa.METHODS)))
        self.assertEqual((data["keyHash"],data["keyRevision"]),(qa.KEY_HASH,qa.KEY_REV))
        allrows=data["pairs"]
        self.assertEqual(len(allrows),320)
        self.assertEqual({(x["model"],x["topic"]) for x in allrows},{(m,t) for m in qa.MODELS for t in range(40)})
        self.assertEqual(sum(x["complete"] for x in allrows),294)
        for x in allrows:
            self.assertEqual(len(x["arms"]),3)
            for arm in x["arms"]:
                self.assertEqual(arm["matched"]+arm["unmatched"]+arm["missing"],100)
                self.assertLessEqual(arm["distinct"],min(x["groups"],arm["matched"]))
                self.assertLessEqual(arm["outside"],arm["distinct"])
                self.assertLessEqual(arm["retained"]+arm["filtered"],80)
            self.assertEqual(x["gained"]-x["lost"],x["arms"][2]["outside"]-x["arms"][1]["outside"])
            self.assertTrue(0<=x["mix200"]<=200*x["groups"])
        for i,expected in enumerate([31856,30573,30620]):
            self.assertEqual(sum(x["arms"][i]["matched"] for x in allrows),expected)

    def test_downloads_are_opt_in(self):
        with TemporaryDirectory() as tmp, patch.object(qa,"CACHE",Path(tmp)), patch.object(qa,"urlopen",side_effect=AssertionError("Unexpected network activity")):
            with self.assertRaises(FileNotFoundError):qa.analyze()
            (Path(tmp)/"manifest.json").write_bytes(b"{}")
            with self.assertRaisesRegex(ValueError,"manifest"):qa.analyze()
            (Path(tmp)/qa.KEY_HASH).write_bytes(b"modified")
            with self.assertRaisesRegex(ValueError,"cached"):qa.cached(qa.KEY_HASH)
            with self.assertRaises(ValueError):qa.cached("../bad-path")

if __name__=="__main__":unittest.main()
