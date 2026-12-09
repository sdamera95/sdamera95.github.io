// The violating initial trajectory of the manipulator at H = 10 s (paper 1,
// Section V-B, Fig. 5) beside its rendering: the exact predicate values over
// time, and the weight per sample of the until conjunct clear U[7.22, 8.22]
// pick under the sound log-sum-exp and sparsemax at ε = 0.2, computed here
// with ops.js from the recorded clear and pick. Video frame k is sample 2k.

import { h, s, uid, fmt, clamp, lin, path, load } from "../../common/js/base.js";
import { until } from "./ops.js";

const MEDIA = new URL("../media/", import.meta.url);
const FPS = 25, STRIDE = 2, FRAMES = 250;
const EPS = 0.2; // worst-case error per node, paper 1, Table II
const ZONE = 0.2, GOAL = 0.05; // zone radius and pick tolerance (m), paper 1, Section V-B
const ETA = 0.01 * GOAL; // smoothing length of the norms, one percent of the smallest threshold, paper 1, Section V-B
const WAIT = 287; // samples in the wait at H = 10 s, which ends as the pick window closes, paper 1, Section V-B

// The leaves the smoothed measures read (paper 1, Section V-B): the length is
// √(|x|² + η²) in a margin "threshold minus length" and √(|x|² + η²) − η in
// one "length minus threshold". The exact value gives the length back.
const smoothClear = (c) => { const L = ZONE * (1 + c); return (Math.hypot(L, ETA) - ETA - ZONE) / ZONE; };
const smoothPick = (p) => { const L = GOAL * (1 - p); return (GOAL - Math.hypot(L, ETA)) / GOAL; };

// ------------------------------------------------------------------
// drawing geometry, in viewBox units

const VW = 560, X0 = 58, X1 = 522;
const PY0 = 18, PY1 = 116; // predicate plot, values −0.6 to 1.5 as in paper 1, Fig. 5
const STRIP = 24, SY = [124, 152]; // tops of the two weight strips
const AXIS = 182, VH = 198;
const W_LO = 1e-5, W_HI = 0.2; // log scale of the weight strips

const SERIES = [
  { key: "clear", width: 1.8, ink: true },
  { key: "pick", dash: "4 2" },
  { key: "hand", dash: "1 2" },
  { key: "sep", dash: "6 2 1.5 2" },
  { key: "slow_or_speed" },
];

