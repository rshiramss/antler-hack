# propose.py  —  the mutation operator: an LLM that rewrites a Rust port (lib.rs).
import os
import re

from dotenv import load_dotenv
from litellm import completion

load_dotenv(override=True)                       # .env is authoritative (beats stale shell vars)

# litellm expects OPENAI_API_KEY; some .env files use OPENAI_KEY. Bridge it.
if os.environ.get("OPENAI_KEY") and not os.environ.get("OPENAI_API_KEY"):
    os.environ["OPENAI_API_KEY"] = os.environ["OPENAI_KEY"]

# Any litellm model id, or claude-code[/sonnet] for your local Claude Code login (see claude_code.py).
MODEL = os.environ.get("OPT_MODEL", "gpt-5.5")

_PROGRAM_RUST_PATH = os.path.join(os.path.dirname(__file__), "program_rust.md")


def _supports_temperature(model: str) -> bool:
    """Reasoning-family models (gpt-5.x, o-series) only allow the default temperature."""
    m = model.lower()
    return not (m.startswith("gpt-5") or re.match(r"^o\d", m))


def _complete(messages, temperature: float) -> str:
    """Call the model, sending temperature only to models that support it.
    Keeps a fallback in case an unanticipated model also locks temperature."""
    if MODEL == "claude-code" or MODEL.startswith("claude-code/"):
        import claude_code                       # lazy: local-only, not shipped to containers
        system, user = (m["content"] for m in messages)
        return claude_code.complete(MODEL, system, user)
    kwargs = {"model": MODEL, "messages": messages}
    if _supports_temperature(MODEL):
        kwargs["temperature"] = temperature
    try:
        resp = completion(**kwargs)
    except Exception as e:
        if "temperature" in str(e).lower():          # safety net for unanticipated locked models
            kwargs.pop("temperature", None)
            resp = completion(**kwargs)
        else:
            raise
    return resp.choices[0].message.content


def _fill_program_rust(spec) -> str:
    """Fill the program_rust.md template from a TargetSpec.

    Replaces the <<...>> sentinels (the file is full of Rust braces, so a sentinel
    replace is used rather than str.format). Removes the old hardcoded x*x+1 / rust_solve
    coupling — the reference, module/fn names, signature, and tolerances all come from
    the spec.
    """
    with open(_PROGRAM_RUST_PATH) as f:
        template = f.read()
    ref_source = (spec.source or "").strip() or "(no source provided; follow the description)"
    return (
        template
        .replace("<<REFERENCE_DESC>>", spec.description.strip())
        .replace("<<REFERENCE_SOURCE>>", ref_source)
        .replace("<<MODULE>>", spec.module_name)
        .replace("<<FN>>", spec.fn_name)
        .replace("<<SIGNATURE>>", spec.rust_signature)
        .replace("<<RTOL>>", repr(spec.rtol))
        .replace("<<ATOL>>", repr(spec.atol))
    )


def propose_rust(champion_src: str, history: str, temperature: float = 0.7, spec=None) -> str:
    """Ask the LLM to rewrite lib.rs faster while staying correct. Returns Rust source.

    The system prompt is built from `spec` (a TargetSpec) so the swarm can port any
    target, not just the hardcoded x*x+1 toy. `spec` is required by the spec-driven
    app_rust.py entrypoint.
    """
    if spec is None:
        raise ValueError("propose_rust requires a TargetSpec (build one from the target / Swarm A)")
    program = _fill_program_rust(spec)
    messages = [
        {"role": "system", "content": program},
        {"role": "user", "content": (
            f"Current champion lib.rs:\n```rust\n{champion_src}\n```\n\n"
            f"Journal of past attempts (most recent last):\n{history or '(none yet)'}\n\n"
            "Propose ONE change that makes it faster while keeping it numerically "
            "identical. Return the COMPLETE lib.rs as a single ```rust block."
        )},
    ]
    return _extract_rust(_complete(messages, temperature))


def _extract_rust(text: str) -> str:
    """Pull the rust source out of the model's ```rust ...``` block."""
    m = re.search(r"```(?:rust)?\s*(.*?)```", text, re.DOTALL)
    return (m.group(1) if m else text).strip()
