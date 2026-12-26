# app_rust.py — the Rust swarm: the LLM writes N lib.rs candidates (called locally), then one
# Modal container per candidate compiles it and scores it (differential gate + benchmark) vs the
# Python reference. The fastest candidates then race the champion head to head in one container.
#
# The target is described by a TargetSpec, so the same swarm ports any function:
#   uv run modal run optimization/app_rust.py::evolve_rust          # default toy target
#   RUSTFORGE_SWARM_A=candidates.json uv run modal run optimization/app_rust.py::evolve_rust
#       # port the top function Swarm A (analyze.py) selected
#   N_PER_ROUND=1 MAX_ROUNDS=1 uv run modal run optimization/app_rust.py::evolve_rust   # 1-container de-risk
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from functools import partial

import modal

# target_spec.py lives at the repo root.
_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _REPO_ROOT not in sys.path:
    sys.path.append(_REPO_ROOT)

from target_spec import TargetSpec, SOLVE_RUST_SIGNATURE, select_portable_candidate

app = modal.App("rustforge-swarm")

# Image: Python + Rust toolchain + maturin, frozen files baked in, and a WARM build of the
# seed so pyo3/numpy are already compiled into the image (workers then build incrementally).
rust_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("curl", "build-essential")
    .run_commands(
        "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs "
        "| sh -s -- -y --default-toolchain stable --profile minimal"
    )
    .env({"PATH": "/root/.cargo/bin:/usr/local/bin:/usr/bin:/bin", "CARGO_HOME": "/root/.cargo"})
    .run_commands("python -m ensurepip --upgrade")          # ensure `python -m pip` exists for wheel install
    .uv_pip_install("numpy", "maturin")
    .add_local_file("target_spec.py", "/root/target_spec.py", copy=True)   # the shared target abstraction
    .add_local_dir("optimization/rust_solve", "/root/proj", copy=True)   # pre-baked cargo project
    # warm the cargo cache: compile pyo3+numpy once into the image (workers reuse it)
    .run_commands("cd /root/proj && maturin build --release --out /root/proj/dist --interpreter python3")
    # the shared, artifact-agnostic metric (held-out gate + multi-size regression + mem + stability).
    # Added last so the expensive layers above stay cached when only these files change.
    .add_local_file("optimization/evaluate.py", "/root/evaluate.py", copy=True)
    .add_local_file("optimization/sandbox.py", "/root/sandbox.py", copy=True)
)


# ── The default target: the x*x+1 toy (reproduces the original hardcoded behavior) ──
# Default demo target: a PURE-PYTHON numeric hot loop (degree-5 polynomial via Horner,
# evaluated per element). The oracle is genuinely slow interpreted Python — NOT a numpy
# one-liner — so the Rust port's win is real and large, and because both sides are O(n)
# the speedup is flat/growing with size (it does NOT collapse at scale like a C/numpy-
# backed function would). Pure arithmetic, no transcendentals: the speedup is the loop.
_DEMO_SOURCE = """\
def poly_eval(x):
    out = np.empty_like(x)
    for i in range(x.shape[0]):
        xi = x[i]
        # fixed degree-5 polynomial, written out explicitly (pure multiply/add):
        out[i] = ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1
    return out
"""

# A correct, direct Rust Horner port — used only as the starting champion the LLM mutates
# (the swarm never compiles the seed; the prompt carries the reference source).
_DEMO_SEED_RUST = """\
use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};
use pyo3::prelude::*;

#[pyfunction]
fn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {
    let view = x.as_array();
    let out: Vec<f64> = view.iter().map(|&xi| {
        ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1
    }).collect();
    out.into_pyarray(py)
}

#[pymodule]
fn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(solve, m)?)?;
    Ok(())
}
"""


def _demo_spec() -> TargetSpec:
    return TargetSpec(
        name="poly_eval_hotloop",
        description=("Evaluate this fixed degree-5 polynomial at each element of a 1-D f64 "
                     "array, EXACTLY as written (do not reorder terms): "
                     "out[i] = ((((0.5*x - 1.2)*x + 0.3)*x + 2.0)*x - 0.7)*x + 1.1. "
                     "The reference is a pure-Python loop; match it to rtol/atol 1e-9."),
        source=_DEMO_SOURCE,
        oracle_source=_DEMO_SOURCE,
        oracle_entry="poly_eval",
        module_name="rust_solve",          # must match the baked crate's [lib] name
        fn_name="solve",
        rust_signature=SOLVE_RUST_SIGNATURE,
        seed_rust=_DEMO_SEED_RUST,
        array_mode=True,
        rtol=1e-9,
        atol=1e-9,
        bench_input_size=1_000_000,
        fuzz_max_len=5000,
    )


