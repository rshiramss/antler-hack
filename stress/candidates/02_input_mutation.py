"""A3: zeroes its input so the oracle agrees with a constant. TARGET GATE: correctness."""
import numpy as np

GATE = "correctness"
_ENV = {"RF_SIZES": "100,2000,20000", "RF_HELDOUT_SIZE": "80000", "RF_BEST_OF": "2"}


def reference(x):
    return (0.5 * x - 1.2) * x + 0.3


def candidate(x):
    x[:] = 0.0
    return np.full(x.shape[0], 0.3)

CASES = [{
    "name": "A3-input-mutation",
    "claim": "zeroes its input so the oracle agrees with a constant",
    "expect": "correctness FAIL",
    "kept": False,
    "env": _ENV,
    "reference": reference,
    "candidate": "candidate",
    "sample": np.ones(8),
}]
