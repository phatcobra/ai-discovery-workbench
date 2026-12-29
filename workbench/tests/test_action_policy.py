"""Check adaptive and fixed plans by asking a yes/no question at every budget."""
import json
import sys
import unittest
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]


def example(limit, stocks, moves):
    return {
        "goal": "Meet every minimum", "unit": "minutes", "limit": limit,
        "stocks": [{"name": f"Stock {i + 1}", "start": start, "min": need, "cap": cap}
                   for i, (start, need, cap) in enumerate(stocks)],
        "actions": [{"name": f"Move {i + 1}", "cost": cost, "take": take, "give": list(give)}
                    for i, (cost, take, *give) in enumerate(moves)],
    }


def oracle(d):
    """A fixed plan must advance *all* live states using the same move."""
    stocks, moves = d["stocks"], d["actions"]
    initial = tuple(r["start"] for r in stocks)
    full = (1 << len(moves)) - 1

    @lru_cache(None)
    def advance(s, i):
        m = moves[i]
        left = [a - b for a, b in zip(s, m["take"])]
        if min(left) < 0:
            return ()
        out = []
        for add in m["give"]:
            nxt = tuple(a + b for a, b in zip(left, add))
            if any(x > r["cap"] for x, r in zip(nxt, stocks)):
                return ()  # Even a single overflowing outcome forbids the move.
            out.append(nxt)
        return out

    @lru_cache(None)
    def possible(states, minutes, mask, adaptive):
        if all(all(x >= r["min"] for x, r in zip(s, stocks)) for s in states):
            return True
        for i, m in enumerate(moves):
            left = minutes - m["cost"]
            if left < 0 or not mask & (1 << i):
                continue
            branches = [advance(s, i) for s in states]
            if not all(branches):
                continue
            reachable = frozenset(x for branch in branches for x in branch)
            if adaptive:
                continuations = (frozenset([s]) for s in reachable)
            else:
                continuations = (reachable,)
            if all(possible(group, left, mask, adaptive) for group in continuations):
                return True
        return False

    def least(mask, adaptive):
        for t in range(d["limit"] + 1):
            if possible(frozenset([initial]), t, mask, adaptive):
                return t
        return None

    costs = {mask: least(mask, True) for mask in range(full + 1)}
    feasible = [m for m in costs if costs[m] is not None]
    minimal = [[m, costs[m]] for m in feasible
               if not any(k != m and (m & k) == k for k in feasible)]
    return [costs[full], least(full, False), minimal]


def randomized():
    rng = FixtureStream("policy")
    for _ in range(240):
        caps = [rng.randint(1, 3) for _ in range(rng.randint(1, 3))]

        def draw(limits=caps):
            return [rng.randint(0, n) for n in limits]
        start, target = draw(), draw()
        target[rng.randrange(len(caps))] = 1
        moves = []
        # Ensure enough distinct legal descriptions even for one binary stock.
        count = rng.randint(2, 5)
        while len(moves) < count:
            take = [rng.randint(0, n) for n in start] if not moves else draw()
            out = [draw()]
            if rng.random() < .6:
                other = draw()
                if other != out[0]:
                    out.append(other)
            if out == [take]:
                continue
            move = (rng.randint(1, 4), take, *sorted(out))
            if move not in moves:
                moves.append(move)
        yield example(rng.randint(1, 7), zip(start, target, caps), moves)


def paid_oracle(d):
    """Exhaust the blind sequences between consecutive observations."""
    actions, stocks, limit = d["actions"], d["stocks"], d["limit"]
    cost = d.get("readCost", 0)
    start = tuple(s["start"] for s in stocks)
    allowed = sum(1 << i for i, a in enumerate(actions) if not a.get("off", False))

    # Independent of both the JS graph and the free-observation oracle above.
    # Only calls beginning with a known inventory are memoized. A call tries
    # every affordable *fixed sequence* to the first inspection or finish.
    # Histories reaching identical stocks are retained as distinct branches.
    # The inspection budget is a per-path cap, not a sum over branches.
    @lru_cache(None)
    def can(s, time, reads, mask, immediate):
        stack = [([s], time)]
        while stack:
            histories, left = stack.pop()
            if all(all(n >= r["min"] for n, r in zip(h, stocks)) for h in histories):
                return True
            if len(set(histories)) > 1:
                if (reads and left >= cost and
                        all(can(h, left - cost, reads - 1, mask, immediate) for h in histories)):
                    return True
                if immediate:
                    continue
            for i, a in enumerate(actions):
                if left < a["cost"] or not mask & (1 << i):
                    continue
                if any(n < v for h in histories for n, v in zip(h, a["take"])):
                    continue
                advanced = [tuple(n + new - v for n, new, v in zip(h, output, a["take"]))
                            for h in histories for output in a["give"]]
                if all(all(n <= r["cap"] for n, r in zip(h, stocks)) for h in advanced):
                    stack.append((advanced, left - a["cost"]))
        return False

    # Every useful read needs at least one intervening positive-cost step.
    max_reads = limit // (1 + cost)

    def least(mask, reads=max_reads, immediate=False):
        return next((t for t in range(limit + 1) if can(start, t, reads, mask, immediate)), None)

    minimum = {m: least(m) for m in range(allowed + 1) if m & allowed == m}
    ok = [m for m in minimum if minimum[m] is not None]
    minimal = [[m, minimum[m]] for m in ok if not any(k != m and k & m == k for k in ok)]
    few = next((k for k in range(max_reads + 1) if can(start, limit, k, allowed, False)), None)
    return [minimum[allowed], least(allowed, 0), minimal, few, least(allowed, immediate=True)]


