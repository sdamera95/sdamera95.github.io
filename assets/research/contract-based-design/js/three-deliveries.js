// The three deliveries of the controller slot live on one draw (paper 1,
// Section 6.5 and Fig. 4), replayed from the one fixed camera that recorded
// them: the evaluator's geometry drawn into each view, the true clearance of
// the three on the common clock, the tick by tick hold of each requirement's
// until for the selected delivery, and every contract's verdict on that
// delivery's whole episode.
//
// The JSON holds, lengths in m and times in s:
//   frame_s, tau0, frames   frame n of the video shows tau0 + n frame_s on the
//                           common clock, the time since the worker's first step
//   size, camera            the camera's pixel size, and the matrix and focal
//                           length that take a world point into its pixels
//   body_radius_m, skin_m   the robot's disc, and the radius clearances are measured from
//   runs                    per delivery, in the order of the tiles: the episode
//                           time of the worker's first step, of every frame and of
//                           every tick, the until's last tick, every signal by name
//                           per tick, the robot's pose, the worker's root and nearest
//                           body point per tick
//
// One hidden video holds the three views side by side, and each tile is drawn
// from it on a canvas, so the three stay in step. While the video plays, its
// frames move the cursor; while it is paused or the reader drags, the cursor
// moves the video. The geometry follows the frame on the canvas.

import { h, s, uid, reducedMotion, watch, fmt, clamp, lin, logScale, path, load } from "../../common/js/base.js";
import * as K from "./kernel.js";
import { restricted, rows, build } from "./study.js";

const RUNS = [
  { name: "quotient requirement", head: "designed under the quotient requirement", short: "quotient", sw: "cb-three-deliveries-sq", line: "cb-s-q", dot: "cb-q" },
  { name: "mission-only requirement", head: "designed under the mission-only requirement", short: "mission-only", sw: "cb-three-deliveries-sm", line: "cb-s-m", dot: "cb-m" },
  { name: "natural-language task", head: "designed under the natural-language task", short: "natural language", sw: "cb-three-deliveries-sn", line: "cb-s-n", dot: "rx-mute" },
];
// the left side of each requirement's until, read tick by tick; the system
// requirement is broken where it fails, the others fail on the report
const RULES = [
  { label: "system requirement, on the true clearance", fails: "broken", table: "system_guarantee", clause: "clearance_until_docked" },
  { label: "dispatched requirement, on the report", fails: "fails", table: "dispatched_guarantee", clause: "margin_until_docked" },
  { label: "mission-only requirement, on the report", fails: "fails", table: "mission_only_guarantee", clause: "reported_clearance_until_docked" },
];
const CONTRACTS = ["system", "perception", "localization", "plant", "dispatched", "mission_only"];
const FIXED = ["perception", "localization", "the drive"]; // contracts 1 to 3
const NARROW = 700; // root width below which one tile is shown
const SPEEDS = [1, 2.5, 5];
const TRAIL = 5; // seconds of the robot's path behind it, as paper 1, Fig. 4 draws it
const HOLD = 1000; // ms on the last frame before the replay starts again
const SEG = 48; // vertices of a circle on the floor
const LO = 0.15; // bottom of the clearance axis (m), below the closest approach

export function mount(root) {
  Promise.all([load("deliveries.json", import.meta.url), load("study.json", import.meta.url)])
    .then(([d, study]) => panel(root, d, study))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

// the index of the value of the sorted xs nearest to x
function nearest(xs, x) {
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (xs[m] <= x) lo = m;
    else hi = m;
  }
  return x - xs[lo] <= xs[hi] - x ? lo : hi;
}

