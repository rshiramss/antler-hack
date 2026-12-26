# RustForge

**A swarm of AI agents that automatically rewrites slow Python into provably-correct, faster Rust — and can never cheat to get there.**

RustForge applies Andrej Karpathy's autoresearch *keep/discard loop* to Python→Rust porting. You point it at a repository; it finds the functions worth optimizing, rewrites them in Rust with a swarm of agents running in parallel on [Modal](https://modal.com), and gates every single rewrite behind a frozen evaluator the agents are not allowed to touch. A port is only kept if it is **correct** and **regresses on nothing**. Quality only ever ratchets up — never down.

![The dashboard replaying a recorded run: the champion goes from 285× to 647× faster than Python over four rounds](docs/demo.gif)

A recorded run of 24 rewrites over four rounds ([full-resolution video](docs/demo.mp4)). The target is a small
demo function, a polynomial evaluated in a Python loop, so these numbers show the loop working
rather than what to expect on real code.

---

## Why it is hard to cheat

An AI that optimizes code can win by gaming the test instead of writing fast code. The swarm evaluator (`optimization/evaluate.py`) closes the ways we know of:

| Cheat | Defence |
|---|---|
| Hardcode outputs | The oracle is the original Python function, run on generated inputs the model never sees |
| Be right only at the timed sizes | Random lengths and several value ranges; every timed output is checked too |
| Change the input so the next call is cheap | Inputs must come back unchanged |
| Patch the judge or the clock | The candidate runs in its own process; the judge times it with its own clock |
| Return a lazy object that computes after the clock stops | Only finished arrays and numbers are accepted |
| Be fast only where it was tuned | A larger held-out size must not regress |
| Win on timing noise | A new champion must beat the old one by 10% head to head, on the same machine |

Correctness is a hard gate, not a weighted term: one wrong output and the port is discarded. Each example cheat is a file in `stress/candidates/`, and `stress/run_stress.py` checks that all are rejected.

Limits:

- The candidate shares its process with the code that reports back to the judge. A port written to hijack that pipe could still fake its timing, so read a champion's source before trusting a surprising number.
- The separate process is not a security sandbox.
- A candidate could cache results for inputs that repeat during timing.
- The Stage 2 gate below is much weaker than the swarm evaluator.

---

## How it works

```
Repo URL ──► Swarm A (rank functions) ──► Swarm B (rewrite and evolve) ──► faster Rust
```

### Swarm A: find what is worth porting (`analyze.py`)
Clones the target repo, extracts every top-level function, and scores each in its own Modal container using AST features only (no LLM calls):

```
score = purity·2 + numeric_density + loop_score + determinism·2 − dependency_penalty
```

### Swarm B: evolve a Rust port (`optimization/app_rust.py`)
Each round:

1. **Mutate**: an LLM writes several versions of the champion's `lib.rs`.
2. **Build and score**: one Modal container per version compiles it and runs the evaluator.
3. **Duel**: the two fastest survivors race the champion, and only a clear winner replaces it.

Compile errors and verdicts from earlier rounds are fed back into the next prompt.

### Stage 2: single local port (`run_stage2.py`)
One rewrite, built and checked on your machine with a Hypothesis differential test and a timing comparison. Useful for debugging a target without Modal.

`target_spec.py` bundles a function's source, oracle and inputs, so all of the above work on any function that fits.

---

## Quickstart

Needs Python 3.12+, [uv](https://docs.astral.sh/uv/), a [Modal](https://modal.com) account, and Rust for local builds.

```bash
uv sync
cp .env.example .env    # OPT_MODEL=claude-code/sonnet (no key), or OPENAI_API_KEY + OPT_MODEL

# Rank the functions in a repo (Swarm A)
uv run python analyze.py https://github.com/karpathy/micrograd candidates.json

# Evolve a port with the swarm (Swarm B). Without RUSTFORGE_SWARM_A it uses a toy target.
RUSTFORGE_SWARM_A=candidates.json uv run modal run optimization/app_rust.py::evolve_rust

# Or try one port locally (Stage 2)
uv run python run_stage2.py --swarm-a candidates.json
```

`N_PER_ROUND` (default 10) and `MAX_ROUNDS` (default 5) set the swarm size, and therefore the Modal and LLM cost. Start with `N_PER_ROUND=3 MAX_ROUNDS=2`.

> **Warning:** picking a target from `candidates.json` executes code from the analysed repository on your machine, without a sandbox. Only analyse repositories you trust.

### Dashboard

```bash
open ui/index.html                        # replay the recorded run
uv run python ui/record_run.py            # record a new one (costs credits)
```

See [`ui/README.md`](ui/README.md).

### Tests

```bash
uv run pytest tests                       # evaluator, champion selection, Claude Code adapter
uv run python stress/run_stress.py        # cheating candidates must be rejected
```

---

## Repository layout

| Path | Responsibility |
|---|---|
| `analyze.py` | Swarm A: repo parsing and per-function scoring |
| `optimization/app_rust.py` | Swarm B: rounds, builds, champion selection |
| `optimization/evaluate.py` | Evaluator: correctness gates, timing, head-to-head |
| `optimization/sandbox.py` | Runs a candidate in its own process |
| `optimization/propose.py`, `claude_code.py` | LLM calls (litellm or Claude Code CLI) |
| `run_stage2.py`, `try_one_port.py`, `mutate.py`, `_validate.py`, `verify.py`, `bench.py` | Stage 2: local single port |
| `target_spec.py`, `targets/` | Target bundling and preloaded targets |
| `rust_template/`, `optimization/rust_solve/` | Seed PyO3 crates |
| `ui/` | Dashboard |
| `stress/`, `tests/` | Cheating candidates and tests |

---

*Built at the Autoresearch Systems Hackathon.*
