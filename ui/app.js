// Replays the run saved in run.js. The page is a pure function of `view`: which step of
// the run we are at, and which attempt (if any) the reader picked.
"use strict";

const STEP_MS = { start: 1200, writing: 1100, result: 450, decision: 2200 };
const SVG = "http://www.w3.org/2000/svg";
const KEYWORDS = /^(fn|let|mut|pub|use|mod|for|in|if|else|match|unsafe|return|as|impl|while|const|static|move|def|np)$/;

const run = window.RUSTFORGE_RUN;
const $ = (id) => document.getElementById(id);
const view = { step: 0, picked: null, timer: null, loggedStep: null };

// ── Run model ──────────────────────────────────────────────────────────────────
function buildSteps() {
  const steps = [{ kind: "start", round: 0, shown: 0 }];
  run.rounds.forEach((round, index) => {
    const number = index + 1;
    steps.push({ kind: "writing", round: number, shown: 0 });
    round.attempts.forEach((_, i) => steps.push({ kind: "result", round: number, shown: i + 1 }));
    steps.push({ kind: "decision", round: number, shown: round.attempts.length });
  });
  return steps;
}

function stateAt(step) {
  const { kind, round, shown } = steps[step];
  const decided = kind === "decision" ? round : Math.max(round - 1, 0);
  const attempts = run.rounds.slice(0, round).flatMap((r, index) =>
    r.attempts.slice(0, index + 1 < round ? r.attempts.length : shown).map((attempt, i) => {
      const seen = { ...attempt, round: index + 1, number: i + 1 };
      // Until the round is decided, a port that passed is only known to be correct.
      const passed = seen.outcome === "crowned" || seen.outcome === "correct";
      return index + 1 > decided && passed
        ? { ...seen, outcome: "correct", reason: "Waiting for the race", gain: null }
        : seen;
    }));
  const champions = [run.seed.speedup, ...run.rounds.slice(0, decided).map((r) => r.champion)];
  return { kind, round, decided, attempts, champions };
}

// The champion that an attempt in `round` was rewritten from.
function championCode(round) {
  const crowned = run.rounds.slice(0, round - 1).flatMap((r) => r.attempts)
    .filter((a) => a.outcome === "crowned");
  return crowned.length ? crowned[crowned.length - 1].code : run.seed.code;
}

// ── DOM helpers (run data is untrusted text: never parsed as HTML) ─────────────
function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function shape(tag, attributes, text) {
  const node = document.createElementNS(SVG, tag);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function highlighted(line) {
  return line.split(/(\/\/.*$|#.*$|\b\w+\b)/).map((part) => {
    if (part.startsWith("//") || part.startsWith("# ")) return element("span", { className: "comment", textContent: part });
    if (KEYWORDS.test(part)) return element("span", { className: "keyword", textContent: part });
    return part;
  });
}

const times = (value) => `${value >= 100 ? Math.round(value) : value.toFixed(value >= 10 ? 1 : 2)}×`;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const label = (outcome) => (outcome === "crowned" ? "new champion" : outcome);

// ── Summary ────────────────────────────────────────────────────────────────────
function renderSummary(state) {
  const count = (...outcomes) => state.attempts.filter((a) => outcomes.includes(a.outcome)).length;
  const best = state.champions[state.champions.length - 1];
  const hasPort = run.seed.isBuilt || count("crowned") > 0;
  const unanswered = count("no answer", "lost");
  $("speedup").textContent = times(best);
  $("claim").textContent = hasPort ? "faster than the Python original" : "no Rust port has passed yet";
  $("tally").textContent = state.attempts.length
    ? `${plural(state.attempts.length - unanswered, "port")} written, ${count("correct", "crowned")} correct, ` +
      `${count("rejected")} rejected, ${count("did not build")} did not build, ` +
      `${plural(count("crowned"), "new champion")}.` + (unanswered ? ` ${unanswered} got no result.` : "")
    : run.seed.isBuilt ? "Starting point: a hand-written Rust port of the function." : "Starting point: Python.";
}

// ── Chart ──────────────────────────────────────────────────────────────────────
function niceCeiling(value) {
  const unit = 10 ** Math.floor(Math.log10(value));
  return Math.ceil((value * 1.08) / unit) * unit;
}

function chartScales(width, height) {
  const margin = { left: 44, right: 56, top: 14, bottom: 44 };
  const columns = run.rounds.length + 1;
  const columnWidth = (width - margin.left - margin.right) / columns;
  const highest = Math.max(run.seed.speedup, ...run.rounds.flatMap((r) => [r.champion, ...r.attempts.map((a) => a.speedup)]));
  const top = niceCeiling(highest);
  const floor = height - margin.bottom;
  return {
    width, margin, top, floor, columnWidth,
    x: (round, fraction = 0.5) => margin.left + columnWidth * (round + fraction),
    y: (speedup) => floor - (speedup / top) * (floor - margin.top),
  };
}

function drawAxes(svg, scale) {
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = (scale.top / 4) * tick;
    const y = scale.y(value);
    svg.append(shape("line", { class: tick ? "grid" : "axis", x1: scale.margin.left, x2: scale.width - scale.margin.right, y1: y, y2: y }));
    svg.append(shape("text", { x: scale.margin.left - 8, y: y + 4, "text-anchor": "end" }, `${Number(value.toFixed(2))}×`));
  }
  ["start", ...run.rounds.map((_, i) => `round ${i + 1}`)].forEach((label, column) => {
    svg.append(shape("text", { x: scale.x(column), y: scale.floor + 40, "text-anchor": "middle" }, label));
  });
}

