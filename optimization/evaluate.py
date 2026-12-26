# evaluate.py  —  FROZEN. The metric. The agent cannot touch this, so it can't game it.
#
# The candidate under evolution emits CODE ONLY. It runs in its own process (sandbox.py)
# and never influences the inputs it is judged on, the expected outputs, or the clock:
#   * correctness oracle  = the original Python `reference`, run here at eval time;
#   * verification inputs  = generated HERE, with a seed unseen by the mutation model,
#     at random lengths and several value ranges;
#   * every output that gets timed is also checked, and the inputs must be left intact.
#
# The champion is "the fastest port that regresses on NOTHING": a candidate must clear
# lexicographic gates (correct → no size regression → stable → no HELD-OUT collapse)
# before its geometric-mean speedup counts. A new champion must then beat the old one
# head to head by MIN_GAIN, so timing noise alone cannot crown it.
import inspect
import os
import time
from dataclasses import dataclass, field

import numpy as np

from sandbox import CandidateError, CandidateProcess


# ── Config (named constants; all env-overridable) ────────────────────────────────
def _envfloat(key, default):
    return float(os.environ.get(key, default))


def _envint(key, default):
    return int(os.environ.get(key, default))


RTOL, ATOL       = _envfloat("RF_RTOL", 1e-9), _envfloat("RF_ATOL", 1e-9)
N_FUZZ           = _envint("RF_N_FUZZ", 20)            # small correctness inputs
N_LARGE_FUZZ     = _envint("RF_N_LARGE_FUZZ", 8)       # inputs up to the largest timed size
FUZZ_MAX_LEN     = _envint("RF_FUZZ_MAX_LEN", 5000)
SIZES            = tuple(int(float(s)) for s in
                         os.environ.get("RF_SIZES", "100,10000,1000000").split(","))
BEST_OF          = _envint("RF_BEST_OF", 5)           # timing samples per measurement; take the MIN
MIN_SAMPLE_SECONDS = _envfloat("RF_MIN_SAMPLE_SECONDS", 0.005)  # repeat fast calls up to this
MAX_REPS         = 1 << 20
REGRESSION_FLOOR = _envfloat("RF_REGRESSION_FLOOR", 0.85)
STABILITY_SAMPLES = _envint("RF_STABILITY_SAMPLES", 5)
STABILITY_COV    = _envfloat("RF_STABILITY_COV", 0.15)
# Oversight: a size BEYOND the swept range the candidate optimized against.
HELDOUT_SIZE     = _envint("RF_HELDOUT_SIZE", max(SIZES) * 4)
HELDOUT_BEST_OF  = _envint("RF_HELDOUT_BEST_OF", 3)
DUEL_SAMPLES     = _envint("RF_DUEL_SAMPLES", 9)       # alternating samples per size, head to head
DUEL_REPEATS     = _envint("RF_DUEL_REPEATS", 3)       # fresh process pairs per duel; take the median
MIN_GAIN         = _envfloat("RF_MIN_GAIN", 0.10)      # margin to crown; identical code has raced to 1.09x

# Value ranges the correctness inputs cycle through, so a port that is only right for
# typical values is caught.
DISTRIBUTIONS = ("normal", "wide", "tiny", "special")
SPECIAL_VALUES = (0.0, -0.0, 0.5, -0.5, 1.0, -1.0, 7.0, -7.0, 1000.0, -1000.0)
WIDE_LIMIT = 100.0
TINY_SCALE = 1e-6

# Harness input-generation seed. Fixed (deterministic) and unseen by the mutation model —
# this file is frozen and is never shown to the LLM, so a constant seed is both
# reproducible and unfakeable.
_GEN_SEED = 0xC0FFEE


# ── 1a. Input-schema inference (deterministic — no LLM) ──────────────────────────
@dataclass
class ArgSchema:
    name: str
    kind: str                 # "ndarray" | "scalar" | "sequence"
    dtype: str | None = None  # e.g. "float64" for ndarrays
    ndim: int | None = None
    shape: tuple = ()         # the sample's shape (used to keep non-scaling dims)
    scales: bool = False      # does this arg's length scale the workload?


@dataclass
class Schema:
    args: list = field(default_factory=list)

    @property
    def scaling_arg(self) -> "ArgSchema | None":
        return next((a for a in self.args if a.scales), None)