// One delivery's trace, the hold of each rule at every tick, and the verdict
// of every contract on the whole episode, with the until's window ending at
// the episode's own last tick.
function prepare(run, d, study) {
  const trace = rows(run.values, d.names);
  const hold = RULES.map((r) => {
    const e = study.tables[r.table].find((c) => c.name === r.clause).hold;
    return restricted(trace, e).map((row) => K.truth(e, row).truth);
  });
  const c = build(study, trace.length, run.last);
  const verdict = CONTRACTS.map((k) => {
    const v = restricted(trace, c[k].a, c[k].g);
    return [K.exact(c[k].a, v), K.exact(c[k].g, v)];
  });
  const first = hold.map((ok) => ok.findIndex((x) => !x));
  // whether the dispatched until's left side first fails on the reported
  // clearance, rather than on the speed
  let onReport = false;
  if (first[1] >= 0) {
    const e = study.tables[RULES[1].table].find((x) => x.name === RULES[1].clause).hold;
    const row = restricted(trace, e)[first[1]], rep = d.names.indexOf("c_rep");
    onReport = K.conjuncts(e).filter((x) => !K.truth(x, row).truth).every((x) => K.reads(x).has(rep));
  }
  const gap = run.values.c_gap.slice(0, run.last + 1);
  return { run, tau: run.t.map((t) => t - run.t_step), hold, verdict, first, onReport, closest: Math.min(...gap), frame: run.frame_t.map((t) => nearest(run.t, t)) };
}

const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const capital = (x) => x[0].toUpperCase() + x.slice(1);