function drawChampionLine(svg, scale, champions) {
  let path = `M ${scale.x(0, 0.5)} ${scale.y(champions[0])}`;
  champions.slice(1).forEach((speedup, index) => {
    path += ` H ${scale.x(index + 1, 0.1)} V ${scale.y(speedup)}`;
  });
  const end = scale.x(champions.length - 1, 0.9);
  const latest = champions[champions.length - 1];
  svg.append(shape("path", { class: "champion", d: `${path} H ${end}` }));
  svg.append(shape("text", { class: "value", x: end + 6, y: scale.y(latest) + 4 }, times(latest)));
}

function drawAttempt(svg, scale, attempt) {
  const x = scale.x(attempt.round, 0.2 + (0.6 * (attempt.number - 0.5)) / run.perRound);
  const isOut = attempt.speedup <= 0;
  const y = isOut ? scale.floor + 15 : scale.y(attempt.speedup);
  if (isOut) {
    svg.append(shape("path", { class: "cross", d: `M ${x - 4} ${y - 4} l 8 8 m 0 -8 l -8 8` }));
  } else {
    svg.append(shape("circle", { class: `dot ${attempt.outcome}`, cx: x, cy: y, r: attempt.outcome === "crowned" ? 6 : 4.5 }));
  }
  if (isPicked(attempt)) svg.append(shape("circle", { class: "picked", cx: x, cy: y, r: 10 }));
  const hit = shape("circle", { class: "hit", cx: x, cy: y, r: 11 });
  hit.addEventListener("mouseenter", () => showTooltip(attempt, x, y));
  hit.addEventListener("mouseleave", () => { $("tooltip").hidden = true; });
  hit.addEventListener("click", () => pick(attempt));
  svg.append(hit);
}

