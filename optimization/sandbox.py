"""Run one candidate in its own process, so its code cannot touch the judge.

The judge (evaluate.py) keeps the inputs, the expected outputs and the clock. The worker
only loads the candidate, calls it, and sends raw array bytes back. Nothing the worker
sends is unpickled or executed.

Messages in both directions are one JSON header line followed by the raw array bytes.

This isolates the judge's memory, not the machine: run untrusted candidates in a
container without secrets.
"""
import importlib.util
import json
import os
import select
import signal
import subprocess
import sys
import threading
import time
from contextlib import suppress
from importlib.machinery import ExtensionFileLoader

import numpy as np

REPLY_TIMEOUT_SECONDS = 300
MAX_HEADER_BYTES = 1 << 16
MAX_PAYLOAD_BYTES = 1 << 30
READ_CHUNK_BYTES = 1 << 20
OVERHEAD_SAMPLES = 20
# The candidate sees only what it needs to run; no tokens or keys from the judge.
PASSED_ENVIRONMENT = ("PATH", "HOME", "LD_LIBRARY_PATH", "RAYON_NUM_THREADS")
NUMPY_SCALARS = (np.float64, np.float32, np.int64, np.int32, np.bool_)


class CandidateError(RuntimeError):
    """The candidate failed to load, raised, crashed, hung, or sent a malformed reply."""


class _DeadlineReader:
    """Reads a pipe against a deadline, so a silent candidate cannot stall the judge."""

    def __init__(self, descriptor: int):
        self.deadline = 0.0
        self._descriptor = descriptor
        self._buffer = bytearray()

    def readline(self, limit: int) -> bytes:
        while b"\n" not in self._buffer and len(self._buffer) < limit:
            self._fill()
        end = self._buffer.find(b"\n")
        return self._take(end + 1 if end >= 0 else limit)

    def read(self, size: int) -> bytes:
        while len(self._buffer) < size:
            self._fill()
        return self._take(size)

    def _fill(self) -> None:
        remaining = max(self.deadline - time.monotonic(), 0.0)
        if not select.select([self._descriptor], [], [], remaining)[0]:
            raise CandidateError("timed out waiting for the worker")
        chunk = os.read(self._descriptor, READ_CHUNK_BYTES)
        if not chunk:
            raise CandidateError("worker died")
        self._buffer += chunk

    def _take(self, size: int) -> bytes:
        taken = bytes(self._buffer[:size])
        del self._buffer[:size]
        return taken


class CandidateProcess:
    """Judge-side handle on a candidate: `attribute` of the .py file or extension at `path`."""

    def __init__(self, path: str, attribute: str):
        env = {key: os.environ[key] for key in PASSED_ENVIRONMENT if key in os.environ}
        # Its own process group, so that anything the candidate forks dies with it.
        self._worker = subprocess.Popen(
            [sys.executable, os.path.abspath(__file__), path, attribute], env=env,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            start_new_session=True)
        self._replies = _DeadlineReader(self._worker.stdout.fileno())
        self._request_id = 0
        self._array_count = 0
        self._overhead = None

    def load(self, args: tuple) -> None:
        """Hand the worker a fresh copy of the arguments for the following runs."""
        headers, payloads = [], []
        for arg in args:
            if isinstance(arg, (np.ndarray, list, tuple)):
                array = np.asarray(arg)
                kind = "array" if isinstance(arg, np.ndarray) else "list"
                headers.append({"kind": kind, **_describe(array)})
                payloads.append(array.tobytes())
            else:
                headers.append({"kind": "scalar", "value": np.asarray(arg).item()})
        self._array_count = len(payloads)
        self._request({"op": "load", "args": headers}, payloads)

    def run(self, reps: int) -> float:
        """Call the candidate `reps` times; return the seconds measured by the judge's clock."""
        if self._overhead is None:
            self._overhead = min(self._time_run(0) for _ in range(OVERHEAD_SAMPLES))
        return max(self._time_run(reps) - self._overhead, 1e-9)

    def fetch(self) -> tuple[np.ndarray, list[np.ndarray]]:
        """The last output, and the array arguments as the candidate left them."""
        reply = self._request({"op": "fetch"})
        headers = reply.get("arrays")
        if not isinstance(headers, list) or len(headers) != 1 + self._array_count:
            raise CandidateError("malformed reply: wrong number of arrays")
        try:
            output, *arguments = [_receive_array(self._replies, header) for header in headers]
        except (KeyError, TypeError, ValueError, OverflowError, MemoryError) as error:
            raise CandidateError(f"malformed reply: {error!r}") from error
        return output, arguments

    def call(self, args: tuple) -> tuple[np.ndarray, list[np.ndarray]]:
        self.load(args)
        self.run(1)
        return self.fetch()

    def close(self) -> None:
        self._kill()
        self._worker.wait()
        with suppress(OSError):  # unsent input to a dead worker fails to flush
            self._worker.stdin.close()
        self._worker.stdout.close()

    def __enter__(self):
        return self

    def __exit__(self, *_exception):
        self.close()

    def _kill(self) -> None:
        if self._worker.returncode is None:  # once reaped, the id may belong to someone else
            with suppress(OSError):
                os.killpg(self._worker.pid, signal.SIGKILL)

    def _time_run(self, reps: int) -> float:
        started = time.perf_counter()
        self._request({"op": "run", "reps": reps})
        return time.perf_counter() - started

    def _request(self, header: dict, payloads=()) -> dict:
        self._request_id += 1
        self._replies.deadline = time.monotonic() + REPLY_TIMEOUT_SECONDS
        timer = threading.Timer(REPLY_TIMEOUT_SECONDS, self._kill)  # unblocks a stuck write
        timer.start()
        try:
            _send(self._worker.stdin, {**header, "id": self._request_id}, payloads)
            reply = json.loads(self._replies.readline(MAX_HEADER_BYTES))
        except (OSError, ValueError, RecursionError) as error:
            raise CandidateError(f"lost contact with worker: {error!r}") from error
        finally:
            timer.cancel()
        # A wrong id means something other than the worker loop wrote to the pipe.
        if not isinstance(reply, dict) or reply.get("id") != self._request_id:
            raise CandidateError("malformed reply: unexpected message")
        if "error" in reply:
            raise CandidateError(str(reply["error"])[:300])
        return reply