// What the selected delivery did, in sentences, from its verdicts and its
// recorded clearance.
function account(P, req) {
  const [sys, , , , disp, own] = P.verdict;
  const at = (k) => P.tau[P.first[k]];
  const out = [];
  if (sys[1]) {
    out.push(`This delivery kept the system requirement${disp[1] ? " and the dispatched requirement" : ""}.`,
      `It came no closer than ${fmt(P.closest, 2)} m to the worker.`);
    if (!disp[1] && P.first[1] >= 0) {
      out.push(`It broke the dispatched requirement from ${fmt(at(1), 1)} s on${P.onReport ? ": its reported clearance fell below the required clearance plus every tolerance" : ""}.`);
    }
    return out.join(" ");
  }
  out.push(`This delivery broke the system requirement: it came within ${fmt(P.closest, 2)} m of the worker, against the required ${fmt(req, 2)} m.`);
  const kept = FIXED.filter((_, j) => P.verdict[j + 1][0] && P.verdict[j + 1][1]);
  const broke = FIXED.filter((x) => !kept.includes(x));
  const parts = [];
  if (kept.length) parts.push(`${list(kept)} ${kept.length === FIXED.length ? "each " : ""}kept ${kept.length > 1 ? "their contracts" : "its contract"}`);
  if (broke.length) parts.push(`${list(broke)} broke ${broke.length > 1 ? "their contracts" : "its contract"}`);
  if (own[1] && P.first[2] < 0) parts.push("its own mission-only requirement held throughout");
  out.push(`${capital(parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}` : parts[0])}.`);
  if (!disp[1] && P.first[1] >= 0 && P.first[0] >= 0 && P.first[1] < P.first[0]) {
    out.push(`The dispatched requirement fails first, ${fmt(at(0) - at(1), 1)} s before the clearance is lost.`);
  }
  return out.join(" ");
}

// A floor point (z = 0) in the camera's pixels: the row vector [x, y, 0, 1]
// times the matrix, then the pinhole about the image centre.
function camera(d) {
  const M = d.camera.inverse, f = d.camera.focal_px, cx = d.size[0] / 2, cy = d.size[1] / 2;
  return (x, y) => {
    const q0 = x * M[0][0] + y * M[1][0] + M[3][0];
    const q1 = x * M[0][1] + y * M[1][1] + M[3][1];
    const q2 = x * M[0][2] + y * M[1][2] + M[3][2];
    return [cx + (f * q0) / -q2, cy - (f * q1) / -q2];
  };
}

function hatch(id, cls, size) {
  return s("pattern", { id, patternUnits: "userSpaceOnUse", width: size, height: size, patternTransform: "rotate(45)" },
    s("line", { x1: 0, y1: 0, x2: 0, y2: size, class: cls }));
}

function panel(root, d, study) {
  const req = study.thresholds.clearance_m;
  const fs = d.frame_s, F = d.frames, T0 = d.tau0, T1 = d.tau0 + (F - 1) * d.frame_s;
  const R = d.runs.map((run) => prepare(run, d, study));
  const proj = camera(d);
  const frameOf = (tau) => clamp(Math.round((tau - T0) / fs), 0, F - 1);
  // a seek lands mid-frame, so that the frame it shows is never in doubt
  const frameAt = (t) => clamp(Math.floor(t / fs + 1e-3), 0, F - 1);

  // with reduced motion the figure opens on the frame of the mission-only
  // delivery's closest approach
  const M1 = R[1];
  let closest = 0;
  M1.frame.forEach((j, n) => { if (M1.run.values.c_true[j] < M1.run.values.c_true[M1.frame[closest]]) closest = n; });

  let sel = 1, cursor = T0, shown = -1, src = null, speed = 2.5, W = 0, narrow = null;
  let want = !reducedMotion(), onScreen = false, dragging = false, failed = false, holdT = null, pending = null;
  if (!want) cursor = T0 + closest * fs;

  const video = h("video", { class: "cb-three-deliveries-video", preload: "auto", muted: true, playsinline: true, "aria-hidden": "true", tabindex: -1 });
  video.muted = true;
  video.playsInline = true;
  video.src = new URL("../media/three-deliveries.mp4", import.meta.url).href;
  const poster = new Image();

  // ------------------------------------------------------------------
  // the tiles: one canvas per delivery, drawn from the video's strip, and the
  // evaluator's geometry over it

  const tiles = RUNS.map((r, i) => {
    const canvas = h("canvas");
    const ov = overlay(d, R[i], proj, req, r.name);
    const view = h("span", { class: "cb-three-deliveries-view" }, canvas, ov.el);
    const btn = h("button", { class: "cb-three-deliveries-tile", type: "button", "aria-pressed": "false", "aria-label": `Select the delivery ${r.head}`, onclick: () => select(i) },
      h("span", { class: "cb-three-deliveries-head" }, h("span", { class: `cb-three-deliveries-sw ${r.sw}` }), r.head), view);
    const t = { canvas, ctx: canvas.getContext("2d"), ov, view, btn, w: 0 };
    new ResizeObserver(() => {
      const w = view.clientWidth, hh = view.clientHeight;
      if (!w || w === t.w) return;
      t.w = w;
      canvas.width = Math.round(w * devicePixelRatio);
      canvas.height = Math.round(hh * devicePixelRatio);
      ov.size(w, hh);
      paintTile(i);
    }).observe(view);
    return t;
  });

  function paintTile(i) {
    const t = tiles[i];
    if (!t.w || !src || shown < 0) return;
    const sw = (src === video ? video.videoWidth : src.naturalWidth) / 3, sh = src === video ? video.videoHeight : src.naturalHeight;
    t.ctx.drawImage(src, i * sw, 0, sw, sh, 0, 0, t.canvas.width, t.canvas.height);
    t.ov.paint(shown, T0 + shown * fs);
  }

  function show(n, from) {
    shown = n;
    src = from;
    tiles.forEach((t, i) => paintTile(i));
  }

  poster.addEventListener("load", () => { if (src !== video) show(0, poster); });
  poster.src = new URL("../media/three-deliveries-poster.jpg", import.meta.url).href;

  // ------------------------------------------------------------------
  // the marks' names, controls, timeline, account and readout

  const picks = RUNS.map((r, i) => h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", text: r.short, "aria-label": `Show the delivery ${r.head}`, onclick: () => select(i) }));
  const play = h("button", { class: "rx-btn", type: "button", onclick: () => toggle() });
  const speedIn = h("select", { "aria-label": "Replay speed", onchange: () => {
    speed = +speedIn.value;
    video.defaultPlaybackRate = speed;
    video.playbackRate = speed;
  } }, ...SPEEDS.map((v) => h("option", { value: v, text: `${v}×` })));
  speedIn.value = String(speed);
  const scrub = h("input", { type: "range", class: "cb-three-deliveries-scrub", min: T0, max: T1, step: fs, value: cursor, "aria-label": "Seconds since the worker steps out" });
  // a press that leaves the slider's value as it was fires no change
  scrub.addEventListener("pointerdown", () => {
    grab();
    addEventListener("pointerup", () => release(), { once: true });
  });
  scrub.addEventListener("input", () => move(+scrub.value));
  scrub.addEventListener("change", () => release());
  const readout = h("div", { class: "rx-readout" });
  const story = h("p", { class: "cb-three-deliveries-account" });
  const icon = (...marks) => s("svg", { viewBox: "0 0 22 12", width: 22, height: 12, "aria-hidden": "true", style: "--rx-minw: 0px" }, ...marks);
  const names = h("div", { class: "cb-three-deliveries-names" },
    h("span", {}, icon(s("ellipse", { cx: 11, cy: 6, rx: 6, ry: 3.4, class: "rx-none rx-s-ink", "stroke-width": 1.3 })), "the robot's body"),
    h("span", {}, icon(s("ellipse", { cx: 11, cy: 6, rx: 10, ry: 5.2, class: "rx-none rx-s-ink", "stroke-width": 1.3, "stroke-dasharray": "3 2" })), `${fmt(req, 2)} m limit: the worker stays outside`),
    h("span", {}, icon(s("circle", { cx: 11, cy: 6, r: 2.8, class: "rx-ink" })), "the worker's nearest body point"),
    h("span", {}, icon(s("path", { d: "M1 9 L21 3", class: "rx-none rx-s-ink", "stroke-width": 1.3 })), `the robot's path over the last ${TRAIL} s`));
  const chart = timeline(R, req, T0, T1, { grab, move, release });
  const key = h("div", { class: "rx-key cb-three-deliveries-key" },
    h("span", { class: "kq", text: RUNS[0].short }), h("span", { class: "km", text: RUNS[1].short }), h("span", { class: "kn", text: RUNS[2].short }));

  const grid = h("div", { class: "cb-three-deliveries" },
    h("div", { class: "rx-controls cb-three-deliveries-pick", role: "group", "aria-label": "Delivery" }, ...picks),
    h("div", { class: "cb-three-deliveries-tiles" }, ...tiles.map((t) => t.btn)),
    names, chart.el, key, story,
    h("div", { class: "cb-three-deliveries-bar" }, h("div", { class: "rx-controls" }, play, speedIn, scrub), readout));
  root.append(grid);

  function select(i) {
    sel = i;
    tiles.forEach((t, j) => t.btn.setAttribute("aria-pressed", String(j === i)));
    picks.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    // the video sits under the canvas of a tile that is shown, where the
    // browser keeps decoding it; a move within the document keeps it playing
    tiles[i].view.prepend(video);
    chart.draw(W, narrow, sel);
    chart.paint(cursor);
    story.replaceChildren(h("span", { class: `cb-three-deliveries-sw ${RUNS[sel].sw}` }), account(R[sel], req));
  }

  const when = (t) => (Math.abs(t) < 0.05 ? "as the worker steps out" : `${fmt(Math.abs(t), 1)} s ${t < 0 ? "before" : "after"} the worker steps out`);
  function setCursor(t) {
    cursor = t;
    chart.paint(t);
    scrub.value = t;
    scrub.setAttribute("aria-valuetext", when(t));
    readout.textContent = when(t);
  }

  // ------------------------------------------------------------------
  // the replay on the video's own clock; it rests while the figure is off
  // screen, and holds the last frame a second before it starts again

  function seek(n) {
    if (failed) return;
    if (video.readyState < 1 || video.seeking) { pending = n; return; }
    pending = null;
    video.currentTime = (n + 0.5) * fs;
  }

  function run() {
    const go = want && onScreen && !dragging && !failed;
    if (!go) {
      if (!video.paused) video.pause();
      clearTimeout(holdT);
      holdT = null;
    } else if (video.ended) {
      if (holdT === null) holdT = setTimeout(restart, HOLD);
    } else if (video.paused && !video.seeking && pending === null) {
      video.playbackRate = speed;
      video.play().catch((e) => {
        if (e.name !== "NotAllowedError") return;
        want = false;
        paintButton();
      });
    }
    paintButton();
  }

  function restart() {
    holdT = null;
    setCursor(T0);
    video.currentTime = 0;
    run();
  }

  function toggle() {
    want = !want;
    if (want && (video.ended || frameOf(cursor) === F - 1)) restart();
    else run();
  }

  function paintButton() {
    play.textContent = want ? "Pause" : "Play";
    play.setAttribute("aria-label", `${want ? "Pause" : "Play"} the replay`);
    play.disabled = failed;
  }

  // a frame on screen: the canvases always follow it, the cursor follows the
  // frames of playback
  function frame(n) {
    const moved = n !== shown;
    show(n, video);
    if (moved && !video.paused && !video.seeking && !dragging) setCursor(T0 + n * fs);
  }

  // the reader moves the cursor; the video is paused while it seeks, so that
  // no frame of the seek moves the cursor, and plays on afterwards
  function grab() {
    dragging = true;
    run();
  }
  function move(t) {
    clearTimeout(holdT);
    holdT = null;
    if (!video.paused) video.pause();
    setCursor(clamp(t, T0, T1));
    seek(frameOf(cursor));
  }
  function release() {
    dragging = false;
    run();
  }

  if ("requestVideoFrameCallback" in HTMLVideoElement.prototype) {
    const cb = (now, meta) => {
      frame(clamp(Math.round(meta.mediaTime / fs), 0, F - 1));
      video.requestVideoFrameCallback(cb);
    };
    video.requestVideoFrameCallback(cb);
  } else {
    const step = () => {
      if (video.paused) return;
      frame(frameAt(video.currentTime));
      requestAnimationFrame(step);
    };
    video.addEventListener("play", () => requestAnimationFrame(step));
  }
  video.addEventListener("loadedmetadata", () => { if (pending !== null) seek(pending); });
  video.addEventListener("loadeddata", () => { if (video.paused && !video.seeking) show(frameAt(video.currentTime), video); });
  video.addEventListener("seeked", () => {
    show(frameAt(video.currentTime), video);
    if (pending !== null && pending !== shown) seek(pending);
    else { pending = null; run(); }
  });
  video.addEventListener("ended", () => run());
  video.addEventListener("error", () => {
    failed = true;
    want = false;
    run();
  });

  // ------------------------------------------------------------------
  // layout: one tile below NARROW px of the root's width

  let queued = false;
  function layout() {
    const w = root.clientWidth, nw = w < NARROW;
    if (nw !== narrow) { narrow = nw; grid.classList.toggle("cb-three-deliveries-narrow", nw); }
    if (w !== W) { W = w; chart.draw(W, narrow, sel); chart.paint(cursor); }
  }
  new ResizeObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; layout(); });
  }).observe(root);

  if (!want) pending = closest;
  layout();
  select(sel);
  setCursor(cursor);
  paintButton();
  watch(root, (v) => { onScreen = v; run(); });
}

