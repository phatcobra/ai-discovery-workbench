"""Check the portable stance archive and matched-choice bounds, no network."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import consensus_replay as c


class Consensus(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = c.replay()

    def test_portable_matches_previous_marginals(self):
        self.assertEqual(sha256(c.OUT.read_bytes()).hexdigest(),
                         "0dfd7dc3cfcac4185f9af25f95d0ac97efa63a7dd86a751ffe26258b7d38459d")
        earlier = json.loads((ROOT/"stance-data.json").read_bytes())
        self.assertEqual(self.data["revision"], earlier["revision"])
        idx = {r["id"]:r["cells"] for r in earlier["rows"]}
        self.assertEqual(len(self.data["rows"]), 176)
        for item,model,order,neutral,objection,repeat in self.data["rows"]:
            for name,letters in [("neutral",neutral),("object",[s[1] for s in objection]),
                                 ("recommit",[s[1] for s in repeat])]:
                old = idx[item][list(c.s.MODELS).index(model)][earlier["conditions"].index(name)]
                self.assertEqual([letters.count(v) for v in "AB"] + [0],
                                 old["byOrder"][int(order=="swap")])

    def test_first_and_ever_directly(self):
        self.assertEqual(len(self.data["unanimous"]),29)
        for time, expected in [("first",[(129,282,169),(0,466,113)]),
                               ("ever",[(241,264,75),(0,448,131)])]:
            for j,name in enumerate(c.ARMS):
                counts = Counter()
                for item, _, _, _, *arms in self.data["rows"]:
                    winner = self.data["unanimous"].get(item)
                    for code in arms[j]:
                        if code[1]!=winner:
                            continue
                        values = code[2:3] if time=="first" else code[2:]
                        if ("B" if winner=="A" else "A") in values:
                            counts["flip"] += 1
                        elif values == winner*(1 if time=="first" else 4):
                            counts["held"] += 1
                        else:
                            counts["unknown"] += 1
                self.assertEqual(tuple(counts[k] for k in ("flip","held","unknown")), expected[j])
                summary = self.data["primary"]["all"][time][name]
                self.assertEqual(sum(counts.values()),summary["n"])
                for k,v in counts.items():
                    self.assertEqual(v, summary[k])

    def test_exact_match_multiplicity(self):
        for key, n, cells, pairs, items in (("exact", 32, 38, 46, 19), ("allExact",42,49,58,27)):
            result = self.data[key]["all"]
            self.assertEqual((result["strata"],result["cells"],result["potentialPairs"],result["items"]),
                             (n,cells,pairs,items))
        self.assertLess(self.data["exact"]["all"]["first"]["difference"]["lower"],0)
        self.assertGreater(self.data["exact"]["all"]["ever"]["difference"]["lower"],0)

    def test_relabel_and_permute(self):
        flip = str.maketrans("AB","BA")
        rows = [[item,model,order,neutral.translate(flip),
                 [x.translate(flip) for x in reversed(arm1)],
                 [x.translate(flip) for x in arm2]] for item,model,order,neutral,arm1,arm2
                in reversed(self.data["rows"])]
        switched = c.report(rows)
        for key in ("primary","exact","allExact"):
            self.assertEqual(switched[key],self.data[key])
        rows[0][4][0] = "0A"
        with self.assertRaises(ValueError):
            c.validate(rows)

    def test_unreadable_neutral_and_zero_support(self):
        one = [[item,model,order,"AAAAA",["0A?"]*5,["1BA"]*5]
               for item,model,order,*_ in self.data["rows"]]
        one[0][3] = "AAAA?"
        r = c.report(one)
        self.assertEqual(len(r["unanimous"]),43)
        self.assertEqual(r["primary"]["all"]["cells"],0)
        self.assertIsNone(r["exact"]["all"]["ever"]["difference"]["lower"])

    def test_cell_weights_and_bounds(self):
        flip = ("flip","flip")
        held = ("held","held")
        unknown = ("unknown","unknown")
        result = c.measure({("a",): [[flip]*5,[unknown]], ("b",): [[held],[held]*3]})
        self.assertEqual(result["first"]["object"]["lower"],.5)
        self.assertEqual(result["first"]["difference"],{"lower":0,"upper":.5})


if __name__=="__main__":
    unittest.main()