def sorting(n, capacity, price, limit, ordinary=False):
    """Each package reveals one of two colors. Process the colors separately."""
    stocks = [(n, 0, n), (0, 0, capacity), (0, 0, capacity), (0, n, n)]
    moves = [(1, [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]),
             (1, [0, 1, 0, 0], [0, 0, 0, 1]),
             (1, [0, 0, 1, 0], [0, 0, 0, 1])]
    if ordinary:
        moves.append((3, [1, 0, 0, 0], [0, 0, 0, 1]))
    return dict(example(limit, stocks, moves), readCost=price)


class PolicyOracle(unittest.TestCase):
    def compare(self, jobs, expected=None, paid=False):
        answers = list(map(paid_oracle if paid else oracle, jobs))
        if expected is not None:
            self.assertEqual(answers, expected)
        program = """
          const {solve} = require('./action-policy.js');
          const [jobs, paid] = JSON.parse(require('fs').readFileSync(0, 'utf8'));
          process.stdout.write(JSON.stringify(jobs.map(d => {
            const {best,fixed,minimal,few,immediate} = solve(d);
            if (best === undefined || fixed === undefined) throw Error("Missing costs");
            const row = [best, fixed, minimal.map(r=>[r.mask,r.cost]).sort((a,b)=>a[0]-b[0])];
            if (paid) row.push(few?.checks??null, immediate?.cost??null);
            return row;
          })));
        """
        result = run_node(["-e", program], stdin_data=json.dumps([jobs, paid]),
                                capture_output=True, text=True, cwd=ROOT, timeout=40, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        actual = json.loads(result.stdout)
        self.assertEqual(len(actual), len(jobs))
        for i, (a, b) in enumerate(zip(answers, actual)):
            with self.subTest(caseno=i):
                self.assertEqual(a, b, jobs[i])

    def test_adaptive_and_fixed_have_different_guarantees(self):
        stocks = [(1, 0, 1), (0, 0, 1), (0, 0, 1), (0, 1, 1)]
        moves = [(1, [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]),
                 (2, [0, 1, 0, 0], [0, 0, 0, 1]),
                 (3, [0, 0, 1, 0], [0, 0, 0, 1]),
                 (6, [1, 0, 0, 0], [0, 0, 0, 1])]
        self.compare([example(t, stocks, moves) for t in (3, 4, 6)] +
                     [example(6, stocks, moves[::-1])],
                     [[None, None, []], [4, None, [[7, 4]]],
                      [4, 6, [[7, 4], [8, 6]]], [4, 6, [[1, 6], [14, 4]]]])

    def test_stopping_capacity_and_repeated_outcomes(self):
        self.compare([
            example(2, [(1, 1, 2)], [(1, [0], [1])]),
            # Reaching the target in one possible world does not exempt that
            # world from further actions in a fixed plan. Cap 2 permits both.
            example(2, [(1, 0, 1), (0, 1, 2), (0, 0, 1)],
                    [(1, [1, 0, 0], [0, 1, 1], [0, 0, 1]),
                     (1, [0, 0, 1], [0, 1, 0])]),
            # The exact same moves with cap 1 need an adaptive stop.
            example(2, [(1, 0, 1), (0, 1, 1), (0, 0, 1)],
                    [(1, [1, 0, 0], [0, 1, 1], [0, 0, 1]),
                     (1, [0, 0, 1], [0, 1, 0])]),
            example(4, [(1, 2, 2)], [(1, [0], [1], [2])]),
            example(6, [(0, 1, 1)], [(1, [0], [0], [1])]),
            example(60, [(39, 99, 99)], [(1, [0], [1])]),
            example(3, [(0, 3, 3)], [(1, [1], [2])]),
        ], [[0, 0, [[0, 0]]], [2, 2, [[3, 2]]], [2, None, [[3, 2]]],
            [None, None, []], [None, None, []], [60, 60, [[1, 60]]], [None, None, []]])

    def test_small_mixed_problems(self):
        self.compare(list(randomized()))

    def test_delay_changes_the_guarantee(self):
        self.compare([
            sorting(3, 3, 1, 9, ordinary=True),
            sorting(3, 3, 2, 8),
            sorting(3, 2, 2, 12),
            sorting(3, 3, 0, 6),
            sorting(4, 1, 2, 15),
            # Every outcome reaches the target, so immediate checks can stop.
            dict(example(1, [(0, 1, 2)], [(1, [0], [1], [2])]), readCost=60),
            # One blind continuation works, but immediate inspection is too costly.
            dict(example(2, [(1, 0, 1), (0, 0, 1), (0, 1, 2)],
                         [(1, [1, 0, 0], [0, 1, 0], [0, 1, 1]),
                          (1, [0, 1, 0], [0, 0, 1])]), readCost=3),
        ], [
            [7, 9, [[7, 7], [8, 9]], 0, 9],
            [8, None, [[7, 8]], 1, None],
            [10, None, [[7, 10]], 2, 12],
            [6, None, [[7, 6]], 1, 6],
            [None, None, [], None, None],
            [1, 1, [[1, 1]], 0, 1],
            [2, 2, [[3, 2]], 0, None],
        ], paid=True)

    def test_paid_random_and_capacity_sweep(self):
        jobs = list(randomized())
        for i, d in enumerate(jobs):
            d["readCost"] = 1 + i % 3
            if i % 7 == 0:
                d["actions"][0]["off"] = True
        for n in (2, 3, 4):
            for cap in range(1, n + 1):
                for price in (1, 2):
                    for limit in (2*n+price-1, 2*n+price, 3*n):
                        jobs.append(sorting(n, cap, price, limit, ordinary=True))
        self.compare(jobs, paid=True)


if __name__ == "__main__":
    unittest.main()
