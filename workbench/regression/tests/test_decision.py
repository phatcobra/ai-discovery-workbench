"""Independent in-memory examples for the paired decision and review functions."""

import json
import unittest
from copy import deepcopy
from decimal import Decimal

from decision import blind, decide


BASE, TRIAL = "private_control", "private_trial"
GAIN, TIME = "hidden_yield", "hidden_latency"
START = "2024-02-29T00:00:00Z"
END = "2024-03-01T00:00:00Z"
CUTOFF = "2024-03-02T00:00:00Z"


def scores(gain, fee, elapsed, overhead):
    return {
        GAIN: {"value": gain, "cost": fee},
        TIME: {"value": elapsed, "cost": overhead},
    }


def example():
    policy = {
        "version": 1, "baseline": BASE, "candidates": [TRIAL],
        "minimum_n": 2, "minimum_groups": 2,
        "from": START, "until": END, "as_of": CUTOFF,
        "rules": {
            GAIN: {"unit": "bps", "direction": "higher", "limit": 10, "min_improvement": 2},
            TIME: {"unit": "seconds", "direction": "lower", "limit": 5, "min_improvement": 2},
        },
    }
    records = {
        "units": {GAIN: "bps", TIME: "seconds"},
        "rows": [
            {"event": "Event-A", "group": "Group-A", "known_at": START,
             "decision_at": START, "settled_at": END,
             "results": {BASE: scores(8, 1, 5, 1), TRIAL: scores(11, 2, 3, 1)}},
            {"event": "Event-B", "group": "Group-B", "known_at": START,
             "decision_at": "2024-02-29T23:59:59Z", "settled_at": CUTOFF,
             "results": {TRIAL: scores(12, 1, 4, 2), BASE: scores(11, 2, 6, 2)}},
        ],
    }
    return policy, records


def metrics(policy, records):
    return {(c["candidate"], c["metric"]): c for c in decide(policy, records) if "metric" in c}


class Arithmetic(unittest.TestCase):
    def test_inclusive_limits_and_cost_direction(self):
        p, r = example()
        checks = decide(p, r)
        self.assertEqual(len(checks), 4)
        self.assertTrue(all(c["met"] for c in checks))
        # Gains after fees: control 7, 9 and trial 9, 11.
        # Times with overhead: control 6, 8 and trial 4, 6.
        for key, expected in [(GAIN, ("8", "10", "2")), (TIME, ("7", "5", "2"))]:
            c = metrics(p, r)[TRIAL, key]
            actual = tuple(c[k]["exact"] for k in ("baseline_mean", "mean", "improvement"))
            self.assertEqual(actual, expected)
        r["rows"].reverse()
        self.assertEqual(decide(p, r), checks)

    def test_absolute_and_relative_rules_are_independent(self):
        p, r = example()
        p["rules"][GAIN]["limit"] = 11
        p["rules"][TIME]["min_improvement"] = 3
        m = metrics(p, r)
        for key, absolute, relative in [(GAIN, False, True), (TIME, True, False)]:
            c = m[TRIAL, key]
            self.assertEqual((c["limit_met"], c["improvement_met"], c["met"]),
                             (absolute, relative, False))

    def test_a_worse_second_candidate_cannot_be_hidden_by_a_winner(self):
        p, r = example()
        p["candidates"].append("second")
        for row in r["rows"]:
            row["results"]["second"] = scores(9, 5, 6, 4)
        m = metrics(p, r)
        self.assertEqual(len(m), 4)
        for key, delta in [(GAIN, "-4"), (TIME, "-3")]:
            self.assertTrue(m[TRIAL, key]["met"])
            self.assertFalse(m["second", key]["met"])
            self.assertEqual(m["second", key]["improvement"]["exact"], delta)

    def test_paired_means_use_all_events_even_when_groups_repeat(self):
        p, r = example()
        third = deepcopy(r["rows"][0])
        third["event"] = "Event-C"
        third["results"][TRIAL] = scores(0, 1, 4, 2)
        r["rows"].append(third)
        c = metrics(p, r)[TRIAL, GAIN]
        self.assertEqual(c["mean"]["exact"], "19/3")
        self.assertEqual(c["baseline_mean"]["exact"], "23/3")
        self.assertEqual(c["improvement"]["exact"], "-4/3")

    def test_ten_events_cannot_meet_minimum_one_hundred(self):
        p, r = example()
        p["minimum_n"] = 100
        r["rows"] = [dict(r["rows"][i % 2], event=f"E{i}") for i in range(10)]
        checks = decide(p, r)
        self.assertEqual([c for c in checks if not c["met"]], [
            {"check": "minimum_n", "actual": 10, "required": 100, "met": False},
        ])

    def test_case_variants_do_not_inflate_group_count(self):
        p, r = example()
        r["rows"][1]["group"] = "group-a"
        self.assertEqual([c for c in decide(p, r) if not c["met"]], [
            {"check": "minimum_groups", "actual": 1, "required": 2, "met": False},
        ])

    def test_rounded_display_never_decides_close_calls(self):
        p, r = example()
        ref = 999_999_999_999_999
        target = Decimal("999999999999999.000000000001")
        tick = Decimal("0.000000000001")
        p["rules"][GAIN].update(limit=target, min_improvement=tick)
        for row in r["rows"]:
            row["results"][TRIAL][GAIN].update(value=target, cost=0)
            row["results"][BASE][GAIN].update(value=ref, cost=0)
        at = metrics(p, r)[TRIAL, GAIN]
        r["rows"][1]["results"][TRIAL][GAIN]["cost"] = tick
        below = metrics(p, r)[TRIAL, GAIN]
        self.assertEqual(at["mean"]["display"], below["mean"]["display"])
        self.assertTrue(at["met"])
        self.assertEqual(at["improvement"]["exact"], "1/1000000000000")
        self.assertFalse(below["limit_met"])
        self.assertFalse(below["improvement_met"])
        self.assertEqual(below["improvement"]["exact"], "1/2000000000000")


