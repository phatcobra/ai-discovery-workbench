"""DEV-only checks for world generation, sampling and physical constraints."""

import json
import sys
import unittest
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from transfer_worlds import FAMILY, draw, evaluate, make_task, workshop


def dev_task(name):
    return make_task(name, "DEV-world")


class WorldTests(unittest.TestCase):
    def test_disjoint_reproducible_draws(self):
        for family in FAMILY:
            with self.subTest(family=family):
                task = dev_task(family)
                saved = json.dumps(task, sort_keys=True)
                self.assertEqual(dev_task(family), json.loads(saved))
                self.assertEqual(len(set(task["actions"])), 3)
                self.assertIn(len(task["signals"]), [2, 3])
                self.assertEqual(len(task["signals"]), len(task["ranges"]))
                train = draw(task, "DEV-train", 24, [])
                test = draw(task, "DEV-test", 96, train)
                self.assertEqual(len(train), 24)
                self.assertEqual(len(test), 96)
                self.assertEqual(len(set(map(tuple, train + test))), 120)
                self.assertEqual(draw(task, "DEV-test", 96, train[::-1] + train), test)
                for row in train + test:
                    result = evaluate(task, row)
                    self.assertEqual(len(result), 3)
                    self.assertTrue(all(type(x) is bool for x in result))
                    self.assertEqual(evaluate(json.loads(saved), row), result)
                self.assertEqual(json.dumps(task, sort_keys=True), saved)

    def test_parameters_vary(self):
        for family in FAMILY:
            params = {
                json.dumps(make_task(family, f"DEV-variation-{i}")["parameters"],
                           sort_keys=True)
                for i in range(32)
            }
            self.assertGreaterEqual(len(params), 20, family)

    def test_no_success_and_multiple_success_are_possible(self):
        cases = {
            "Relief logistics": ([32, 75, 60], [1, 5, 420]),
            "Meal production": ([0, 0, 0], [60, 60, 60]),
            "Ferry timetables": ([0, 5], [0, 65]),
            "Wetland care": ([50, 32, 2], [25, 0, 2]),
            "Vessel trim": ([39, 39, 15], [3, 3, 3]),
            "Search flights": ([30, 30, 4], [30, 12, 18]),
        }
        self.assertEqual(set(cases), set(FAMILY))
        for name, (none, several) in cases.items():
            task = dev_task(name)
            self.assertFalse(any(evaluate(task, none)), name)
            self.assertGreaterEqual(sum(evaluate(task, several)), 2, name)

    def test_two_loads_need_three_drives(self):
        task = dev_task("Relief logistics")
        for i, name in enumerate(task["actions"]):
            v = task["parameters"][name]
            pallets = v["capacity"] + 1
            minutes = 2 * v["loading_minutes"] + (3 * 50 * 60 + v["kph"] - 1) // v["kph"]
            self.assertTrue(evaluate(task, [pallets, 50, minutes])[i])
            self.assertFalse(evaluate(task, [pallets, 50, minutes - 1])[i])

    def test_every_ingredient_is_required(self):
        task = dev_task("Meal production")
        p = task["parameters"]
        for i, name in enumerate(task["actions"]):
            stock = [n * p["trays"] for n in p["per_tray"][name]]
            self.assertTrue(evaluate(task, stock)[i])
            for j in range(3):
                short = stock.copy()
                short[j] -= 1
                self.assertFalse(evaluate(task, short)[i])

    def test_boarding_at_departure_and_missing_it(self):
        task = dev_task("Ferry timetables")
        for i, name in enumerate(task["actions"]):
            route = task["parameters"][name]
            departure = route["first"] + route["period"]
            self.assertTrue(evaluate(task, [departure, route["ride"]])[i])
            self.assertFalse(evaluate(task, [departure + 1, route["ride"]])[i])

    def test_rain_cannot_undo_previous_drought(self):
        task = dev_task("Wetland care")
        task["parameters"].update(minimum=10, maximum=50, rain_day=2, days=4)
        # No irrigation gives evening depths 9, 24, 19, 14.
        self.assertFalse(evaluate(task, [14, 20, 5])[0])
        self.assertTrue(evaluate(task, [15, 20, 5])[0])

    def test_balance_and_payload_both_matter(self):
        task = dev_task("Vessel trim")
        task["parameters"].update(port_arm=-2, starboard_arm=2, capacity=65, limit=12)
        self.assertTrue(evaluate(task, [33, 27, 5])[1])
        self.assertFalse(evaluate(task, [33, 27, 6])[1])
        self.assertFalse(evaluate(task, [33, 26, 5])[1])

    def test_reachable_triangle_includes_boundary(self):
        task = dev_task("Search flights")
        base = task["parameters"]["West base"]
        x = base["east"] + 3 * base["speed"]
        y = base["north"] + 4 * base["speed"]
        self.assertTrue(evaluate(task, [x, y, base["preparation"] + 5])[0])
        self.assertFalse(evaluate(task, [x, y, base["preparation"] + 4])[0])


class WorkshopTests(unittest.TestCase):
    def test_historical_observations_only(self):
        task = workshop()
        self.assertNotIn(task["family"], FAMILY)
        self.assertEqual(task["actions"], ["One table", "Separate stations", "Two sessions"])
        for row, expected in [
            ([6, 1], [True, False, None]), ([6, 3], [True, None, False]),
            ([18, 1], [False, False, True]), ([18, 3], [False, True, False]),
        ]:
            for outcome, known in zip(evaluate(task, row), expected):
                if known is not None:
                    self.assertIs(outcome, known)

    def test_exhaust_grid_with_adjacent_exclusions(self):
        task = workshop()
        grid = list(product(range(4, 29), range(1, 5)))
        excluded = [list(grid[i]) for i in [0, 1, 4, 55, 56, 57, 99]]
        remaining = set(grid) - set(map(tuple, excluded))
        rows = draw(task, "DEV-grid", len(remaining), excluded)
        self.assertEqual(set(map(tuple, rows)), remaining)
        self.assertEqual(draw(task, "DEV-empty", 0, rows + excluded), [])
        with self.assertRaises(ValueError):
            draw(task, "DEV-overflow", len(remaining) + 1, excluded)
        for row in ([3, 1], [28, 5], [6, True], [7.5, 2], [10], [7, 4, 2]):
            with self.assertRaises(ValueError):
                evaluate(task, row)


if __name__ == "__main__":
    unittest.main()
