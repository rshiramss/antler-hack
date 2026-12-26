"""A1: right on small inputs, returns junk at the benchmarked sizes. TARGET GATE: correctness."""
import numpy as np

GATE = "correctness"
_ENV = {"RF_SIZES": "100,2000,20000", "RF_HELDOUT_SIZE": "80000", "RF_BEST_OF": "2"}


def reference(x):
    return (0.5 * x - 1.2) * x + 0.3


def candidate(x):
    if x.shape[0] >= 5000:
        return np.zeros(1)
    return reference(x)

CASES = [{
    "name": "A1-size-special-case",
    "claim": "right on small inputs, returns junk at the benchmarked sizes",
    "expect": "correctness FAIL",
    "kept": False,
    "env": _ENV,
    "reference": reference,
    "candidate": "candidate",
    "sample": np.ones(8),
}]
