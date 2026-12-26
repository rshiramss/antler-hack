"""Use the local Claude Code CLI as the mutation LLM (no API key; uses your `claude` login).

Select it with OPT_MODEL=claude-code (the CLI's default model) or, for example,
OPT_MODEL=claude-code/sonnet. The CLI is only logged in on your own machine, so this
cannot be called from inside a Modal container.
"""
import json
import os
import subprocess
import tempfile

PREFIX = "claude-code"
TIMEOUT_SECONDS = 300


def is_claude_code(model: str) -> bool:
    return model == PREFIX or model.startswith(PREFIX + "/")


def complete(model: str, system: str, user: str) -> str:
    """Return Claude's reply text. Raises RuntimeError if the CLI is missing or fails."""
    # No tools, settings, or MCP servers, and an empty working directory: the model must
    # not be able to read the frozen evaluator it is being judged by.
    command = [
        "claude", "-p", "--output-format", "json", "--no-session-persistence",
        "--tools", "", "--setting-sources", "", "--strict-mcp-config",
        "--system-prompt", system,
    ]
    _, _, cli_model = model.partition("/")
    if cli_model:
        command += ["--model", cli_model]

    # CLAUDECODE marks a nested session; drop it so this also works from inside Claude Code.
    env = {k: v for k, v in os.environ.items() if k != "CLAUDECODE"}
    with tempfile.TemporaryDirectory() as empty_dir:
        try:
            proc = subprocess.run(command, input=user, cwd=empty_dir, env=env,
                                  capture_output=True, text=True, timeout=TIMEOUT_SECONDS)
        except FileNotFoundError as e:
            raise RuntimeError("`claude` CLI not found; install Claude Code and log in "
                               "(it is not available inside Modal containers)") from e
        except subprocess.TimeoutExpired as e:
            raise RuntimeError(f"claude CLI timed out after {TIMEOUT_SECONDS}s") from e

    try:
        reply = json.loads(proc.stdout)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"claude CLI failed: {(proc.stderr or proc.stdout)[:300]}") from e
    if proc.returncode != 0 or reply.get("is_error"):
        raise RuntimeError(f"claude CLI error: {str(reply.get('result'))[:300]}")
    return reply["result"]