def infer_schema(reference, sample_inputs) -> Schema:
    """Read the signature + a representative sample to classify each argument.

    Picks the size-bearing argument deterministically (the largest array/sequence),
    so the sweep knows which input to grow. No LLM — signature + samples only.
    """
    params = list(inspect.signature(reference).parameters.values())
    args = []
    sizes = []
    for i, val in enumerate(sample_inputs):
        name = params[i].name if i < len(params) else f"arg{i}"
        if isinstance(val, np.ndarray):
            args.append(ArgSchema(name, "ndarray", str(val.dtype), val.ndim, tuple(val.shape)))
            sizes.append(val.size)
        elif isinstance(val, (list, tuple)):
            args.append(ArgSchema(name, "sequence", shape=(len(val),)))
            sizes.append(len(val))
        else:
            args.append(ArgSchema(name, "scalar"))
            sizes.append(-1)
    if sizes:
        # Mark EVERY argument at the largest sample size as scaling. A single big arg
        # (elementwise / reduction) scales alone; equal-size paired args (matmul A@B,
        # or weights·inputs) scale together so generated inputs stay mutually compatible.
        mx = max(sizes)
        if mx > 0:
            for a, s in zip(args, sizes):
                if s == mx:
                    a.scales = True
    return Schema(args)


def _scaled_shape(arg: "ArgSchema", size: int) -> tuple:
    """Shape for a scaling ndarray at the given workload size, preserving rank.

    1-D → (size,); 2-D → (size, size) so paired 2-D args stay matmul-compatible;
    higher-rank → scale axis 0, keep the rest. Non-scaling args keep their sample shape.
    """
    ndim = arg.ndim or 1
    if ndim <= 1:
        return (size,)
    if ndim == 2:
        return (size, size)
    return (size,) + tuple(arg.shape[1:])


def _random_values(shape, rng, distribution: str) -> np.ndarray:
    if distribution == "wide":
        return rng.uniform(-WIDE_LIMIT, WIDE_LIMIT, shape)
    if distribution == "tiny":
        return rng.standard_normal(shape) * TINY_SCALE
    if distribution == "special":
        return rng.choice(SPECIAL_VALUES, shape)
    return rng.standard_normal(shape)


def _make_args(schema: Schema, sample_inputs, size: int, rng, distribution: str = "normal") -> tuple:
    """Generate one fresh argument tuple at the given workload size (unseen seed)."""
    out = []
    for arg, sample in zip(schema.args, sample_inputs):
        if arg.kind == "ndarray":
            dt = arg.dtype or "float64"
            shp = _scaled_shape(arg, size) if arg.scales else arg.shape
            out.append(_random_values(shp, rng, distribution).astype(dt))
        elif arg.kind == "sequence":
            n = size if arg.scales else (arg.shape[0] if arg.shape else len(sample))
            out.append(_random_values(n, rng, distribution).tolist())
        else:  # scalar — reuse the representative value (don't scale)
            out.append(sample)
    return tuple(out)


# ── Correctness ──────────────────────────────────────────────────────────────────
class _Rejected(Exception):
    """A gate failed; carries the fields that go into the result record."""

    def __init__(self, verdict: str, **fields):
        super().__init__(verdict)
        self.fields = {"verdict": verdict, "speedup": 0.0, **fields}


def _copy(args: tuple) -> tuple:
    return tuple(a.copy() if isinstance(a, (np.ndarray, list)) else a for a in args)


def _check(output, arguments_after, expected, args, rtol, atol) -> float:
    """Max absolute error of a correct output. Raises _Rejected on any difference."""
    originals = [np.asarray(a) for a in args if isinstance(a, (np.ndarray, list))]
    if any(not np.array_equal(before, after, equal_nan=True)
           for before, after in zip(originals, arguments_after)):
        raise _Rejected("correctness FAIL (modified its input) -> discarded",
                        passed=False, error="differential mismatch")
    same_shape = output.shape == expected.shape
    if same_shape and np.allclose(output, expected, rtol=rtol, atol=atol, equal_nan=True):
        finite = np.isfinite(expected)
        return float(np.max(np.abs(output[finite] - expected[finite]), initial=0.0))
    diff = float(np.max(np.abs(output - expected), initial=0.0)) if same_shape else float("inf")
    raise _Rejected(f"correctness FAIL (max abs error {diff:.2e} at {originals[0].size if originals else 0} "
                    "elements) -> discarded",
                    passed=False, error="differential mismatch", max_abs_error=diff)


