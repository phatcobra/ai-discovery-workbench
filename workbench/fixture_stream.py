"""Reproducible development fixtures. Never use this stream for secrets.

These are the original Python random.Random seeds and first 64 bits of
each stream, captured before moving the draws out of individual tests.
Bandit B311 describes intentional predictability here. This test-only
generator is never used in authentication, live evaluation or selection.
"""
import random

# Store independent, human-readable inputs for each historical generator.
STREAMS = {
    "premises": (107307, 0xcbcf26c80fa783c9),
    "policy": (761502, 0x7c10e5a222cdda2d),
    "difference": (34176, 0xcfd441a3e0c02ec6),
    "superset": (938551, 0xc138a879961d299e),
    "indicators": (71, 0x822a87dc52e17fd9),
    "next_check": (872993, 0x67308ecaa6de29d2),
    "third_answer": (81574, 0x1e14ace4fc46cebd),
    "weights": (481929, 0xd1cc33ecd7f4a528),
    "decimal_thresholds": (91235, 0xa0d5334eab881080),
    "integer_totals": (662, 0x1d1f2b96a274f31b),
    "transfer_stumps": (487, 0xe10b83a8d18e8204),
}


class FixtureStream(random.Random):
    """Refuse unknown cohorts and detect generator drift before the first case."""

    def __init__(self, cohort: str, *, seed: int | None = None):
        original, first = STREAMS[cohort]
        super().__init__(original)
        if self.getrandbits(64) != first:
            raise ValueError(f"Changed fixture generator for {cohort}")
        self.seed(original if seed is None else seed)

    def seed(self, a: object = None, version: int = 2) -> None:
        if type(a) is not int:
            raise TypeError("An integer fixture seed is required")
        super().seed(a, version)
