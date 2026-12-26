"""Run the real swarm once and save what happened to ui/run.js for the dashboard.

    N_PER_ROUND=6 MAX_ROUNDS=4 uv run python ui/record_run.py    # costs Modal and LLM credits

Every number and every line of Rust in the file comes from that run. The file is a script
rather than plain JSON so that index.html can load it straight from disk.
"""
import json
import os
import re
import sys
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
# app_rust imports its neighbours by bare name, as it does under `modal run`.
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "optimization"))

import app_rust  # noqa: E402
from evaluate import MIN_GAIN  # noqa: E402

OUT = os.path.join(HERE, "run.js")
MAX_REASON_CHARS = 120


def _rejection_reason(verdict: str) -> str:
    """A plain-words version of the evaluator's verdict."""
    if "modified its input" in verdict:
        return "Changed its input array"
    if "correctness FAIL" in verdict:
        return "Wrong output on a generated input"
    if "HELD-OUT REGRESSION" in verdict:
        return "Slower than Python on a larger, unseen size"
    if "SIZE REGRESSION" in verdict:
        size = re.search(r"x@(\S+) <", verdict)
        return "Slower than Python" + (f" at {int(float(size[1])):,} elements" if size else "")
    if "unstable" in verdict:
        return "Timing too noisy to trust"
    return verdict[:MAX_REASON_CHARS]


def _judge(result: dict, gain: float | None, is_winner: bool, race: str) -> tuple[str, str]:
    """(outcome, reason). `race` is "ran", "failed" (the duel never finished) or "skipped"
    (no port had passed yet, so there was no champion to race)."""
    error = str(result.get("error") or "")
    if error.startswith("worker:"):
        return "lost", "The container failed, so nothing was judged"
    if not result.get("src"):
        return "no answer", error[:MAX_REASON_CHARS]
    if error.startswith("compile:"):
        lines = error.removeprefix("compile:").strip().splitlines() or ["no compiler output"]
        return "did not build", lines[0][:MAX_REASON_CHARS]
    if float(result.get("speedup") or 0.0) <= 0:
        return "rejected", _rejection_reason(str(result.get("verdict") or error))
    if is_winner:
        return "crowned", "Fastest in the head-to-head race" if race == "ran" else "First port to beat Python"
    if race == "failed":
        return "correct", "The race did not run, so the champion was kept"
    if race == "skipped":
        return "correct", "Not taken as the first champion"
    if gain is None:
        return "correct", "Did not race: only the two fastest do"
    if gain <= 0:
        return "rejected", "Crashed or answered wrongly during the race"
    if gain >= 1 + MIN_GAIN:
        return "correct", "Raced, but another port was faster still"
    return "correct", f"Raced, but under the {1 + MIN_GAIN:.2f}× needed"


def describe_attempt(result: dict, gain: float | None, is_winner: bool, race: str = "ran") -> dict:
    """One attempt as the dashboard shows it."""
    outcome, reason = _judge(result, gain, is_winner, race)
    passed = outcome in ("crowned", "correct")
    return {
        "outcome": outcome, "reason": reason,
        "speedup": float(result.get("speedup") or 0.0) if passed else 0.0,
        "gain": gain if race == "ran" and passed else None,
        "bySize": result.get("speedup_by_size") or {}, "code": result.get("src") or "",
    }


def _save(run: dict) -> None:
    with open(OUT, "w") as f:
        f.write("window.RUSTFORGE_RUN = " + json.dumps(run, indent=1) + ";\n")


def main() -> None:
    with app_rust.app.run():
        spec = app_rust._load_spec()
        champion, history = app_rust.starting_champion(spec), ""
        from propose import MODEL

        run = {
            "target": spec.name, "model": MODEL, "recorded": date.today().isoformat(),
            "python": spec.source, "perRound": app_rust.N_PER_ROUND,
            "plannedRounds": app_rust.MAX_ROUNDS, "margin": 1 + MIN_GAIN,
            "seed": {"speedup": champion.speedup, "code": champion.src, "isBuilt": champion.is_built},
            "rounds": [],
        }
        for round_n in range(1, app_rust.MAX_ROUNDS + 1):
            results = app_rust.run_round(spec, champion.src, history)
            had_champion = champion.is_built
            champion, winner, raced = app_rust.choose_champion(spec, champion, results)
            # A duel that never finished returns no gains although ports were eligible.
            finished = raced or not any(r["speedup"] > 0 for r in results)
            race = "skipped" if not had_champion else "ran" if finished else "failed"
            history += app_rust.round_summary(round_n, champion, results)
            run["rounds"].append({
                "champion": champion.speedup,
                "attempts": [describe_attempt(r, raced.get(i), i == winner, race)
                             for i, r in enumerate(results)],
            })
            _save(run)  # after every round, so an interrupted run still shows
            print(f"round {round_n}: champion {champion.speedup:.0f}x, winner {winner}", flush=True)
    print(f"saved {OUT}")


if __name__ == "__main__":
    main()
