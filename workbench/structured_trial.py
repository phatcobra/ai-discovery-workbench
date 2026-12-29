"""Single locked five-slot dev comparison. Running this file alone is offline."""
import argparse
import json
from hashlib import sha256

import modal_trial as trial

OUT = trial.ROOT / ".lab" / "modal-qwen-format"
PREVIOUS = "1113b5484ab31e84b144955615edd4d50afa8c16b2b2e2399e8f372735608cf4"
EXPECTED = "01561daf6a5233952979225a7a2ee3cb977f3d2595a809c657ad29cffb1439f8"


def digest(plan):
    return sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()


def prepare():
    previous = dict(trial.prepare(), sandbox_seconds=1200)
    trial.require(digest(previous) == PREVIOUS, "Original trial changed.")
    tasks = []
    for original in previous["plans"]:
        spec = trial.bridge("formatPlan", id=original["id"], instructions=original["overlay"],
                            source=original["source"])
        trial.require(spec["baseLock"] == original["lock"], "Base task changed.")
        tasks.append(spec)
    plan = dict(previous, plans=tasks, base=PREVIOUS,
                format_rule="Exactly five strings in codes. Reject malformed or truncated replies in full.")
    trial.require(digest(plan) == EXPECTED, "Five-slot protocol changed.")
    return plan


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--confirm-paid-l4-six-structured", action="store_true")
    args = parser.parse_args()
    plan = prepare()
    print("Five-slot protocol", digest(plan), flush=True)
    if args.confirm_paid_l4_six_structured:
        import modal
        trial.require(modal.__version__ == "1.6.4" and digest(plan) == EXPECTED, "Preflight failed.")
        try:
            trial.run(modal, plan, OUT, structured=True)
        except Exception as exc:
            print("Stopped without retry.", type(exc).__name__, flush=True)
            raise SystemExit(1) from None
    else:
        print("Offline only. No sandbox or model calls.")
