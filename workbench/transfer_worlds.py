"""Synthetic tasks for testing decisions on previously unseen configurations.

Each family varies physical or operational parameters while keeping its rules
and units fixed. A row is the whole pre-decision state. Actions are alternatives
on that same state, so zero, one, two or three may succeed. These small models
test interpolation and transfer under controlled assumptions, not field outcomes.
There is no measurement error, hidden state, cost ranking or policy feedback.

Task dictionaries survive JSON round trips. The signals and inclusive ranges
are in row order. Evaluation returns booleans in action order. Keep parameters
and descriptions out of any experiment intended to learn solely from examples.
Sampling is uniform over integer rows without replacement, with no filtering
by success. Task and row RNGs are independent of the process-wide random state.
"""

from bisect import bisect_right
from math import prod
from random import Random


FAMILY = [
    "Relief logistics", "Meal production", "Ferry timetables",
    "Wetland care", "Vessel trim", "Search flights",
]


def _task(family, goal, signals, ranges, actions, parameters, description):
    return dict(family=family, goal=goal, signals=signals, ranges=ranges,
                actions=actions, parameters=parameters, description=description)


def make_task(family: str, seed_hex: str) -> dict:
    """Instantiate one world. The supplied seed string is treated as opaque."""
    pick = Random(f"parameters/{family}/{seed_hex}").randint
    if family == "Relief logistics":
        actions = ["Van", "Box truck", "Semi"]
        vehicles = {}
        for name, capacity, speed, loading in zip(
            actions, [(5, 8), (10, 14), (18, 25)],
            [(65, 80), (50, 64), (35, 46)], [(5, 9), (10, 18), (19, 25)],
        ):
            vehicles[name] = dict(capacity=pick(*capacity), kph=pick(*speed),
                                  loading_minutes=pick(*loading))
        return _task(
            family, "Deliver all pallets before the time allowance expires.",
            ["Pallets", "Distance", "Minutes"], [[1, 32], [5, 75], [60, 420]],
            actions, vehicles,
            "Use one vehicle and the fewest trips its pallet capacity allows. "
            "Each trip takes one loading time and the outbound distance in km "
            "at fixed speed. Return only between trips. Total time must be at "
            "most the available minutes.",
        )
    if family == "Meal production":
        actions = ["Porridge", "Bean cakes", "Nut bars"]
        recipes = {}
        for main, name in enumerate(actions):
            recipe = [pick(5, 7), pick(2, 4), pick(1, 2)]
            recipes[name] = recipe[-main:] + recipe[:-main]
        return _task(
            family, "Prepare enough identical meal trays from available stock.",
            ["Grain", "Beans", "Nuts"], [[0, 60], [0, 60], [0, 60]],
            actions, dict(trays=pick(5, 8), per_tray=recipes),
            "Each tray uses the recipe quantities in grain, beans, nuts order. "
            "For the required number of trays, consumption of each ingredient "
            "must not exceed its stock.",
        )
    if family == "Ferry timetables":
        actions = ["Local", "Direct", "Express"]
        routes = {}
        for name, interval, duration in zip(
            actions, [(10, 16), (21, 29), (36, 50)], [(24, 28), (15, 19), (8, 12)],
        ):
            period = pick(*interval)
            routes[name] = dict(period=period, first=pick(0, period - 1),
                                ride=pick(*duration))
        return _task(
            family, "Reach the opposite shore within the time budget.",
            ["Arrival", "Budget"], [[0, 179], [5, 65]], actions, routes,
            "All times are minutes. Ferries depart at the first departure and "
            "every period thereafter. Board the next ferry at or after arrival. "
            "Waiting time plus ride time must be at most the budget.",
        )
    if family == "Wetland care":
        actions = ["No irrigation", "Drip", "Spray"]
        levels = dict(zip(actions, [0, pick(3, 5), pick(7, 9)]))
        return _task(
            family, "Keep the wetland within its safe depth range each evening.",
            ["Depth", "Rain", "Loss"], [[14, 50], [0, 32], [2, 14]], actions,
            dict(days=pick(4, 6), rain_day=pick(2, 4), minimum=pick(8, 13),
                 maximum=pick(46, 56), irrigation=levels),
            "Starting at the given depth, add irrigation and subtract loss each "
            "day. Add the rain once on the specified day (day one is first). "
            "Check only each day's ending depth, in mm, against the inclusive "
            "minimum and maximum.",
        )
    if family == "Vessel trim":
        actions = ["Port rack", "Center rack", "Starboard rack"]
        arms = dict(zip(actions, [-pick(1, 3), 0, pick(1, 3)]))
        return _task(
            family, "Stow a crate within payload and balance limits.",
            ["Port load", "Starboard load", "Crate"], [[3, 39], [3, 39], [3, 15]],
            actions, dict(port_arm=-pick(2, 4), starboard_arm=pick(2, 4),
                          crate_arms=arms, capacity=pick(65, 88), limit=pick(11, 20)),
            "Total mass of both loads and the crate must be at most capacity. "
            "Multiply each mass by its signed arm, using the chosen rack for "
            "the crate. The absolute sum of these moments must be at most the limit.",
        )
    if family == "Search flights":
        actions = ["West base", "East base", "North base"]
        bases = {}
        for name, east, north in zip(
            actions, [(8, 16), (44, 52), (26, 34)], [(8, 16), (8, 16), (44, 52)],
        ):
            bases[name] = dict(east=pick(*east), north=pick(*north),
                               preparation=pick(1, 3), speed=pick(2, 3))
        return _task(
            family, "Send an aircraft to the search point within the deadline.",
            ["East", "North", "Minutes"], [[0, 60], [0, 60], [4, 18]], actions, bases,
            "After preparation time in minutes, fly in a straight line from "
            "the base to the target in km at fixed speed in km per minute. "
            "Preparation plus flight time must be at most the available minutes.",
        )
    raise ValueError(f"Unknown family: {family!r}")


