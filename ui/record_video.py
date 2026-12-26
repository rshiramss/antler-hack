"""Capture docs/demo.mp4 and docs/demo.gif from the dashboard replaying ui/run.js.

    uv run --with playwright python ui/record_video.py    # needs Google Chrome and ffmpeg

Drives the real page: presses Replay, keeps a screenshot of every state it passes through
for as long as the page showed it, then opens a couple of attempts.
"""
import subprocess
import tempfile
import time
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
VIEWPORT = {"width": 1280, "height": 800}
POLL_MS = 40
MP4_WIDTH = 1920
GIF_WIDTH = 1200

Frame = tuple[Path, float]  # screenshot, seconds on screen


class Camera:
    def __init__(self, page: Page, folder: Path):
        self.page = page
        self.folder = folder
        self.frames: list[Frame] = []

    def shoot(self, seconds: float) -> None:
        path = self.folder / f"{len(self.frames):04d}.png"
        self.page.screenshot(path=path)
        self.frames.append((path, seconds))

    def film_replay(self) -> None:
        self.page.click("#play")
        position, changed = None, time.monotonic()
        while True:
            now_at = self.page.input_value("#scrubber")
            if now_at != position:
                if self.frames:
                    path, _ = self.frames[-1]
                    self.frames[-1] = (path, time.monotonic() - changed)
                position, changed = now_at, time.monotonic()
                self.shoot(0.0)
            if self.page.inner_text("#play") != "Pause":
                break
            self.page.wait_for_timeout(POLL_MS)
        self.shoot(3.0)

    def film_tour(self) -> None:
        """Hover the newest champion, then read an attempt that did not win."""
        champion_entry = self.page.locator(".entry.crowned")
        if champion_entry.count():
            champion_entry.first.click()
            self.shoot(3.0)
            # Move the pointer onto the dot; the invisible hit circle above it takes the hover.
            dot = self.page.locator("#chart .dot.crowned").last.bounding_box()
            self.page.mouse.move(dot["x"] + dot["width"] / 2, dot["y"] + dot["height"] / 2)
            self.shoot(2.5)
        others = self.page.locator(".entry.rejected, .entry[class~='did']")
        target = others.first if others.count() else self.page.locator(".entry.correct").first
        target.scroll_into_view_if_needed()
        target.click()
        self.shoot(3.5)


def encode(frames: list[Frame], folder: Path) -> None:
    playlist = folder / "frames.txt"
    lines = [f"file '{path}'\nduration {seconds:.3f}" for path, seconds in frames]
    # ffmpeg ignores the last duration unless the final file is listed again.
    playlist.write_text("\n".join([*lines, f"file '{frames[-1][0]}'"]) + "\n")
    source = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(playlist)]
    subprocess.run([*source, "-vf", f"scale={MP4_WIDTH}:-2:flags=lanczos,fps=30", "-c:v", "libx264",
                    "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart",
                    str(DOCS / "demo.mp4")], check=True)
    palette = "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle"
    subprocess.run([*source, "-vf", f"fps=10,scale={GIF_WIDTH}:-1:flags=lanczos,{palette}",
                    str(DOCS / "demo.gif")], check=True)


def main() -> None:
    DOCS.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(viewport=VIEWPORT, device_scale_factor=2)
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto((ROOT / "ui" / "index.html").as_uri())
        page.evaluate("document.fonts.ready")
        camera = Camera(page, Path(folder))
        camera.film_replay()
        camera.film_tour()
        browser.close()
        if errors:
            raise RuntimeError(f"the dashboard raised: {errors}")
        encode(camera.frames, Path(folder))
    seconds = sum(duration for _, duration in camera.frames)
    print(f"{len(camera.frames)} frames, {seconds:.0f}s -> docs/demo.mp4, docs/demo.gif")


if __name__ == "__main__":
    main()