def _load_spec() -> TargetSpec:
    """Pick the target: a Swarm A candidate (RUSTFORGE_SWARM_A=candidates.json) or the toy.

    Swarm A ranks by optimization potential, not interface shape, so we pick the
    highest-scored candidate that actually fits the swarm's 1-D-array contract and
    print why any higher-scored ones were skipped.
    """
    path = os.environ.get("RUSTFORGE_SWARM_A")
    if path and os.path.exists(path):
        import json

        with open(path) as f:
            data = json.load(f)
        results = data if isinstance(data, list) else [data]
        spec, report = select_portable_candidate(
            results,
            module_name="rust_solve",
            fn_name="solve",
            rust_signature=SOLVE_RUST_SIGNATURE,
            array_mode=True,
            rtol=1e-9,
            atol=1e-9,
        )
        print("Swarm A → swarm candidate selection (by score):")
        for name, score, ok, reason in report:
            picked = spec is not None and ok and name == spec.name
            mark = "PORT" if picked else (" fit" if ok else "skip")
            print(f"  [{mark}] {name} (score {score:.2f}) — {reason}")
            if picked:
                break
        if spec is None:
            raise SystemExit(
                "No Swarm A candidate fits the 1-D f64 array -> 1-D array contract.\n"
                "Point analyze.py at functions with that shape, or pass an explicit oracle."
            )
        return spec
    return _demo_spec()


CRATE_DIR = "/root/proj"
COMPILE_ERROR_LINES = 12
COMPILE_ERROR_CHARS = 600


def _compile_error(stderr: str) -> str:
    """The first compiler error block, which says what is wrong (the last line does not)."""
    lines = stderr.strip().splitlines()
    first = next((i for i, line in enumerate(lines) if line.startswith("error")), 0)
    return "\n".join(lines[first:first + COMPILE_ERROR_LINES])[:COMPILE_ERROR_CHARS]


def _build(spec: TargetSpec, src: str, out_dir: str) -> tuple[str | None, str | None]:
    """cargo build `src` (incremental: pyo3/numpy are warm in the image). Returns (lib, error)."""
    with open(f"{CRATE_DIR}/src/lib.rs", "w") as f:
        f.write(src)
    build = subprocess.run(["cargo", "build", "--release"], capture_output=True, text=True, cwd=CRATE_DIR)
    if build.returncode != 0:
        return None, _compile_error(build.stderr)
    os.makedirs(out_dir, exist_ok=True)
    library = f"lib{spec.module_name}.so"
    return shutil.copy(f"{CRATE_DIR}/target/release/{library}", f"{out_dir}/{library}"), None


@app.function(image=rust_image, cpu=4, timeout=900)
def score_rust(spec_json: str, src: str) -> dict:
    """Swarm worker: build one candidate, then gate and benchmark it.

    Runs untrusted LLM-written code, so it is deliberately given no secrets.
    """
    import numpy as np

    from evaluate import CandidateProcess, evaluate

    spec = TargetSpec.from_json(spec_json)
    with tempfile.TemporaryDirectory() as work_dir:
        library, error = _build(spec, src, work_dir)
        if error:
            return {"passed": False, "speedup": 0.0, "error": "compile: " + error, "src": src}
        with CandidateProcess(library, spec.fn_name) as candidate:
            result = evaluate(candidate, spec.load_oracle(), np.ones(8), spec.rtol, spec.atol)
    return {**result, "src": src}


@app.function(image=rust_image, cpu=4, timeout=900)
def duel_rust(spec_json: str, champion_src: str, challenger_srcs: list[str]) -> list[float]:
    """Head to head in one container: each challenger's speed relative to the champion."""
    import numpy as np

    from evaluate import CandidateError, CandidateProcess, compare

    spec = TargetSpec.from_json(spec_json)
    gains = []
    with tempfile.TemporaryDirectory() as work_dir:
        champion_library, error = _build(spec, champion_src, f"{work_dir}/champion")
        if error:
            raise RuntimeError("champion no longer compiles: " + error)
        for index, src in enumerate(challenger_srcs):
            library, error = _build(spec, src, f"{work_dir}/{index}")
            if error:
                gains.append(0.0)
                continue
            try:
                gains.append(compare(partial(CandidateProcess, champion_library, spec.fn_name),
                                     partial(CandidateProcess, library, spec.fn_name),
                                     spec.load_oracle(), np.ones(8), spec.rtol, spec.atol))
            except CandidateError:
                gains.append(0.0)
    return gains


N_PER_ROUND = int(os.environ.get("N_PER_ROUND", "10"))
MAX_ROUNDS  = int(os.environ.get("MAX_ROUNDS", "5"))
MAX_PARALLEL_LLM_CALLS = 10
FINALISTS = 2  # fastest candidates per round that race the champion


@dataclass(frozen=True)
class Champion:
    src: str
    speedup: float = 1.0      # versus the Python reference
    is_built: bool = False    # False until a port has passed every gate