class Validation(unittest.TestCase):
    def rejected(self, p, r):
        for operation in (decide, blind):
            with self.subTest(operation=operation.__name__), self.assertRaises(ValueError):
                operation(p, r)

    def test_invalid_timing(self):
        for key, bad in [
            ("known_at", "2024-02-29T00:00:01Z"), ("settled_at", START),
            ("settled_at", "2024-03-02T00:00:01Z"), ("decision_at", END),
            ("decision_at", "2024-02-28T23:59:59Z"), ("known_at", "2023-02-29T00:00:00Z"),
            ("known_at", "2024-02-29T00:00:00+00:00"), ("known_at", None),
        ]:
            with self.subTest(key=key, bad=bad):
                p, r = example()
                row = r["rows"][0]
                row.update(known_at="2024-02-28T00:00:00Z", settled_at=CUTOFF)
                row[key] = bad
                self.rejected(p, r)

    def test_policy_window_and_calendar(self):
        for key, bad in [("from", END), ("as_of", START), ("until", "2024-02-30T00:00:00Z")]:
            with self.subTest(key=key):
                p, r = example()
                p[key] = bad
                self.rejected(p, r)
        p, r = example()
        p["as_of"] = END
        r["rows"][1]["settled_at"] = END
        self.assertTrue(all(c["met"] for c in decide(p, r)))

    def test_duplicate_events(self):
        for event in ("Event-A", "event-a"):
            p, r = example()
            r["rows"][1]["event"] = event
            self.rejected(p, r)

    def test_no_empty_or_unpaired_results(self):
        p, r = example()
        self.rejected(p, dict(r, rows=[]))
        for system in (BASE, TRIAL):
            for missing in (None, GAIN, TIME):
                with self.subTest(system=system, missing=missing):
                    p, r = example()
                    results = r["rows"][1]["results"]
                    if missing is None:
                        del results[system]
                    else:
                        del results[system][missing]
                    self.rejected(p, r)

    def test_extra_fields_at_every_level(self):
        p, r = example()
        row = r["rows"][0]
        results = row["results"]
        for obj in (p, p["rules"][TIME], r, r["units"], row, results, results[BASE], results[BASE][GAIN]):
            with self.subTest(fields=tuple(obj)):
                obj["extra"] = "owner or unsupported field"
                self.rejected(p, r)
                del obj["extra"]

    def test_invalid_numbers_across_observations_and_rules(self):
        for value in [True, None, "2", [], {}, Decimal("NaN"), Decimal("Infinity"),
                      Decimal("-Infinity"), Decimal("1e-13"), 10**15 + 1, -(10**15 + 1)]:
            for key in ("value", "cost", "limit", "min_improvement"):
                with self.subTest(value=value, key=key):
                    p, r = example()
                    if key in ("value", "cost"):
                        r["rows"][0]["results"][BASE][GAIN][key] = value
                    else:
                        p["rules"][GAIN][key] = value
                    self.rejected(p, r)
        p, r = example()
        r["rows"][1]["results"][TRIAL][TIME]["cost"] = Decimal("-0.01")
        self.rejected(p, r)

    def test_unit_and_direction_validation(self):
        p, r = example()
        for unit in ("percent", "BPS", None):
            r["units"][GAIN] = unit
            self.rejected(p, r)
        p["rules"][GAIN]["unit"] = r["units"][GAIN] = "unknown"
        self.rejected(p, r)
        for direction in ("up", True, []):
            p, r = example()
            p["rules"][GAIN]["direction"] = direction
            self.rejected(p, r)

    def test_policy_shape_counts_and_candidate_validation(self):
        for key, bad in [
            ("version", True), ("version", 2), ("minimum_n", 0), ("minimum_n", True),
            ("minimum_groups", -1), ("minimum_groups", Decimal("2")),
            ("rules", {}), ("candidates", []), ("candidates", TRIAL),
            ("candidates", [TRIAL, TRIAL.upper()]), ("candidates", [BASE.upper()]),
            ("candidates", [None]), ("candidates", [f"model{i}" for i in range(101)]),
        ]:
            with self.subTest(key=key, bad=bad):
                p, r = example()
                p[key] = bad
                self.rejected(p, r)

    def test_invalid_labels_even_if_present_in_every_row(self):
        for name in ("", "contains space", "owner/title", "a" * 65, ".leading-dot"):
            with self.subTest(name=name):
                p, r = example()
                p["candidates"] = [name]
                for row in r["rows"]:
                    row["results"][name] = row["results"].pop(TRIAL)
                self.rejected(p, r)