def _describe(array: np.ndarray) -> dict:
    return {"dtype": array.dtype.str, "shape": list(array.shape)}


def _send(stream, header: dict, payloads=()) -> None:
    stream.write(json.dumps(header).encode() + b"\n")
    for payload in payloads:
        stream.write(payload)
    stream.flush()


def _receive_array(stream, header: dict) -> np.ndarray:
    dtype = np.dtype(header["dtype"])
    size = dtype.itemsize * int(np.prod(header["shape"], dtype=np.int64))
    if dtype.hasobject or not 0 <= size <= MAX_PAYLOAD_BYTES:
        raise ValueError(f"refusing array of dtype {dtype} and {size} bytes")
    return np.frombuffer(bytearray(stream.read(size)), dtype=dtype).reshape(header["shape"])


# ── Worker side ─────────────────────────────────────────────────────────────────
def _load_candidate(path: str, attribute: str):
    name = os.path.basename(path).split(".")[0].removeprefix("lib")
    loader = None if path.endswith(".py") else ExtensionFileLoader(name, path)
    spec = importlib.util.spec_from_file_location(name, path, loader=loader)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return getattr(module, attribute)


def _receive_argument(stream, header: dict):
    if header["kind"] == "scalar":
        return header["value"]
    array = _receive_array(stream, header)
    return array if header["kind"] == "array" else array.tolist()


def _is_concrete(output) -> bool:
    """Whether the result is finished data, not an object that computes when converted."""
    if type(output) is np.ndarray:
        return output.dtype.kind in "biuf"
    if type(output) is list:
        return all(type(value) is float or _is_concrete(value) for value in output)
    return type(output) in (float, int, bool, *NUMPY_SCALARS)


def _serve(path: str, attribute: str) -> None:
    requests = sys.stdin.buffer
    # Keep a private copy of stdout for replies, then point stdout at stderr so that
    # anything the candidate prints cannot corrupt them.
    replies = os.fdopen(os.dup(1), "wb")
    os.dup2(2, 1)
    candidate, arguments, output = None, [], None
    for line in iter(requests.readline, b""):
        request = json.loads(line)
        reply = {"id": request["id"]}
        try:
            payloads = []
            if request["op"] == "load":
                arguments = [_receive_argument(requests, header) for header in request["args"]]
                candidate = candidate or _load_candidate(path, attribute)
                output = None
            elif request["op"] == "run":
                for _ in range(request["reps"]):
                    output = candidate(*arguments)
                if request["reps"] and not _is_concrete(output):
                    raise TypeError(f"returned {type(output).__name__}, not an array or numbers")
            else:
                arrays = [np.asarray(output, dtype=np.float64)]
                arrays += [np.asarray(arg) for arg in arguments if isinstance(arg, (np.ndarray, list))]
                reply["arrays"] = [_describe(a) for a in arrays]
                payloads = [a.tobytes() for a in arrays]
            _send(replies, reply, payloads)
        except BaseException as error:  # noqa: BLE001 — a Rust panic is not an Exception
            _send(replies, {"id": request["id"], "error": repr(error)})


if __name__ == "__main__":
    _serve(*sys.argv[1:3])
