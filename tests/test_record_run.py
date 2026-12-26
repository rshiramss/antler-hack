import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "ui"))
import record_run


def result(**fields):
    return {"src": "fn solve() {}", "speedup": 0.0, "error": None, "verdict": "", **fields}


@pytest.mark.parametrize("fields, gain, is_winner, outcome, reason", [
    ({"speedup": 5.0}, 1.9, True, "crowned", "Fastest"),
    ({"speedup": 5.0}, 1.6, False, "correct", "another port"),
    ({"speedup": 5.0}, 1.0, False, "correct", "under the"),
    ({"speedup": 5.0}, None, False, "correct", "Did not race"),
    ({"src": "", "error": "llm: timeout"}, None, False, "no answer", "timeout"),
    ({"error": "compile: error[E0308]: mismatched types\n  --> src"}, None, False,
     "did not build", "E0308"),
    ({"verdict": "correctness FAIL (max abs error 2e+02) -> discarded"}, None, False,
     "rejected", "Wrong output"),
    ({"verdict": "geomean 14x but 0.26x@1e+02 < floor 0.85 -> SIZE REGRESSION -> discarded"},
     None, False, "rejected", "at 100 elements"),
])
def test_describes_each_outcome_in_plain_words(fields, gain, is_winner, outcome, reason):
    attempt = record_run.describe_attempt(result(**fields), gain, is_winner)

    assert attempt["outcome"] == outcome
    assert reason in attempt["reason"]


@pytest.mark.parametrize("fields, gain, race, outcome, reason", [
    ({"speedup": 5.0}, None, "failed", "correct", "race did not run"),
    ({"speedup": 5.0}, 5.0, "skipped", "correct", "first champion"),
    ({"speedup": 5.0}, 0.0, "ran", "rejected", "during the race"),
    ({"error": "worker: Timeout()"}, None, "ran", "lost", "nothing was judged"),
    ({"error": "compile: "}, None, "ran", "did not build", "no compiler output"),
])
def test_does_not_invent_a_result_for_an_untidy_run(fields, gain, race, outcome, reason):
    attempt = record_run.describe_attempt(result(**fields), gain, False, race)

    assert attempt["outcome"] == outcome
    assert reason in attempt["reason"]