export function mount(root) {
  load("manipulator-run.json", import.meta.url)
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, d) {
  const n = d.clear.length, hs = d.h, last = n - 1;
  const [a, b] = d.pick_window;

  // ------------------------------------------------------------------
  // the until conjunct at t = 0: exact on the exact leaves, the smoothed
  // measures on the smooth-norm leaves

  const cs = d.clear.map(smoothClear), ps = d.pick.map(smoothPick);
  const res = {
    exact: until(d.clear, d.pick, 0, a, b, { name: "exact" }),
    plain: until(cs, ps, 0, a, b, { name: "lse-plain", eps: EPS }),
    lse: until(cs, ps, 0, a, b, { name: "lse", eps: EPS }),
    q: until(cs, ps, 0, a, b, { name: "sparsemax", eps: EPS }),
  };
  // the samples inside the zone up to the last witness, counted on the leaf the measures read
  const inside = cs.map((c, t) => c < 0 && t <= b);
  const weightInside = (u) => u.wPhi.reduce((acc, w, t) => acc + (inside[t] ? w : 0), 0);
  const perSample = (u) => u.wPhi.map((w, t) => w + u.wPsi[t]);
  const in0 = inside.indexOf(true), in1 = inside.lastIndexOf(true);
  const hold = b - WAIT + 1;
  let deepest = 0;
  for (let t = 1; t <= b; t++) if (d.clear[t] < d.clear[deepest]) deepest = t;

  // ------------------------------------------------------------------
  // elements

  let tick = deepest;

  const video = h("video", { muted: true, playsinline: true, preload: "auto", width: 1280, height: 640,
    "aria-label": "The violating initial trajectory: the manipulator, the person and the zone over 10 s." });
  video.muted = true;
  const vbox = h("div", { class: "sm-manipulator-monitor-video" }, video);

  const play = h("button", { class: "rx-btn", type: "button", onclick: () => toggle() });
  const scrub = h("input", { type: "range", min: 0, max: last, step: 1, value: tick, "aria-label": "Time in the trajectory", oninput: () => setTick(+scrub.value) });
  const now = h("span", {}), clearNow = h("span", {});
  const sw = (k) => h("span", { class: `sm-manipulator-monitor-sw sm-manipulator-monitor-sw-${k}`, "aria-hidden": "true" });
  const row = (k, name, value) => [h("span", {}, k ? sw(k) : "", name), h("span", { text: value })];
  const signed = (x) => `${x > 0 ? "+" : ""}${fmt(x, 3)}`;
  const readout = h("div", { class: "rx-readout sm-manipulator-monitor-readout" },
    h("div", {}, now, h("span", { class: "rx-dim", text: " · clear " }), clearNow),
    h("div", { class: "rx-dim sm-manipulator-monitor-head", text: "clear U[7.22, 8.22] pick" }),
    h("div", { class: "sm-manipulator-monitor-grid" },
      row("e", "exact", signed(res.exact.value)),
      row("p", "plain LSE", signed(res.plain.value)),
      row("l", "sound LSE", signed(res.lse.value)),
      row("q", "sparsemax", signed(res.q.value))),
    h("div", { class: "rx-dim sm-manipulator-monitor-head", text: "weight inside the zone" }),
    h("div", { class: "sm-manipulator-monitor-grid" },
      row("l", "sound LSE", fmt(weightInside(res.lse), 3)),
      row("q", "sparsemax", fmt(weightInside(res.q), 3))));

  const side = h("div", { class: "sm-manipulator-monitor-side" }, h("div", { class: "rx-controls" }, play, scrub), readout);
  const svg = s("svg", { viewBox: `0 0 ${VW} ${VH}`, role: "img", class: "sm-manipulator-monitor-plot" });
  root.append(h("div", { class: "sm-manipulator-monitor-top" }, vbox, side), svg);

  // ------------------------------------------------------------------
  // the drawing, once

  const x = lin(0, last, X0, X1);
  const y = lin(-0.6, 1.5, PY1, PY0);
  const dx = x(1) - x(0);
  const ly = (top) => (w) => top + STRIP - ((Math.log10(w) - Math.log10(W_LO)) / (Math.log10(W_HI) - Math.log10(W_LO))) * STRIP;
  const text = (tx, ty, str, klass, anchor) => s("text", { x: tx, y: ty, "text-anchor": anchor || "start", "dominant-baseline": "central", class: klass || "rx-mute rx-small", text: str });
  const g = [];

  // One filled outline per run of samples above the floor, a step of one
  // sample width per value, so that neighbouring samples join without seams.
  const bars = (w, base, wy) => {
    let out = "", open = false;
    w.forEach((v, t) => {
      const l = (x(t) - dx / 2).toFixed(2), r = (x(t) + dx / 2).toFixed(2);
      if (v > W_LO) {
        out += `${open ? "" : `M${l} ${base}`}V${wy(Math.min(v, W_HI)).toFixed(2)}H${r}`;
        open = true;
      } else if (open) { out += `V${base}Z`; open = false; }
    });
    return open ? `${out}V${base}Z` : out;
  };

  // spans, as paper 1, Fig. 5 draws them
  const spans = [
    [in0 - 0.5, in1 + 0.5, "in zone", "sm-shade-strong"],
    [hold, a, "wait", "sm-shade"],
    [a, b, "pick window", "sm-shade-strong"],
    [d.handover_window[0], last, "handover", "sm-shade"],
  ];
  for (const [t0, t1, label, klass] of spans) {
    g.push(s("rect", { x: x(t0), y: PY0, width: x(t1) - x(t0), height: SY[1] + STRIP - PY0, class: klass }),
      text((x(t0) + x(t1)) / 2, 6, label, "rx-ink rx-small", "middle"));
  }

  // predicate values
  const clip = uid("sm-mm-clip");
  g.push(s("clipPath", { id: clip }, s("rect", { x: X0, y: PY0, width: X1 - X0, height: PY1 - PY0 })));
  for (const v of [-0.5, 0, 0.5, 1, 1.5]) {
    g.push(text(X0 - 5, y(v), fmt(v, v % 1 ? 1 : 0), "rx-mute rx-small", "end"));
    if (v !== 0) g.push(s("line", { x1: X0, x2: X1, y1: y(v), y2: y(v), class: "rx-s-line", "stroke-width": 0.6 }));
  }
  g.push(s("line", { x1: X0, x2: X1, y1: y(0), y2: y(0), class: "rx-s-mute", "stroke-width": 0.8 }));
  const lines = s("g", { "clip-path": `url(#${clip})` });
  for (const { key, width, ink, dash } of SERIES) {
    lines.append(s("path", { d: path(d[key].map((v, t) => [x(t), y(v)])), class: `rx-none ${ink ? "rx-s-ink" : "rx-s-mute"}`,
      "stroke-width": width || 1, "stroke-dasharray": dash || null, "stroke-linejoin": "round" }));
  }
  g.push(lines);
  const sepMin = Math.min(...d.sep);
  g.push(text(X1 + 5, y(d.clear[last]), "clear", "rx-ink rx-label"),
    text(X1 + 5, y(d.hand[last]), "hand"),
    text(x(62), y(-0.35), "pick", "rx-mute rx-small", "end"),
    text(x(150), y(1.0) - 7, "slow ∨ speed"),
    text(x(150), y(sepMin) + 7, `sep ≥ ${fmt(sepMin, 3)}`),
    s("text", { transform: `translate(10 ${(PY0 + PY1) / 2}) rotate(-90)`, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-mute rx-small", text: "exact predicate value" }));

  // weight per sample of the until conjunct
  for (const [i, key, klass, name] of [[0, "lse", "l", "sound LSE"], [1, "q", "q", "sparsemax"]]) {
    const top = SY[i], wy = ly(top), w = perSample(res[key]);
    for (const v of [0.1, 0.001]) {
      g.push(s("line", { x1: X0, x2: X1, y1: wy(v), y2: wy(v), class: "rx-s-line", "stroke-width": 0.6 }),
        text(X1 + 5, wy(v), fmt(v, v < 0.01 ? 3 : 1)));
    }
    g.push(s("line", { x1: X0, x2: X1, y1: top + STRIP, y2: top + STRIP, class: "rx-s-mute", "stroke-width": 0.6 }),
      s("path", { d: bars(w, top + STRIP, wy), class: `sm-${klass}` }),
      text(X0 - 5, top + STRIP / 2, name, "rx-ink rx-small", "end"));
  }
  g.push(text(x(100), SY[1] + STRIP / 2, "weight per sample, log scale"));

  // time axis
  g.push(s("line", { x1: X0, x2: X1, y1: AXIS, y2: AXIS, class: "rx-s-mute", "stroke-width": 0.8 }));
  for (let q = 0; q <= 10; q++) {
    const tx = x(q / hs);
    g.push(s("line", { x1: tx, x2: tx, y1: AXIS, y2: AXIS + 3, class: "rx-s-mute", "stroke-width": 0.8 }), text(tx, AXIS + 10, q < 10 ? String(q) : "10 s", "rx-mute rx-small", "middle"));
  }

  const cursor = s("g", { "pointer-events": "none" },
    s("path", { d: `M-4 ${PY0 - 5} h8 l-4 5 z`, class: "rx-accent" }),
    s("line", { x1: 0, x2: 0, y1: PY0 - 1, y2: AXIS, class: "rx-s-accent", "stroke-width": 1.2 }));
  svg.append(...g, cursor);
  svg.setAttribute("aria-label", `Exact predicate values of the violating initial trajectory over 10 s: clear, pick, hand, the smallest sep and the smallest slow ∨ speed, `
    + `with the spans in zone, wait, pick window and handover. Below, the weight per sample of clear U[7.22, 8.22] pick at ε = 0.2 on a log scale: `
    + `the sound LSE places ${fmt(weightInside(res.lse), 3)} on the samples inside the zone and sparsemax ${fmt(weightInside(res.q), 3)}. A cursor marks the current sample.`);

  function paintTick() {
    cursor.setAttribute("transform", `translate(${x(tick).toFixed(2)} 0)`);
    scrub.value = tick;
    scrub.setAttribute("aria-valuetext", `${fmt(tick * hs, 2)} s`);
    now.textContent = `${fmt(tick * hs, 2)} s`;
    clearNow.textContent = fmt(d.clear[tick], 3);
  }

  // Pointer on the drawing moves the cursor; a mouse can drag it. A touch
  // moves it with a tap, so that a swipe still scrolls the page.
  const pick = (e) => {
    const r = svg.getBoundingClientRect(), vx = ((e.clientX - r.left) / r.width) * VW;
    if (vx >= X0 - 4 && vx <= X1 + 4) setTick(clamp(Math.round((vx - X0) / dx), 0, last));
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    pick(e);
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) pick(e); });
  svg.addEventListener("lostpointercapture", () => { dragging = false; });
  svg.addEventListener("click", (e) => { if (e.pointerType !== "mouse") pick(e); });

  // ------------------------------------------------------------------
  // playback: the video's clock while there is a video, else 25 frames a
  // second. Playback starts when the reader asks for it, never by itself,
  // and pauses while the figure is off screen.

  let want = false, onScreen = false, media = true, following = false, timer = null, tries = 0, reloading = false;
  const lastFrameTick = STRIDE * (FRAMES - 1);
  const frameOf = (t) => Math.min(Math.floor(t / STRIDE), FRAMES - 1);
  const frameTime = (t) => (frameOf(t) + 0.5) / FPS;
  const videoFrame = () => clamp(Math.floor(video.currentTime * FPS + 1e-3), 0, FRAMES - 1);

  const step = () => {
    if (tick >= last) { want = false; sync(); } else setTick(Math.min(last, tick + STRIDE));
  };
  new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; sync(); }).observe(root);

  function paint() {
    play.textContent = want ? "Pause" : "Play";
    play.setAttribute("aria-label", `${want ? "Pause" : "Play"} the trajectory`);
  }

  function sync() {
    const ticking = want && onScreen && !media;
    if (ticking && timer === null) timer = setInterval(step, 1000 / FPS);
    if (!ticking && timer !== null) { clearInterval(timer); timer = null; }
    if (media && want && onScreen && video.paused) video.play().catch(() => { want = false; paint(); });
    if (media && !(want && onScreen) && !video.paused) video.pause();
    paint();
  }

  function toggle() {
    if (!want && tick >= (media ? lastFrameTick : last)) setTick(0);
    want = !want;
    sync();
  }

  function setTick(t, seek = true) {
    tick = t;
    if (seek && media && video.readyState >= 1) video.currentTime = frameTime(t);
    paintTick();
  }

  // The video drives the cursor while it plays; a tick taken from the video
  // does not seek the video again.
  // Before its metadata arrives the video's clock reads 0 and says nothing.
  const fromVideo = () => {
    if (video.readyState < 1) return;
    const t = STRIDE * videoFrame();
    if (t !== tick) setTick(t, false);
  };
  const follow = () => {
    if (!media || video.paused) { following = false; return; }
    fromVideo();
    requestAnimationFrame(follow);
  };
  video.addEventListener("loadedmetadata", () => {
    video.currentTime = frameTime(tick);
    if (reloading) { reloading = false; sync(); }
  });
  video.addEventListener("play", () => { if (!following) { following = true; follow(); } });
  // A seek lands on the frame of the reader's sample, odd samples included;
  // a seek that lands on another frame moves the cursor there.
  video.addEventListener("seeked", () => { if (media && video.paused && frameOf(tick) !== videoFrame()) fromVideo(); });
  // the clock moves on a little after the last animation frame, so read it once more on pause
  video.addEventListener("pause", () => {
    if (media && !reloading) fromVideo();
    if (want && onScreen && !reloading) { want = false; sync(); }
  });
  video.addEventListener("ended", () => { want = false; sync(); });
  // A server that drops a range request leaves the video in a network error;
  // load it again a few times at the same tick before giving the video up.
  video.addEventListener("error", () => {
    if (!media) return;
    if (video.error && video.error.code === 2 && tries < 3) {
      tries++;
      reloading = true;
      video.load();
      return;
    }
    media = false;
    reloading = false;
    vbox.hidden = true;
    video.removeAttribute("src");
    video.removeAttribute("poster");
    video.load();
    sync();
  });
  video.addEventListener("click", () => toggle());

  video.poster = new URL("panda-violating-poster.jpg", MEDIA).href;
  video.src = new URL("panda-violating.mp4", MEDIA).href;
  paintTick();
  sync();
}