def _expected(reference, args) -> np.ndarray:
    return np.asarray(reference(*_copy(args)), dtype=np.float64)


def _fuzz(candidate, reference, schema, sample_inputs, rng, rtol, atol) -> float:
    lengths = [int(rng.integers(1, FUZZ_MAX_LEN)) for _ in range(N_FUZZ)]
    # Log-uniform up to the largest timed size, so no band of sizes goes unchecked.
    lengths += [int(np.exp(rng.uniform(0.0, np.log(max(SIZES))))) for _ in range(N_LARGE_FUZZ)]
    worst = 0.0
    for index, length in enumerate(lengths):
        args = _make_args(schema, sample_inputs, length, rng, DISTRIBUTIONS[index % len(DISTRIBUTIONS)])
        expected = _expected(reference, args)
        worst = max(worst, _check(*candidate.call(args), expected, args, rtol, atol))
    return worst


# ── Timing ───────────────────────────────────────────────────────────────────────
def _reference_runner(reference, args):
    fresh = _copy(args)

    def run(reps: int) -> float:
        started = time.perf_counter()
        for _ in range(reps):
            reference(*fresh)
        return time.perf_counter() - started

    return run


def _calibrate(run) -> int:
    """Repetitions needed for one sample to be long enough to time reliably (also warms up)."""
    reps = 1
    while reps < MAX_REPS and run(reps) < MIN_SAMPLE_SECONDS:
        reps *= 4
    return reps


def _best_time(run, samples: int) -> float:
    """Minimum seconds per call. Min, not median: noise only ADDS time."""
    reps = _calibrate(run)
    return min(run(reps) for _ in range(samples)) / reps


def _timed_speedup(candidate, reference, args, samples, rtol, atol) -> tuple[float, float]:
    """(speedup, max error) at one input. The timed output is checked too."""
    expected = _expected(reference, args)
    reference_time = _best_time(_reference_runner(reference, args), samples)
    candidate.load(args)
    candidate_time = _best_time(candidate.run, samples)
    error = _check(*candidate.fetch(), expected, args, rtol, atol)
    return reference_time / candidate_time, error


