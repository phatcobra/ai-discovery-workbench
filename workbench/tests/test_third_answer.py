"""Independent enumeration for the third-answer search. No inference or archive."""
import itertools
import json
import operator
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]


def divide(a, b):
    if b:
        q, r = divmod(a, b)
        if r == 0:
            return q
    return None


OPS = (operator.add, operator.sub, operator.mul, min, max, divide)


def expressions(width):
    # Parenthesize each input permutation directly. Include duplicate syntax
    # so that neither symmetry breaking nor deduplication is assumed correct.
    for p in itertools.permutations(range(width)):
        if width == 2:
            for op in OPS:
                yield (op, *p)
        else:
            i, j, k = p
            for f, g in itertools.product(OPS, repeat=2):
                yield (f, (g, i, j), k)
                yield (f, i, (g, j, k))


def evaluate(tree, x):
    if isinstance(tree, int):
        return x[tree]
    op, left, right = tree
    a = evaluate(left, x)
    b = evaluate(right, x)
    if a is None or b is None:
        return None
    value = op(a, b)
    return value if value is not None and abs(value) <= 125000 else None


def fit(case):
    for tree in expressions(len(case["query"])):
        if all(evaluate(tree, r["x"]) == r["y"] for r in case["rows"]):
            prediction = evaluate(tree, case["query"])
            if prediction is not None:
                yield tree, prediction


def case(query, *examples):
    return {"query": query, "rows": [{"x": list(r[:-1]), "y": r[-1]} for r in examples]}


def suite():
    cases = {
        "outside_both": case([6, 9, 5], (3, 4, 5, 7), (5, 2, 3, 7), (4, 6, 1, 23)),
        "ambiguous": case([2, 4], (2, 2, 4), (0, 0, 0)),
        "conflict": case([3, 7], (3, 4, 7), (3, 4, 12)),
        "cannot_fit": case([5, 8], (3, 2, 50)),
        "zero_divisor": case([12, 0], (18, 3, 6), (8, 4, 2)),
        "non_integer": case([7, 2], (18, 3, 6), (8, 4, 2)),
        "negative_division": case([4, 10, 2], (1, 7, 3, -2), (2, 10, 2, -4)),
        "largest_product": case([50, 50, 50], (7, 8, 9, 504)),
        "zero": case([1, 1, 0], (0, 0, 0, 0)),
        "permutation_base": case([6, 3, 2], (2, 3, 4, 10)),
    }
    base = cases["permutation_base"]
    for i, order in enumerate(itertools.permutations(range(3))):
        def permute(values, order=order):
            return [values[j] for j in order]

        cases[f"permuted{i}"] = {
            "query": permute(base["query"]),
            "rows": [{"x": permute(r["x"]), "y": r["y"]} for r in base["rows"]],
        }
    rng = FixtureStream("third_answer")
    for width in (2, 3):
        trees = list(expressions(width))
        for i in range(36):
            tree = rng.choice(trees)
            rows = []
            while len(rows) < 1 + i % 4:
                x = [rng.randint(0, 9) for _ in range(width)]
                y = evaluate(tree, x)
                if y is not None and all(x != r["x"] for r in rows):
                    rows.append({"x": x, "y": y})
            query = [rng.randint(0, 50) for _ in range(width)]
            cases[f"generated_{width}_{i}"] = {"query": query, "rows": rows}
    return cases


class ThirdAnswer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = suite()
        js = """
            const {solve} = require('./third-answer.js');
            const cases = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
            process.stdout.write(JSON.stringify(cases.map(c => {
                const {possible, test} = solve(c);
                return {possible, test};
            })));
        """
        result = run_node(["-e", js], cwd=ROOT, text=True,
                                stdin_data=json.dumps(list(cls.cases.values())), check=True, timeout=60)
        cls.results = dict(zip(cls.cases, json.loads(result.stdout), strict=True))

    def test_third_answer_and_limits(self):
        self.assertEqual(self.results["outside_both"]["possible"], [49])
        self.assertEqual(self.results["ambiguous"]["possible"], [6, 8])
        self.assertEqual(self.results["negative_division"]["possible"], [-3])
        self.assertEqual(self.results["largest_product"]["possible"], [125000])
        for name in ("conflict", "cannot_fit", "zero_divisor", "non_integer"):
            self.assertEqual(self.results[name], {"possible": [], "test": None})

    def test_permuting_columns_does_not_change_possible_values(self):
        self.assertEqual(self.results["permutation_base"]["possible"], [0, 20])
        for i in range(6):
            self.assertEqual(self.results[f"permuted{i}"]["possible"],
                             self.results["permutation_base"]["possible"])

    def test_complete_search_and_separating_examples(self):
        for name, problem in self.cases.items():
            with self.subTest(case=name):
                survivors = list(fit(problem))
                expected = sorted({answer for _, answer in survivors})
                result = self.results[name]
                self.assertEqual(result["possible"], expected)
                self.assertTrue(all(type(y) is int for y in result["possible"]))
                if result["test"] is None:
                    continue
                x = result["test"]["x"]
                self.assertEqual(len(x), len(problem["query"]))
                self.assertTrue(all(type(t) is int and 1 <= t <= 8 for t in x))
                self.assertNotEqual(x, problem["query"])
                self.assertNotIn(x, [r["x"] for r in problem["rows"]])
                pairs = {(a, evaluate(tree, x)) for tree, a in survivors}
                self.assertTrue(all(v is not None for _, v in pairs))
                self.assertTrue(any(a != b and u != v for (a, u), (b, v)
                                    in itertools.combinations(pairs, 2)))


if __name__ == "__main__":
    unittest.main()