function renderChart(state) {
  const box = $("chart");
  const { width, height } = box.getBoundingClientRect();
  const scale = chartScales(width, height);
  const svg = shape("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "Speedup of every attempt against Python, by round" });
  drawAxes(svg, scale);
  drawChampionLine(svg, scale, state.champions);
  const seedClass = run.seed.isBuilt ? "dot crowned" : "dot";
  svg.append(shape("circle", { class: seedClass, cx: scale.x(0), cy: scale.y(run.seed.speedup), r: 6 }));
  state.attempts.forEach((attempt) => drawAttempt(svg, scale, attempt));
  box.replaceChildren(svg);
}

function showTooltip(attempt, x, y) {
  const tooltip = $("tooltip");
  const measured = attempt.speedup > 0 ? `${times(attempt.speedup)} faster than Python. ` : "";
  tooltip.textContent = `Round ${attempt.round}, port ${attempt.number}: ${measured}${attempt.reason}`;
  tooltip.hidden = false;
  const left = Math.min(x + 12, $("chart").clientWidth - tooltip.offsetWidth);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${$("chart").offsetTop + y - tooltip.offsetHeight - 10}px`;
}

// ── Log ────────────────────────────────────────────────────────────────────────
const isPicked = (a) => view.picked !== null && view.picked.round === a.round && view.picked.number === a.number;

function logEntry(attempt) {
  const gain = attempt.gain === null ? "" : ` (${attempt.gain.toFixed(2)}× the champion)`;
  const entry = element("button", { type: "button", className: `entry ${attempt.outcome}` },
    element("span", { textContent: attempt.number }),
    element("span", { className: "what", textContent: label(attempt.outcome) }),
    element("span", { className: "speed", textContent: attempt.speedup > 0 ? times(attempt.speedup) : "" }),
    element("span", { className: "why", textContent: attempt.reason + gain, title: attempt.reason + gain }));
  entry.setAttribute("aria-pressed", isPicked(attempt));
  entry.addEventListener("click", () => pick(attempt));
  return entry;
}

function roundHeading(state, round) {
  const decided = round <= state.decided;
  const changed = decided && run.rounds[round - 1].attempts.some((a) => a.outcome === "crowned");
  const note = !decided ? "writing, building and checking" : changed ? "new champion" : "champion kept";
  return element("div", { className: "round" }, `Round ${round}`, element("span", { textContent: note }));
}

function renderLog(state) {
  const groups = [];
  for (let round = state.round; round >= 1; round -= 1) {
    groups.push(roundHeading(state, round), ...state.attempts.filter((a) => a.round === round).map(logEntry));
  }
  if (!groups.length) groups.push(element("p", { textContent: "Press Replay to watch the rounds." }));
  const scrolled = $("log").scrollTop;
  $("log").replaceChildren(...groups);
  $("log").scrollTop = view.step === view.loggedStep ? scrolled : 0;
  view.loggedStep = view.step;
}

// ── Source ─────────────────────────────────────────────────────────────────────
function diffLines(before, after) {
  const a = before.split("\n");
  const b = after.split("\n");
  const common = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const lines = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { lines.push(["same", a[i]]); i += 1; j += 1; }
    else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) { lines.push(["removed", a[i]]); i += 1; }
    else { lines.push(["added", b[j]]); j += 1; }
  }
  return lines;
}

// The picked attempt, else the newest champion so far, else the seed.
function shownSource(state) {
  if (view.picked) return view.picked;
  const crowned = state.attempts.filter((a) => a.outcome === "crowned");
  return crowned.length ? crowned[crowned.length - 1] : null;
}

function renderSource(state) {
  const attempt = shownSource(state);
  const code = attempt ? attempt.code : run.seed.code;
  $("sourceTitle").textContent = !attempt
    ? "Rust: the starting port"
    : `Rust: round ${attempt.round}, port ${attempt.number} (${label(attempt.outcome)})`;
  if (!code) {
    $("rust").replaceChildren("No Rust came back for this attempt.");
    return;
  }
  const lines = attempt && !$("wholeFile").checked
    ? diffLines(championCode(attempt.round), code)
    : code.split("\n").map((line) => ["same", line]);
  const signs = { added: "+", removed: "−", same: " " };
  $("rust").replaceChildren(...lines.map(([kind, text]) => {
    const line = element("span", { className: `line ${kind}` }, ...highlighted(text));
    line.dataset.sign = signs[kind];
    return line;
  }));
  // Start two lines above the first change, on a line boundary so none is cut in half.
  const shown = [...$("rust").children];
  const firstChange = shown.findIndex((line) => !line.classList.contains("same"));
  const top = shown[Math.max(firstChange - 2, 0)];
  $("rust").scrollTop = firstChange > 0 ? top.offsetTop - shown[0].offsetTop : 0;
}

// ── Playback ───────────────────────────────────────────────────────────────────
function describePosition({ kind, round, attempts }) {
  if (kind === "start") return "Before the first round";
  const total = `Round ${round} of ${run.rounds.length}`;
  if (kind === "writing") return `${total}: the model is writing`;
  if (kind === "decision") return `${total}: decided`;
  return `${total}: ${attempts.filter((a) => a.round === round).length} of ${run.rounds[round - 1].attempts.length} checked`;
}

function render() {
  const state = stateAt(view.step);
  renderSummary(state);
  renderChart(state);
  renderLog(state);
  renderSource(state);
  $("scrubber").value = view.step;
  $("position").textContent = describePosition(state);
  $("play").textContent = view.timer ? "Pause" : view.step === steps.length - 1 ? "Replay" : "Play";
}

function goTo(step) {
  view.step = Math.min(Math.max(step, 0), steps.length - 1);
  view.picked = null;
  $("tooltip").hidden = true;
  render();
}

function pause() {
  clearTimeout(view.timer);
  view.timer = null;
}

function scheduleNext() {
  view.timer = setTimeout(() => {
    goTo(view.step + 1);
    if (view.step < steps.length - 1) scheduleNext();
    else { pause(); render(); }
  }, STEP_MS[steps[view.step].kind]);
}

function togglePlay() {
  if (view.timer) { pause(); render(); return; }
  if (view.step === steps.length - 1) goTo(0);
  scheduleNext();
  render();
}

function pick(attempt) {
  pause();
  view.picked = attempt;
  render();
}

// ── Start ──────────────────────────────────────────────────────────────────────
const steps = run ? buildSteps() : [];

function start() {
  $("runMeta").textContent = `Recorded run, ${run.recorded}. Target ${run.target}, model ${run.model}.`;
  $("python").replaceChildren(...run.python.trimEnd().split("\n").flatMap((line) => [...highlighted(line), "\n"]));
  $("scrubber").max = steps.length - 1;
  $("play").addEventListener("click", togglePlay);
  $("scrubber").addEventListener("input", (event) => { pause(); goTo(Number(event.target.value)); });
  $("wholeFile").addEventListener("change", render);
  window.addEventListener("resize", render);
  document.addEventListener("keydown", (event) => {
    if (event.target.matches("input, button")) return;
    if (event.key === " ") { event.preventDefault(); togglePlay(); }
    if (event.key === "ArrowRight") { pause(); goTo(view.step + 1); }
    if (event.key === "ArrowLeft") { pause(); goTo(view.step - 1); }
  });
  goTo(steps.length - 1);
}

if (run) start();
else {
  $("empty").hidden = false;
  $("report").hidden = true;
}
