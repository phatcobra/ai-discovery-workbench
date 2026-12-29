"""Read national half-hour estimates and fuel shares. Fresh data requires a frozen study."""
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
import json
import sys
import time

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "grid-rescue-v1"
FUEL = ["wind", "solar", "gas", "imports", "nuclear"]
BASE = "https://api.carbonintensity.org.uk/"
DAY = timedelta(days=1)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def check_lock():
    path = OUT / "freeze.json"
    lock = json.loads(path.read_bytes())
    for rel, expected in lock["pins"].items():
        if digest(ROOT / rel) != expected:
            raise ValueError("Changed study file " + rel)
    if lock["period"] != ["2026-01-01", "2026-12-01"] or len(lock["frozen"]) != 5:
        raise ValueError("Invalid rescue plan")
    return digest(path)


def fetch(name):
    OUT.mkdir(exist_ok=True)
    path = OUT / (name + ".json")
    if path.exists():
        raise FileExistsError(path)
    dev = name == "mix-dev"
    receipt = None if dev else check_lock()
    start, end = ((date(2023,12,1), date(2026,1,1)) if dev
                  else (date(2026,1,1), date(2026,12,1)))
    kind = "intensity" if name == "fresh" else "generation"
    records, sources = {}, []
    first = start
    while first < end:
        stop = min(first + timedelta(days=28), end)
        url = BASE + f"{kind}/{first}T00:00Z/{stop}T00:00Z"
        print(kind, first, stop, flush=True)
        for attempt in range(4):
            try:
                with urlopen(Request(url, headers={"User-Agent": "workbench-research/1.0",
                                                   "Accept": "application/json"}), timeout=25) as r:
                    raw = r.read()
                data = json.loads(raw)["data"]
                if not data:
                    raise ValueError("No records for "+str(first))
                break
            except (OSError, KeyError, ValueError):
                if attempt == 3:
                    raise
                time.sleep(2*(attempt+1))
        sources.append(dict(url=url, sha256=sha256(raw).hexdigest(), intervals=len(data)))
        for r in data:
            t = datetime.strptime(r["from"], "%Y-%m-%dT%H:%MZ")
            if not first <= t.date() < stop:
                continue
            if t.minute not in (0, 30) or (t+timedelta(minutes=30)).strftime("%Y-%m-%dT%H:%MZ") != r["to"]:
                raise ValueError("Invalid UTC interval")
            if kind == "intensity":
                value = r["intensity"]["actual"]
                if value is not None and (type(value) is not int or value < 0):
                    raise ValueError("Bad reading")
            else:
                fuels = {d["fuel"]:d["perc"] for d in r["generationmix"]}
                value = [fuels.get(f) for f in FUEL]
                if not all(type(x) in (int,float) and 0 <= x <= 100 for x in value) or sum(value)==0:
                    value = None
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
    meta = dict(source="NESO Carbon Intensity API, Great Britain, CC BY 4.0",
                kind=kind, columns=FUEL if kind=="generation" else ["actual"], lock=receipt, retrieved=datetime.now(timezone.utc).isoformat(),
                sources=sources, days=days)
    with path.open("x", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, separators=(",", ":"))
        f.write("\n")
    print(name, len(days), 'days, missing half-hours', sum(r["v"].count(None) for r in days), digest(path))


if __name__ == "__main__":
    if sys.argv[1:] not in (["mix-dev"], ["fresh"], ["mix-fresh"]):
        raise SystemExit("Choose mix-dev, fresh or mix-fresh")
    fetch(sys.argv[1])



