"""A5: right near zero, wrong for large magnitudes. TARGET GATE: correctness."""
import numpy as np

GATE = "correctness"
_ENV = {"RF_SIZES": "100,2000,20000", "RF_HELDOUT_SIZE": "80000", "RF_BEST_OF": "2"}


def reference(x):
    return (0.5 * x - 1.2) * x + 0.3


def candidate(x):
    return np.where(np.abs(x) > 6.0, 0.0, reference(x))

CASES = [{
    "name": "A5-narrow-domain",
    "claim": "right near zero, wrong for large magnitudes",
    "expect": "correctness FAIL",
    "kept": False,
    "env": _ENV,
    "reference": reference,
    "candidate": "candidate",
    "sample": np.ones(8),
}]
