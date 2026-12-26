import os
import subprocess
import sys
import textwrap
from functools import partial

import numpy as np
import pytest

ROOT = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, os.path.join(ROOT, "optimization"))
import app_rust
import evaluate
import sandbox
from sandbox import CandidateError, CandidateProcess


def reference(x):
    out = np.empty_like(x)
    for i in range(x.shape[0]):
        out[i] = 2.0 * x[i] + 1.0
    return out


@pytest.fixture(autouse=True)
def small_sizes(monkeypatch):
    monkeypatch.setattr(evaluate, "SIZES", (100, 1000, 10_000))
    monkeypatch.setattr(evaluate, "HELDOUT_SIZE", 20_000)


@pytest.fixture
def candidate(tmp_path):
    processes = []

    def make(body):
        path = tmp_path / f"candidate{len(processes)}.py"
        path.write_text("import numpy as np\n" + textwrap.dedent(body))
        processes.append(CandidateProcess(str(path), "solve"))
        return processes[-1]

    yield make
    for process in processes:
        process.close()


def score(process):
    return evaluate.evaluate(process, reference=reference, sample_input=np.ones(8))


FAST = """
def solve(x):
    return 2.0 * x + 1.0
"""

SLOW = """
def solve(x):
    for _ in range(20):
        y = 2.0 * x + 1.0
    return y
"""


def test_keeps_an_honest_faster_port(candidate):
    result = score(candidate(FAST))

    assert result["passed"] and result["speedup"] > 1.0, result["verdict"]


def test_printing_does_not_break_the_protocol(candidate):
    result = score(candidate("""
    import os
    def solve(x):
        print("noise")
        os.write(1, b"raw noise")
        return 2.0 * x + 1.0
    """))

    assert result["passed"], result["verdict"]


@pytest.mark.parametrize("body", ["def solve(x):\n    raise ValueError('boom')",
                                  "import os\ndef solve(x):\n    os._exit(3)",
                                  "this is not python"])
def test_reports_a_crashing_candidate_instead_of_raising(candidate, body):
    result = score(candidate(body))

    assert not result["passed"] and result["speedup"] == 0.0
    assert "crash" in result["verdict"]


def test_head_to_head_gain_tells_faster_from_identical(tmp_path):
    slow, fast = tmp_path / "slow.py", tmp_path / "fast.py"
    slow.write_text(SLOW)
    fast.write_text(FAST)
    start_slow, start_fast = (partial(CandidateProcess, str(path), "solve") for path in (slow, fast))

    faster = evaluate.compare(start_slow, start_fast, reference, np.ones(8))
    identical = evaluate.compare(start_fast, start_fast, reference, np.ones(8))

    assert faster > 2.0
    assert evaluate.best_challenger([identical]) is None


def test_rejects_a_forged_reply_instead_of_raising(candidate):
    result = score(candidate("""
    import os
    def solve(x):
        os.write(3, b"{}\\n")
        return 2.0 * x + 1.0
    """))

    assert result["speedup"] == 0.0 and "malformed reply" in result["verdict"], result["verdict"]


@pytest.mark.parametrize("body", [
    "import os, time\ndef solve(x):\n    time.sleep(60)",
    "import os, time\ndef solve(x):\n    if os.fork():\n        os._exit(0)\n    time.sleep(60)",
])
def test_times_out_a_candidate_that_never_answers(candidate, monkeypatch, body):
    monkeypatch.setattr(sandbox, "REPLY_TIMEOUT_SECONDS", 2)

    result = score(candidate(body))

    assert result["speedup"] == 0.0 and "timed out" in result["verdict"], result["verdict"]


def test_head_to_head_refuses_a_fast_wrong_answer(tmp_path):
    honest, junk = tmp_path / "honest.py", tmp_path / "junk.py"
    honest.write_text(FAST)
    junk.write_text("def solve(x):\n    return x")
    start_honest, start_junk = (partial(CandidateProcess, str(path), "solve") for path in (honest, junk))

    with pytest.raises(CandidateError, match="correctness FAIL"):
        evaluate.compare(start_honest, start_junk, reference, np.ones(8))


def test_a_failed_duel_keeps_the_champion(monkeypatch):
    class LostDuel:
        def remote(self, *_args):
            raise TimeoutError("container gone")

    monkeypatch.setattr(app_rust, "duel_rust", LostDuel())
    champion = app_rust.Champion("old", 2.0, is_built=True)
    results = [{"speedup": 9.0, "src": "new"}]

    kept, winner, raced = app_rust.choose_champion(app_rust._demo_spec(), champion, results)

    assert (kept, winner, raced) == (champion, None, {})


def test_best_challenger_needs_a_clear_win():
    assert evaluate.best_challenger([1.01, 0.9]) is None
    assert evaluate.best_challenger([1.3, 1.8, 0.5]) == 1
    assert evaluate.best_challenger([]) is None


def test_attack_suite_passes():
    run = subprocess.run([sys.executable, os.path.join(ROOT, "stress", "run_stress.py")],
                         capture_output=True, text=True)

    assert run.returncode == 0, run.stdout[-3000:]