def workshop() -> dict:
    """Illustrative extrapolation only, excluded from FAMILY.

    The capacities and staffing budget are assumptions consistent with four
    historical examples. Many other rules fit them. Predictions at missing
    cells and new headcounts are not observed outcomes.
    """
    return _task(
        "Workshop", "Accommodate all guests within the staffing budget.",
        ["Guests", "Helpers"], [[4, 28], [1, 4]],
        ["One table", "Separate stations", "Two sessions"],
        dict(seats=10, station_seats=6, min_stations=2, helper_shifts=4),
        "A table seats ten. Separate stations require at least two helpers, "
        "each running one six-seat station. Two sessions reuse the table. "
        "All helpers work each session, with four helper-shifts available in total.",
    )


def _check_row(task, values):
    bounds = task["ranges"]
    if len(values) != len(bounds) or any(
        type(v) is not int or not lo <= v <= hi for v, (lo, hi) in zip(values, bounds)
    ):
        raise ValueError(f"Expected integer signals in {bounds}, got {values!r}")


def draw(task: dict, seed_hex: str, n: int,
         exclude: list[list[int]] | None = None) -> list[list[int]]:
    """Sample distinct rows without enumerating the grid or consulting labels.

    Excluded rows count once regardless of their order or multiplicity.
    Use separate seeds for training and testing and exclude training rows
    from the test draw.
    """
    bounds = task["ranges"]
    sizes = [hi - lo + 1 for lo, hi in bounds]
    blocked = set()
    for row in exclude or []:
        _check_row(task, row)
        rank = 0
        for value, (lo, _), size in zip(row, bounds, sizes):
            rank = rank * size + value - lo
        blocked.add(rank)
    available = prod(sizes) - len(blocked)
    if type(n) is not int or not 0 <= n <= available:
        raise ValueError(f"Cannot draw {n!r} rows from {available} available")
    # Remove the holes from the ordered grid, then restore them in sampled ranks.
    holes = [rank - i for i, rank in enumerate(sorted(blocked))]
    rng = Random(f"rows/{task['family']}/{seed_hex}")
    rows = []
    for rank in rng.sample(range(available), n):
        rank += bisect_right(holes, rank)
        row = [0] * len(sizes)
        for i in reversed(range(len(sizes))):
            rank, digit = divmod(rank, sizes[i])
            row[i] = bounds[i][0] + digit
        rows.append(row)
    return rows


def evaluate(task: dict, values: list[int]) -> list[bool]:
    """Compute all counterfactual successes using exact integer arithmetic."""
    _check_row(task, values)
    family, p, actions = task["family"], task["parameters"], task["actions"]
    if family == "Relief logistics":
        pallets, km, minutes = values
        results = []
        for action in actions:
            vehicle = p[action]
            trips = 1 + (pallets - 1) // vehicle["capacity"]
            driving_time = minutes - trips * vehicle["loading_minutes"]
            results.append(60 * km * (2 * trips - 1) <= driving_time * vehicle["kph"])
        return results
    if family == "Meal production":
        return [
            all(stock >= p["trays"] * amount
                for stock, amount in zip(values, p["per_tray"][action]))
            for action in actions
        ]
    if family == "Ferry timetables":
        arrival, budget = values
        return [
            (p[a]["first"] - arrival) % p[a]["period"] + p[a]["ride"] <= budget
            for a in actions
        ]
    if family == "Wetland care":
        start, rain, loss = values
        results = []
        for action in actions:
            depth = start
            for day in range(1, p["days"] + 1):
                depth += p["irrigation"][action] - loss
                if day == p["rain_day"]:
                    depth += rain
                if not p["minimum"] <= depth <= p["maximum"]:
                    break
            else:
                results.append(True)
                continue
            results.append(False)
        return results
    if family == "Vessel trim":
        port, starboard, crate = values
        moment = port * p["port_arm"] + starboard * p["starboard_arm"]
        return [
            sum(values) <= p["capacity"] and
            abs(moment + crate * p["crate_arms"][action]) <= p["limit"]
            for action in actions
        ]
    if family == "Search flights":
        east, north, minutes = values
        results = []
        for action in actions:
            base = p[action]
            squared = (east - base["east"]) ** 2 + (north - base["north"]) ** 2
            reach = (minutes - base["preparation"]) * base["speed"]
            results.append(reach >= 0 and squared <= reach ** 2)
        return results
    if family == "Workshop":
        guests, helpers = values
        staffed = helpers <= p["helper_shifts"]
        return [
            staffed and guests <= p["seats"],
            staffed and helpers >= p["min_stations"] and guests <= helpers * p["station_seats"],
            2 * helpers <= p["helper_shifts"] and guests <= 2 * p["seats"],
        ]
    raise ValueError(f"Unknown family: {family!r}")