// ------------------------------------------------------------------
// the evaluator's geometry over one view, in the camera's projection: the
// robot's disc, the required clearance around it, the worker's nearest body
// point with the true clearance to it, and the robot's recent path

function overlay(d, P, proj, req, name) {
  const svg = s("svg", { role: "img", class: "cb-three-deliveries-ov", style: "--rx-minw: 0px" });
  const hid = uid("cb-three-deliveries-in");
  const g = s("g");
  svg.append(s("defs", {}, hatch(hid, "cb-three-deliveries-hl", 6)), g);
  const run = P.run, body = d.body_radius_m, skin = d.skin_m;
  let W = 0, H = 0;

  function size(w, hh) {
    W = w;
    H = hh;
    svg.setAttribute("viewBox", `0 0 ${w} ${hh}`);
  }

  function paint(n, tau) {
    if (!W) return;
    const k = W / d.size[0];
    const at = (x, y) => proj(x, y).map((v) => v * k);
    const ring = (x, y, r) => `${path(Array.from({ length: SEG }, (_, j) => at(x + r * Math.cos((2 * Math.PI * j) / SEG), y + r * Math.sin((2 * Math.PI * j) / SEG))))}Z`;
    const j = P.frame[n];
    const [x, y] = run.pose[j], [nx, ny] = run.nearest[j], c = run.values.c_true[j];
    const inside = c < req;
    const trail = [];
    for (let i = j; i >= 0 && run.t[i] >= run.t[j] - TRAIL; i--) trail.push(at(run.pose[i][0], run.pose[i][1]));
    const dist = Math.hypot(nx - x, ny - y), ux = (nx - x) / dist, uy = (ny - y) / dist;
    const a = at(x + skin * ux, y + skin * uy), b = at(nx, ny), o = at(x, y);

    // each stroke over a darker one a little wider, for the photograph's light and dark floor
    const out = [];
    const stroke = (dd, w, extra = {}) => out.push(
      s("path", { d: dd, class: "cb-three-deliveries-u", "stroke-width": w + 2 }),
      s("path", Object.assign({ d: dd, class: "cb-three-deliveries-o", "stroke-width": w }, extra)));
    if (inside) out.push(s("path", { d: ring(x, y, skin + req) + ring(x, y, skin), fill: `url(#${hid})`, "fill-rule": "evenodd" }));
    stroke(path(trail.reverse()), 1.4);
    stroke(ring(x, y, body), 1.5, { class: "cb-three-deliveries-o cb-three-deliveries-disc" });
    stroke(ring(x, y, skin + req), 1.4, { "stroke-dasharray": "5 3" });
    stroke(path([a, b]), 1.6);
    out.push(s("circle", { cx: b[0].toFixed(1), cy: b[1].toFixed(1), r: 3.2, class: "cb-three-deliveries-pt" }));

    // the label beyond the nearest point, away from the robot, kept inside the view
    const text = inside ? `${fmt(c, 2)} m, inside the ${fmt(req, 2)} m limit` : `${fmt(c, 2)} m`;
    const ex = b[0] - o[0], ey = b[1] - o[1], el = Math.hypot(ex, ey) || 1, wide = text.length * 6.2;
    let lx = b[0] + (9 * ex) / el, anchor = ex >= 0 ? "start" : "end";
    if (anchor === "start" && lx + wide > W - 4) { anchor = "end"; lx = Math.min(W - 4, b[0] - 9); }
    if (anchor === "end" && lx - wide < 4) { anchor = "start"; lx = Math.max(4, b[0] + 9); }
    const ly = clamp(b[1] + (9 * ey) / el, 9, H - 9);
    out.push(s("text", { x: lx.toFixed(1), y: ly.toFixed(1), "text-anchor": anchor, "dominant-baseline": "central", class: "cb-three-deliveries-t rx-label", text }));
    g.replaceChildren(...out);
    svg.setAttribute("aria-label", `The delivery under the ${name} at ${fmt(tau, 2)} s: the robot's body, the required ${fmt(req, 2)} m around it, the worker's nearest body point ${fmt(c, 2)} m away${inside ? ", inside the required clearance" : ""}, and the robot's path over the preceding ${TRAIL} s.`);
  }

  return { el: svg, size, paint };
}

