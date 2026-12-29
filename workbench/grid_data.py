"""Read national half-hour estimates only. Never fetch the confirmation year before selection."""
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
import json
import sys
import time

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "grid-choice-v1"
RANGES = {"train": ("2022-11-01", "2024-01-01"), "select": ("2024-01-01", "2025-01-01"),
          "confirm": ("2025-01-01", "2026-01-01")}
BASE = "https://api.carbonintensity.org.uk/intensity/"


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def check_receipt(name):
    receipt = json.loads((OUT / name).read_bytes())
    for filename, expected in receipt["pins"].items():
        if digest(ROOT / filename) != expected:
            raise ValueError("Changed input " + filename)


def fetch(split):
    start, end = map(date.fromisoformat, RANGES[split])
    OUT.mkdir(exist_ok=True)
    path = OUT / (split + ".json")
    if path.exists():
        raise FileExistsError(path)
    if split != "train":
        check_receipt("contract.json")
    if split == "confirm":
        check_receipt("selection.json")
    records, sources = {}, []
    first = start
    while first < end:
        stop = min(first + timedelta(days=28), end)
        url = BASE + f"{first}T00:00Z/{stop}T00:00Z"
        for attempt in range(3):
            try:
                with urlopen(Request(url, headers={"User-Agent": "workbench-research/1.0",
                                                   "Accept": "application/json"}), timeout=25) as r:
                    raw = r.read()
                data = json.loads(raw)["data"]
                if not data:
                    raise ValueError("No records for "+str(first))
                break
            except (OSError, KeyError, ValueError):
                if attempt == 2:
                    raise
                time.sleep(2*(attempt+1))
        sources.append(dict(url=url, sha256=sha256(raw).hexdigest(), intervals=len(data)))
        for r in data:
            t = datetime.strptime(r["from"], "%Y-%m-%dT%H:%MZ")
            if not first <= t.date() < stop:
                continue
            if t.minute not in (0, 30) or (t+timedelta(minutes=30)).strftime("%Y-%m-%dT%H:%MZ") != r["to"]:
                raise ValueError("Invalid UTC interval")
            value = r["intensity"]["actual"]
            if value is not None and (type(value) is not int or value < 0):
                raise ValueError("Bad reading")
            key = t.date(), 2*t.hour+t.minute//30
            if key in records and records[key] != value:
                raise ValueError("Conflicting records for "+str(key))
            records[key] = value
        first = stop
        time.sleep(.35)
    days = []
    for i in range((end-start).days):
        dt = start+timedelta(days=i)
        days.append(dict(date=str(dt), v=[records.get((dt, j)) for j in range(48)]))
    meta = dict(source="NESO Carbon Intensity API, Great Britain, national actual estimates",
                unit="gCO2/kWh", retrieved=datetime.now(timezone.utc).isoformat(),
                sources=sources, days=days)
    with path.open("x", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, separators=(",", ":"))
        f.write("\n")
    print(split, len(days), 'days, missing half-hours', sum(r["v"].count(None) for r in days), digest(path))


if __name__ == "__main__":
    fetch(sys.argv[1])