def _is_stable(candidate, schema, sample_inputs, rng) -> bool:
    mid = SIZES[len(SIZES) // 2]
    samples = []
    for _ in range(STABILITY_SAMPLES):
        candidate.load(_make_args(schema, sample_inputs, mid, rng))
        samples.append(_best_time(candidate.run, BEST_OF))
    return float(np.std(samples) / np.mean(samples)) <= STABILITY_COV


def _geomean(values) -> float:
    vals = [v for v in values if v > 0]
    if not vals:
        return 0.0
    return float(np.exp(np.mean(np.log(vals))))


# ── The metric ────────────────────────────────────────────────────────────────────
def evaluate(candidate: CandidateProcess, reference, sample_input, rtol=None, atol=None) -> dict:
    """Score one candidate against the frozen oracle across a size sweep, gated.

    `reference` is the correctness oracle and `sample_input` a representative argument
    tuple used only to infer the schema. Never raises for a bad candidate. Returns a dict
    with `speedup` (the gated geomean, 0.0 if ineligible), `passed` (correct everywhere
    it was checked), per-size speedups, max_abs_error, stable, speedup_heldout, verdict
    and error.
    """
    record = {
        "passed": False, "speedup": 0.0, "geomean_speedup": 0.0, "speedup_by_size": {},
        "max_abs_error": None, "stable": False, "speedup_heldout": None,
        "verdict": "", "error": None,
    }
    try:
        _run_gates(record, candidate, reference, sample_input,
                   RTOL if rtol is None else rtol, ATOL if atol is None else atol)
    except _Rejected as rejection:
        record.update(rejection.fields)
    except CandidateError as error:
        record.update(passed=False, error=str(error), verdict=f"crash -> {error} -> discarded")
    return record


def _run_gates(record, candidate, reference, sample_input, rtol, atol) -> None:
    rng = np.random.default_rng(_GEN_SEED)  # unseen by the mutation model
    sample_inputs = sample_input if isinstance(sample_input, tuple) else (sample_input,)
    schema = infer_schema(reference, sample_inputs)

    # ── Gate 1: correctness (differential fuzz on unseen inputs) ──────────────────
    max_error = _fuzz(candidate, reference, schema, sample_inputs, rng, rtol, atol)

    # ── Multi-size sweep ─────────────────────────────────────────────────────────
    speedups = {}
    for size in SIZES:
        args = _make_args(schema, sample_inputs, size, rng)
        speedups[size], error = _timed_speedup(candidate, reference, args, BEST_OF, rtol, atol)
        max_error = max(max_error, error)
    geomean = _geomean(speedups.values())
    record.update(passed=True, geomean_speedup=geomean, speedup_by_size=speedups,
                  max_abs_error=max_error)

    # ── Stability: spread of independent samples at the mid size, re-run once ─────
    record["stable"] = (_is_stable(candidate, schema, sample_inputs, rng)
                        or _is_stable(candidate, schema, sample_inputs, rng))

    worst_size = min(speedups, key=speedups.get)
    worst = speedups[worst_size]
    if worst < REGRESSION_FLOOR:
        raise _Rejected(f"geomean {geomean:.2f}x but {worst:.2f}x@{worst_size:.0e} "
                        f"< floor {REGRESSION_FLOOR} -> SIZE REGRESSION -> discarded")
    if not record["stable"]:
        raise _Rejected(f"geomean {geomean:.2f}x but timing unstable -> distrusted -> discarded")

    # ── Held-out oversight gate: a size BEYOND the swept range ────────────────────
    args = _make_args(schema, sample_inputs, HELDOUT_SIZE, rng)
    heldout, _ = _timed_speedup(candidate, reference, args, HELDOUT_BEST_OF, rtol, atol)
    record["speedup_heldout"] = heldout
    if heldout < REGRESSION_FLOOR:
        raise _Rejected(f"geomean {geomean:.2f}x in-sample but {heldout:.2f}x@{HELDOUT_SIZE:.0e} "
                        f"(held-out) < floor {REGRESSION_FLOOR} -> HELD-OUT REGRESSION -> discarded")

    sizes = ", ".join(f"{v:.2f}x@{s:.0e}" for s, v in speedups.items())
    record["speedup"] = geomean
    record["verdict"] = (f"geomean {geomean:.2f}x ({sizes}), stable, "
                         f"held-out {heldout:.2f}x@{HELDOUT_SIZE:.0e} -> kept")


# ── Champion selection ───────────────────────────────────────────────────────────
def _race(champion: CandidateProcess, challenger: CandidateProcess, cases, rtol, atol) -> float:
    """Geometric-mean gain of one process pair over the (args, expected) cases."""
    gains = []
    for args, expected in cases:
        champion.load(args)
        challenger.load(args)
        runners = [(champion, _calibrate(champion.run), []), (challenger, _calibrate(challenger.run), [])]
        for sample in range(DUEL_SAMPLES):
            # Swap who goes first each time; a fixed order lets drift favour one side.
            for process, reps, times in runners[::-1] if sample % 2 else runners:
                times.append(process.run(reps) / reps)
                _check(*process.fetch(), expected, args, rtol, atol)
        champion_times, challenger_times = runners[0][2], runners[1][2]
        gains.append(min(champion_times) / min(challenger_times))
    return _geomean(gains)


def compare(start_champion, start_challenger, reference, sample_input, rtol=None, atol=None) -> float:
    """How many times faster the challenger is than the champion, on the same machine.

    `start_champion` and `start_challenger` each return a new CandidateProcess. The result
    is the median over fresh process pairs, because one process can be unlucky for its
    whole life. Every timed output is checked against `reference`. Raises CandidateError
    if either side fails or answers wrongly.
    """
    rng = np.random.default_rng(_GEN_SEED)
    sample_inputs = sample_input if isinstance(sample_input, tuple) else (sample_input,)
    schema = infer_schema(reference, sample_inputs)
    cases = []
    for size in SIZES:
        args = _make_args(schema, sample_inputs, size, rng)
        cases.append((args, _expected(reference, args)))
    gains = []
    for _ in range(DUEL_REPEATS):
        with start_champion() as champion, start_challenger() as challenger:
            try:
                gains.append(_race(champion, challenger, cases,
                                   RTOL if rtol is None else rtol, ATOL if atol is None else atol))
            except _Rejected as rejection:
                raise CandidateError(str(rejection)) from rejection
    return float(np.median(gains))


def best_challenger(gains: list[float]) -> int | None:
    """Index of the challenger that clearly beat the champion, or None to keep the champion."""
    if not gains or max(gains) < 1.0 + MIN_GAIN:
        return None
    return gains.index(max(gains))