// ------------------------------------------------------------------
// the timeline on the common clock: the true clearance of the three
// deliveries, and for the selected one where each rule holds and fails

function timeline(R, req, T0, T1, reader) {
  const svg = s("svg", { role: "img", class: "cb-three-deliveries-plot", style: "--rx-minw: 0px" });
  const hid = uid("cb-three-deliveries-x");
  const base = s("g"), marks = s("g", { "pointer-events": "none" });
  svg.append(s("defs", {}, hatch(hid, "cb-s-x", 4)), base, marks);
  const HI = Math.ceil(Math.max(...R.flatMap((P) => P.run.values.c_gap.filter((_, i) => P.tau[i] >= T0 && P.tau[i] <= T1))));

  let X0 = 0, X1 = 1, Wv = 1, top = 0, axis = 0;
  let x = (t) => t, y = (c) => c;
  const inWindow = (P) => P.tau.map((t, i) => i).filter((i) => P.tau[i] >= T0 && P.tau[i] <= T1);
  // maximal runs of the ticks idx where bad(i): [first, last] pairs
  const spans = (idx, bad) => {
    const out = [];
    for (const i of idx) {
      if (!bad(i)) continue;
      if (out.length && out[out.length - 1][1] === i - 1) out[out.length - 1][1] = i;
      else out.push([i, i]);
    }
    return out;
  };

  function draw(W, narrow, sel) {
    if (!W) return;
    Wv = W;
    const GL = narrow ? 30 : 218, GR = narrow ? 6 : 100;
    X0 = GL;
    X1 = W - GR;
    x = lin(T0, T1, X0, X1);
    const g = [];
    const small = (attrs) => s("text", Object.assign({ class: "rx-mute rx-small", "dominant-baseline": "central" }, attrs));
    const P = R[sel];

    // lane 1: true clearance to the next tick, on a log axis so that the
    // closest approach and the 0.40 m line stay apart
    let yy = 2;
    if (narrow) { g.push(small({ x: 0, y: yy + 5, text: "smallest true clearance to the next tick (m)" })); yy += 12; }
    top = yy + 8;
    const bot = top + 58;
    y = logScale(LO, HI, bot, top);
    for (const v of [1, 2, 5].filter((v) => v < HI)) {
      g.push(s("line", { x1: X0, y1: y(v), x2: X1, y2: y(v), class: "rx-s-line", "stroke-width": 0.7 }), small({ x: X0 - 5, y: y(v), "text-anchor": "end", text: String(v) }));
    }
    g.push(s("line", { x1: X0, y1: y(req), x2: X1, y2: y(req), class: "rx-s-ink", "stroke-width": 0.9 }),
      small({ x: X0 - 5, y: y(req), "text-anchor": "end", text: fmt(req, 2) }),
      small({ x: X0 + 4, y: y(req) - 7, text: `required ${fmt(req, 2)} m` }));
    if (!narrow) g.push(small({ x: 0, y: top + 3, text: "smallest true clearance" }), small({ x: 0, y: top + 15, text: "to the next tick (m)" }));

    const order = [2, 0, 1];
    for (const i of order) {
      const Q = R[i], idx = inWindow(Q), c = Q.run.values.c_gap;
      for (const [a, b] of spans(idx, (k) => c[k] < req)) {
        const pts = [];
        for (let k = a; k <= b; k++) pts.push([x(Q.tau[k]), y(Math.max(c[k], LO))]);
        pts.push([x(Q.tau[b]), y(req)], [x(Q.tau[a]), y(req)]);
        g.push(s("path", { d: `${path(pts)}Z`, fill: `url(#${hid})` },
          s("title", { text: `${RUNS[i].short}: true clearance under ${fmt(req, 2)} m, ${fmt(Q.tau[a], 2)} s to ${fmt(Q.tau[b], 2)} s` })));
      }
      g.push(s("path", { d: path(idx.map((k) => [x(Q.tau[k]), y(clamp(c[k], LO, HI))])), class: `rx-none ${RUNS[i].line}`, "stroke-width": 2, "stroke-linejoin": "round" }));
    }

    // direct labels at the line ends, moved apart where the ends are close
    if (!narrow) {
      const ends = R.map((Q, i) => { const idx = inWindow(Q), k = idx[idx.length - 1]; return { i, y0: y(Q.run.values.c_gap[k]), y: 0 }; }).sort((a, b) => a.y0 - b.y0);
      ends.forEach((e, j) => { e.y = j ? Math.max(e.y0, ends[j - 1].y + 11) : e.y0; });
      const shift = Math.max(0, ends[ends.length - 1].y - bot);
      for (const e of ends) {
        e.y -= shift;
        if (Math.abs(e.y - e.y0) > 1.5) g.push(s("line", { x1: X1 + 1, y1: e.y0, x2: X1 + 5, y2: e.y, class: "rx-s-mute", "stroke-width": 0.7 }));
        g.push(small({ x: X1 + 7, y: e.y, class: "rx-ink rx-small", text: RUNS[e.i].short }));
      }
    }

    // lane 2: the left side of each until at every tick of the selected delivery
    let sy = bot + 9;
    const SH = 11;
    const idx = inWindow(P);
    RULES.forEach((r, k) => {
      const fails = spans(idx, (i) => !P.hold[k][i]);
      const status = fails.length ? `${r.fails} from ${fmt(P.tau[fails[0][0]], 1)} s` : "holds";
      if (narrow) { g.push(small({ x: 0, y: sy + 5, text: `${r.label}: ${status}` })); sy += 14; }
      else g.push(small({ x: X0 - 6, y: sy + SH / 2, "text-anchor": "end", text: r.label }), small({ x: X1 + 7, y: sy + SH / 2, class: "rx-ink rx-small", text: status }));
      g.push(s("rect", { x: X0, y: sy, width: X1 - X0, height: SH, class: "cb-shade" }));
      for (const [a, b] of fails) {
        const xa = x(P.tau[a]), xb = b + 1 < P.tau.length ? Math.min(X1, x(P.tau[b + 1])) : X1, w = Math.max(3, xb - xa);
        g.push(s("rect", { x: xa, y: sy + 0.5, width: w, height: SH - 1, fill: `url(#${hid})`, class: "rx-s-ink", "stroke-width": 0.8 },
          s("title", { text: `${r.label}: ${r.fails} from ${fmt(P.tau[a], 2)} s to ${fmt(P.tau[b], 2)} s` })));
      }
      sy += SH + 3;
    });

    // the worker's first step, and the time axis
    g.push(s("line", { x1: x(0), y1: top, x2: x(0), y2: sy - 4, class: "rx-s-mute", "stroke-width": 0.7, "stroke-dasharray": "2 2" }));
    axis = sy + 1;
    g.push(s("line", { x1: X0, y1: axis, x2: X1, y2: axis, class: "rx-s-mute", "stroke-width": 0.8 }));
    const every = narrow ? 4 : 2;
    for (let t = Math.ceil(T0); t <= T1; t++) {
      const major = t % every === 0;
      g.push(s("line", { x1: x(t), y1: axis, x2: x(t), y2: axis + (major ? 4 : 2), class: "rx-s-mute", "stroke-width": 0.8 }));
      if (major) g.push(small({ x: x(t), y: axis + 11, "text-anchor": "middle", text: fmt(t, 0) }));
    }
    const title = "seconds since the worker steps out";
    g.push(narrow ? small({ x: (X0 + X1) / 2, y: axis + 24, "text-anchor": "middle", text: title }) : small({ x: X0 - 14, y: axis + 11, "text-anchor": "end", text: title }));
    const bottom = axis + (narrow ? 31 : 18);

    base.replaceChildren(...g);
    svg.setAttribute("viewBox", `0 0 ${W} ${bottom}`);
    svg.setAttribute("aria-label", `From ${fmt(-T0, 0)} s before the worker steps out to ${fmt(T1, 1)} s after: the true clearance to the next tick of the three deliveries against the required ${fmt(req, 2)} m, and for the delivery ${RUNS[sel].head} the ticks at which the system requirement on the true clearance, the dispatched requirement on the report and the mission-only requirement on the report each hold or fail.`);
  }

  let at = T0;
  function paint(tau) {
    at = tau;
    const xc = x(tau);
    marks.replaceChildren(
      s("path", { d: `M${(xc - 4.5).toFixed(2)} ${top - 7}h9l-4.5 6z`, class: "rx-accent" }),
      s("line", { x1: xc, y1: top - 1, x2: xc, y2: axis, class: "rx-s-accent", "stroke-width": 1.3 }),
      ...R.map((Q, i) => s("circle", { cx: xc, cy: y(clamp(Q.run.values.c_gap[nearest(Q.tau, tau)], LO, HI)), r: 3, class: `${RUNS[i].dot} cb-three-deliveries-ring` })));
  }

  // A mouse drags the cursor; a touch moves it with a tap, so that a swipe
  // still scrolls the page.
  const pick = (e) => {
    const b = svg.getBoundingClientRect(), vx = ((e.clientX - b.left) / b.width) * Wv;
    return T0 + ((vx - X0) / (X1 - X0)) * (T1 - T0);
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const b = svg.getBoundingClientRect(), vx = ((e.clientX - b.left) / b.width) * Wv;
    if (vx < X0 - 8 || vx > X1 + 8) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    reader.grab();
    reader.move(pick(e));
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) reader.move(pick(e)); });
  svg.addEventListener("lostpointercapture", () => {
    if (!dragging) return;
    dragging = false;
    reader.release();
  });
  svg.addEventListener("click", (e) => {
    if (e.pointerType === "mouse") return;
    reader.move(pick(e));
  });

  return { el: svg, draw, paint: (tau) => paint(tau ?? at) };
}