class BlindReview(unittest.TestCase):
    def test_redaction_and_mapping(self):
        p, r = example()
        public, private = blind(p, r)
        self.assertEqual(set(public), {"status", "n", "groups", "means", "metrics"})
        self.assertEqual((public["status"], public["n"], public["groups"]), ("REVIEW_ONLY", 2, 2))
        wire = json.dumps(public, allow_nan=False)
        for hidden in (TRIAL, BASE, TIME, GAIN, "Group-", "Event-", START, END, CUTOFF,
                       "limit", "min_improvement", "baseline", "minimum_n"):
            self.assertNotIn(hidden, wire)
        self.assertCountEqual(private["systems"].values(), [BASE, TRIAL])
        self.assertCountEqual(private["metrics"].values(), [TIME, GAIN])
        self.assertEqual(set(public["means"]), set(private["systems"]))
        self.assertEqual(set(public["metrics"]), set(private["metrics"]))
        expected = {BASE: {GAIN: "8", TIME: "7"}, TRIAL: {GAIN: "10", TIME: "5"}}
        for metric, key in private["metrics"].items():
            self.assertEqual(public["metrics"][metric], {
                "unit": p["rules"][key]["unit"], "direction": p["rules"][key]["direction"],
            })
        for alias, system in private["systems"].items():
            mapped = {private["metrics"][k]: v["exact"] for k, v in public["means"][alias].items()}
            self.assertEqual(mapped, expected[system])

    def test_alias_uniqueness_at_system_and_metric_limits(self):
        p, r = example()
        p["candidates"] = [f"trial{i}" for i in range(100)]
        p["rules"] = {f"score{i}": p["rules"][GAIN] for i in range(32)}
        r["units"] = dict.fromkeys(p["rules"], "bps")
        systems = [BASE] + p["candidates"]
        for row in r["rows"]:
            row["results"] = {
                name: {key: {"value": i, "cost": 0} for key in p["rules"]}
                for i, name in enumerate(systems)
            }
        packet, mapping = blind(p, r)
        self.assertCountEqual(mapping["systems"].values(), systems)
        self.assertCountEqual(mapping["metrics"].values(), p["rules"].keys())
        self.assertEqual(len(set(mapping["systems"]) | set(mapping["metrics"])), 133)
        self.assertEqual(len(packet["means"]), 101)
        for alias, means in packet["means"].items():
            self.assertEqual(len(means), 32)
            self.assertEqual({q["exact"] for q in means.values()}, {str(systems.index(mapping["systems"][alias]))})
