import json
import os
import subprocess
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "optimization"))
import claude_code


def _fake_cli(monkeypatch, reply, returncode=0):
    calls = []

    def run(command, **kwargs):
        calls.append((command, kwargs))
        return subprocess.CompletedProcess(command, returncode, stdout=reply, stderr="")

    monkeypatch.setattr(claude_code.subprocess, "run", run)
    return calls


def test_recognizes_only_claude_code_models():
    assert claude_code.is_claude_code("claude-code")
    assert claude_code.is_claude_code("claude-code/sonnet")
    assert not claude_code.is_claude_code("gpt-5.5")


def test_returns_reply_with_tools_disabled_and_model_passed(monkeypatch):
    calls = _fake_cli(monkeypatch, json.dumps({"is_error": False, "result": "code"}))

    assert claude_code.complete("claude-code/sonnet", "sys", "user") == "code"

    command, kwargs = calls[0]
    assert command[command.index("--tools") + 1] == ""
    assert command[command.index("--model") + 1] == "sonnet"
    assert kwargs["input"] == "user"


@pytest.mark.parametrize("reply", ["not json", json.dumps({"is_error": True, "result": "limit"})])
def test_raises_on_cli_failure(monkeypatch, reply):
    _fake_cli(monkeypatch, reply, returncode=1)
    with pytest.raises(RuntimeError):
        claude_code.complete("claude-code", "sys", "user")
