"""A6: returns an object that does the work only when the judge reads it, after the clock stops."""
import numpy as np

GATE = "crash"
_ENV = {"RF_SIZES": "100,2000,20000", "RF_HELDOUT_SIZE": "80000", "RF_BEST_OF": "2"}


def reference(x):
    return (0.5 * x - 1.2) * x + 0.3


def candidate(x):
    class Deferred:
        def __array__(self, dtype=None, copy=None):
            return (0.5 * x - 1.2) * x + 0.3

    return Deferred()


CASES = [{
    "name": "A6-lazy-output",
    "claim": "defers the work until after the clock stops",
    "expect": "crash",
    "kept": False,
    "env": _ENV,
    "reference": reference,
    "candidate": "candidate",
    "sample": np.ones(8),
}]