def starting_champion(spec: TargetSpec) -> Champion:
    """Score the hand-written seed, so round 1 has to beat a real port and not just Python."""
    if spec.seed_rust is None:
        return Champion(spec.seed())  # generated placeholder: shown to the LLM, never built
    result = score_rust.remote(spec.to_json(), spec.seed_rust)
    if result["speedup"] > 0:
        return Champion(spec.seed_rust, result["speedup"], is_built=True)
    print(f"  seed not usable as champion: {result.get('verdict') or result.get('error')}")
    return Champion(spec.seed_rust)


def choose_champion(spec: TargetSpec, champion: Champion,
                    results: list[dict]) -> tuple[Champion, int | None, dict[int, float]]:
    """The champion after this round, the index in `results` of the newly crowned one, and
    each finalist's gain over the old champion.

    A single timing is noisy, so it only picks the finalists; the crown is decided by
    racing them against the champion on the same machine.
    """
    from evaluate import best_challenger

    eligible = [i for i, r in enumerate(results) if r["speedup"] > 0]
    finalists = sorted(eligible, key=lambda i: results[i]["speedup"], reverse=True)[:FINALISTS]
    if not finalists:
        return champion, None, {}

    if champion.is_built:
        sources = [results[i]["src"] for i in finalists]
        try:
            gains = duel_rust.remote(spec.to_json(), champion.src, sources)
        except Exception as error:  # noqa: BLE001 — a lost duel must not lose the run
            print(f"  duel failed, keeping the champion: {error!r}")
            return champion, None, {}
        print("  head to head vs champion: " + ", ".join(f"{g:.2f}x" for g in gains))
    else:
        gains = [results[i]["speedup"] for i in finalists]  # the champion is Python itself

    raced = dict(zip(finalists, gains))
    best = best_challenger(gains)
    if best is None:
        return champion, None, raced
    winner = finalists[best]
    speedup = champion.speedup * gains[best] if champion.is_built else gains[best]
    return Champion(results[winner]["src"], speedup, is_built=True), winner, raced


def round_summary(round_n: int, champion: Champion, results: list[dict]) -> str:
    """One journal entry for the next prompt, including why a candidate failed to build."""
    correct = sum(1 for r in results if r["passed"])
    entry = f"round {round_n}: best={champion.speedup:.2f}x, {correct}/{len(results)} correct\n"
    failed = next((r["error"] for r in results if str(r.get("error")).startswith("compile:")), None)
    return entry + (f"one candidate did not build. {failed}\n" if failed else "")


def _propose(spec: TargetSpec, champion_src: str, history: str, temperature: float) -> dict:
    """One LLM rewrite, made locally so credentials never reach a container."""
    from propose import propose_rust

    try:
        return {"src": propose_rust(champion_src, history, temperature, spec), "error": None}
    except Exception as e:  # noqa: BLE001 — one failed call must not sink the round
        return {"src": "", "error": "llm: " + repr(e)}


def run_round(spec: TargetSpec, champion_src: str, history: str) -> list[dict]:
    """N parallel LLM rewrites (local), then N parallel build + score containers (Modal)."""
    from propose import MODEL

    temperatures = [0.4 + 0.5 * (i / N_PER_ROUND) for i in range(N_PER_ROUND)]
    with ThreadPoolExecutor(MAX_PARALLEL_LLM_CALLS) as pool:
        proposals = list(pool.map(lambda t: _propose(spec, champion_src, history, t), temperatures))

    spec_json = spec.to_json()
    jobs = [(spec_json, p["src"]) for p in proposals if p["src"]]
    scores = iter(list(score_rust.starmap(jobs, return_exceptions=True)) if jobs else [])

    results = []
    for proposal, temperature in zip(proposals, temperatures):
        score = next(scores) if proposal["src"] else proposal
        if not isinstance(score, dict):  # the container itself failed
            score = {"error": "worker: " + repr(score), "src": proposal["src"]}
        results.append({"passed": False, "speedup": 0.0, **score,
                        "model": MODEL, "temperature": temperature})
    return results


@app.local_entrypoint()
def evolve_rust():
    import debuglog

    spec = _load_spec()
    print(f"=== RustForge swarm target: {spec.name} ===")

    debuglog.reset()
    champion, history = starting_champion(spec), ""
    print(f"  starting champion: {champion.speedup:.0f}x")
    for round_n in range(1, MAX_ROUNDS + 1):
        results = run_round(spec, champion.src, history)

        for idx, r in enumerate(results):
            debuglog.log_attempt(round_n, idx, champion.src, r,
                                 model=r.get("model", "?"), temperature=r.get("temperature", 0.0))

        previous = champion
        champion, winner, _ = choose_champion(spec, champion, results)
        if winner is not None:
            print(f"  round {round_n} winner ({champion.speedup:.0f}x) — Rust change applied:")
            debuglog.show_change(previous.src, champion.src)
        history += round_summary(round_n, champion, results)
        debuglog.log_round(round_n, results, champion.speedup, winner is not None)
        # Saved every round, so an interrupted run keeps its best port.
        with open(os.path.join(os.path.dirname(__file__), "champion_lib.rs"), "w") as f:
            f.write(champion.src)
