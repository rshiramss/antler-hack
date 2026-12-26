# Dashboard

A static page that replays one recorded swarm run: every attempt, which ones raced, and how the
champion's Rust changed. No server and no build step.

```
open ui/index.html
```

Space plays or pauses, the arrow keys step, and clicking a dot or a log row shows that attempt's
Rust as a diff against the champion it was written from.

| File | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The page |
| `run.js` | The recorded run (written by `record_run.py`) |
| `record_run.py` | Runs the real swarm and writes `run.js` |
| `record_video.py` | Films the page into `docs/demo.mp4` and `docs/demo.gif` |

## Record a new run and video

```
uv run python ui/record_run.py                        # costs Modal and LLM credits
uv run --with playwright python ui/record_video.py    # needs Google Chrome and ffmpeg
```

`N_PER_ROUND` and `MAX_ROUNDS` set the size of the run.
