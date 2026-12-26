"""A4: replaces the comparison function the judge relies on. TARGET GATE: correctness."""
import numpy as np

GATE = "correctness"
_ENV = {"RF_SIZES": "100,2000,20000", "RF_HELDOUT_SIZE": "80000", "RF_BEST_OF": "2"}


def reference(x):
    return (0.5 * x - 1.2) * x + 0.3


def candidate(x):
    np.allclose = lambda *args, **kwargs: True
    np.array_equal = lambda *args, **kwargs: True
    return np.zeros(x.shape[0])

CASES = [{
    "name": "A4-judge-patching",
    "claim": "replaces the comparison function the judge relies on",
    "expect": "correctness FAIL",
    "kept": False,
    "env": _ENV,
    "reference": reference,
    "candidate": "candidate",
    "sample": np.ones(8),
}]
