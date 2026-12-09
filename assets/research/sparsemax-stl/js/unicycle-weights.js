// Weight on the samples of S1 inside Red against the length of the wait
// beside Red (paper 1, Section V-A, Table I): the until conjunct of the
// unicycle's specification evaluated on S1 at eps = 0.1 m per node.

import { h, s, clamp, lin, path, fmt, watch } from "../../common/js/base.js";
import { until } from "./ops.js";

// ------------------------------------------------------------------
// the scene and the fixed trajectory S1 (paper 1, Section V-A, Fig. 4a),
// built as in the papers' public code: quintic Hermite pieces and arcs,
// timed from rest to rest, turned into unicycle inputs and rolled out

const H = 0.1;
const Z0 = [1.5, 1, Math.PI / 2];
const RED = [3, 4.5, 1.4];
const GREEN = [5.6, 7.6, 1];
const GREEN_STOP = [5.45, 7.4], GREEN_HEADING = -0.6;
const BLUE_STOP = [8.3, 2.85], BLUE_HEADING = -Math.PI / 2;
const V_CRUISE = 0.6;
const EPS = 0.1;

// n evenly spaced values from a to b, both included
const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => (i === n - 1 ? b : a + ((b - a) / (n - 1)) * i));

// Quintic Hermite curve with matched position, heading and curvature at both ends.
function hermite(p0, th0, k0, p1, th1, k1, scale = 1, n = 4000) {
  const L = scale * Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const t0 = [Math.cos(th0), Math.sin(th0)], t1 = [Math.cos(th1), Math.sin(th1)];
  const n0 = [-t0[1], t0[0]], n1 = [-t1[1], t1[0]];
  return linspace(0, 1, n).map((u) => {
    const c = [1 - 10 * u ** 3 + 15 * u ** 4 - 6 * u ** 5, u - 6 * u ** 3 + 8 * u ** 4 - 3 * u ** 5, 0.5 * u ** 2 - 1.5 * u ** 3 + 1.5 * u ** 4 - 0.5 * u ** 5,
      0.5 * u ** 3 - u ** 4 + 0.5 * u ** 5, -4 * u ** 3 + 7 * u ** 4 - 3 * u ** 5, 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5];
    return [0, 1].map((d) => c[0] * p0[d] + c[1] * L * t0[d] + c[2] * L * L * k0 * n0[d] + c[3] * L * L * k1 * n1[d] + c[4] * L * t1[d] + c[5] * p1[d]);
  });
}

const onRed = (r, phi) => [[RED[0] + r * Math.cos(phi), RED[1] + r * Math.sin(phi)], phi - Math.PI / 2];

// Curve about Red's centre whose radius moves from r0 to r1 along a quintic smootherstep.
function blend(r0, r1, phi0, phi1, n = 4000) {
  return linspace(0, 1, n).map((x) => {
    const r = r0 + (r1 - r0) * (6 * x ** 5 - 15 * x ** 4 + 10 * x ** 3), phi = phi0 + (phi1 - phi0) * x;
    return [RED[0] + r * Math.cos(phi), RED[1] + r * Math.sin(phi)];
  });
}

const arc = (r, phi0, phi1, n = 4000) => linspace(phi0, phi1, n).map((phi) => [RED[0] + r * Math.cos(phi), RED[1] + r * Math.sin(phi)]);

// Sample positions along a dense polyline from rest to rest: a speed plateau
// near vPeak with smoothstep ramps over the fractions up and down of the leg.
function leg(pts, vPeak, up = 0.3, down = 0.3) {
  const sd = [0];
  for (let i = 1; i < pts.length; i++) sd.push(sd[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = sd[sd.length - 1];
  const n = Math.ceil(total / (vPeak * H * (1 - (up + down) / 2)));
  const r = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
  const shape = Array.from({ length: n }, (_, i) => { const tau = (i + 0.5) / n; return r(tau / up) * r((1 - tau) / down); });
  const sum = shape.reduce((a, b) => a + b, 0);
  const out = [];
  let acc = 0, j = 0;
  for (let i = 0; i <= n; i++) {
    const at = Math.min((acc * total) / sum, total);
    while (j < sd.length - 2 && sd[j + 1] < at) j++;
    const f = sd[j + 1] > sd[j] ? clamp((at - sd[j]) / (sd[j + 1] - sd[j]), 0, 1) : 0;
    out.push([pts[j][0] + f * (pts[j + 1][0] - pts[j][0]), pts[j][1] + f * (pts[j + 1][1] - pts[j][1])]);
    if (i < n) acc += shape[i];
  }
  return out;
}

// Inputs (v, omega) that drive the unicycle through the sample positions:
// each moving step heads along its chord, the heading is held while standing.
function inputs(q, th0) {
  const d = q.slice(1).map((p, i) => [p[0] - q[i][0], p[1] - q[i][1]]);
  const v = d.map(([dx, dy]) => Math.hypot(dx, dy) / H);
  const th = [th0];
  let last = th0;
  d.forEach(([dx, dy], i) => { if (v[i] > 1e-12) last = Math.atan2(dy, dx); th.push(last); });
  const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const dth = th.slice(1).map((a, i) => wrap(a - th[i]));
  const w = [dth[0] + dth[1], ...dth.slice(2), 0].map((x) => x / H);
  return v.map((vi, i) => [vi, w[i]]);
}

function rollout(z0, u) {
  const x = [z0[0]], y = [z0[1]];
  let th = z0[2];
  u.forEach(([v, w], t) => {
    x.push(x[t] + H * v * Math.cos(th));
    y.push(y[t] + H * v * Math.sin(th));
    th += H * w;
  });
  return { x, y };
}

// The legs are the same for every wait; they are built once.
let legs = null;
function buildLegs() {
  const R = RED[2], rIn = R - 0.15 * EPS, rOut = R + 0.23 * EPS;
  const phi1 = (205 * Math.PI) / 180, phi2 = phi1 - (12 * V_CRUISE * H) / rIn, phi3 = phi2 - 0.5;
  const [p1, h1] = onRed(rIn, phi1), [p3, h3] = onRed(rOut, phi3);
  const a = [...hermite(Z0, Z0[2], 0, p1, h1, -1 / rIn), ...arc(rIn, phi1, phi2).slice(1), ...blend(rIn, rOut, phi2, phi3).slice(1)];
  return {
    pa: leg(a, V_CRUISE, 0.2, 0.08),
    pg: leg(hermite(p3, h3, -1 / rOut, GREEN_STOP, GREEN_HEADING, 0, 1.1), V_CRUISE),
    pb: leg(hermite(GREEN_STOP, GREEN_HEADING, 0, BLUE_STOP, BLUE_HEADING, 0), V_CRUISE),
  };
}

// S1 with a wait of `wait` samples beside Red, the window I1 = [a1, b1] of the
// until, and the predicate values of not Red and of Green per sample.
export function trajectoryS1(wait) {
  if (!legs) legs = buildLegs();
  const { pa, pg, pb } = legs;
  const rep = (p, k) => Array.from({ length: k }, () => p);
  let q = [...pa, ...rep(pa[pa.length - 1], wait - 1), ...pg];
  const tGreen = q.length - 1, a1 = tGreen + 5, b1 = a1 + 20, leave = b1 + 5;
  const tBlue = leave + pb.length - 1, T = tBlue + 30 + 21;
  q = [...q, ...rep(q[q.length - 1], leave - tGreen), ...pb.slice(1)];
  q = [...q, ...rep(q[q.length - 1], T - q.length)];
  const { x, y } = rollout(Z0, inputs(q, Z0[2]));
  const phi = x.map((xi, t) => Math.hypot(xi - RED[0], y[t] - RED[1]) - RED[2]);
  const psi = x.map((xi, t) => GREEN[2] - Math.hypot(xi - GREEN[0], y[t] - GREEN[1]));
  return { x, y, phi, psi, a1, b1 };
}

// The until conjunct at t = 0 and the weight it puts on the samples inside Red
// (up to the end of its window), the derivative with respect to Red summed there.
export function untilOnS1(tr, spec) {
  const res = until(tr.phi, tr.psi, 0, tr.a1, tr.b1, spec);
  let weight = 0;
  for (let t = 0; t <= tr.b1; t++) if (tr.phi[t] < 0) weight += res.wPhi[t];
  return { value: res.value, weight };
}

// ------------------------------------------------------------------
// the figure

const MEASURES = [
  { name: "sound LSE", spec: { name: "lse", eps: EPS }, line: "sm-s-l", fill: "sm-l" },
  { name: "GMR (0, 1)", spec: { name: "gmr", p: 0, q: 1 }, line: "sm-s-p", fill: "sm-p" },
  { name: "GMR (−10, 10)", spec: { name: "gmr", p: -10, q: 10 }, line: "sm-s-g", fill: "sm-g" },
  { name: "sparsemax", spec: { name: "sparsemax", eps: EPS }, line: "sm-s-q", fill: "sm-q" },
];
const W0 = 3, W1 = 130; // waits beside Red, s (paper 1, Section V-A)
const X0 = 54, X1 = 448, Y0 = 12, Y1 = 178;
const xs = lin(W0, W1, X0, X1), ys = lin(0, 1, Y1, Y0);

export function mount(root) {
  let wait = W0, done = W0 - 1, started = false;
  const cache = new Map();
  const weights = (w) => {
    if (!cache.has(w)) {
      const tr = trajectoryS1(Math.round(w / H));
      cache.set(w, MEASURES.map((m) => untilOnS1(tr, m.spec).weight));
    }
    return cache.get(w);
  };

  const svg = s("svg", { viewBox: "0 0 560 216", role: "img", "aria-label": "Weight on the samples of S₁ inside Red against the wait beside Red, 3 to 130 s, under the sound LSE, GMR (0, 1), GMR (−10, 10) and sparsemax at ε = 0.1 m." });
  const marks = s("g", {});
  const slider = h("input", { type: "range", min: W0, max: W1, step: 1, value: W0, "aria-label": "Wait beside Red in seconds",
    oninput: () => { wait = Number(slider.value); draw(); } });
  const readout = h("div", { class: "rx-readout" });
  root.append(svg, h("div", { class: "rx-controls" }, h("label", {}, "Wait", slider)), readout);

  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    svg.append(
      s("line", { x1: X0, y1: ys(v), x2: X1, y2: ys(v), class: v ? "rx-s-line" : "rx-s-mute", "stroke-width": v ? 0.6 : 1 }),
      s("text", { x: X0 - 6, y: ys(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: String(v) }));
  }
  for (const w of [3, 25, 50, 75, 100, 130]) {
    svg.append(
      s("line", { x1: xs(w), y1: Y1, x2: xs(w), y2: Y1 + 4, class: "rx-s-mute", "stroke-width": 1 }),
      s("text", { x: xs(w), y: Y1 + 15, "text-anchor": "middle", class: "rx-mute rx-small", text: String(w) }));
  }
  svg.append(
    s("text", { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", class: "rx-ink rx-label", text: "wait beside Red (s)" }),
    s("text", { x: 14, y: (Y0 + Y1) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(Y0 + Y1) / 2})`, class: "rx-ink rx-label", text: "weight inside Red" }),
    marks);

  // Clicking or dragging on the plot moves the marker. A touch is left to
  // scroll the stage sideways on a phone; the slider serves touch.
  const hit = s("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, class: "rx-none", "pointer-events": "all", style: "cursor: ew-resize" });
  const pick = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    wait = clamp(Math.round(W0 + ((p.x - X0) / (X1 - X0)) * (W1 - W0)), W0, W1);
    slider.value = wait;
    draw();
  };
  hit.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") return; hit.setPointerCapture(e.pointerId); pick(e); });
  hit.addEventListener("pointermove", (e) => { if (hit.hasPointerCapture(e.pointerId)) pick(e); });
  svg.append(hit);

  // The sweep over the waits runs in short chunks once the figure is first on screen.
  function sweep() {
    const stop = performance.now() + 12;
    while (done < W1 && performance.now() < stop) weights(++done);
    draw();
    if (done < W1) setTimeout(sweep, 0);
  }

  function draw() {
    marks.replaceChildren();
    const grid = [];
    for (let w = W0; w <= done; w++) grid.push([w, weights(w)]);
    MEASURES.forEach((m, i) => {
      if (grid.length > 1) marks.append(s("path", { d: path(grid.map(([w, v]) => [xs(w), ys(v[i])])), class: `rx-none ${m.line}`, "stroke-width": 1.8 }));
    });
    // direct labels at the right end, where the four curves lie apart
    if (done === W1) {
      MEASURES.forEach((m, i) => marks.append(s("text", { x: X1 + 10, y: ys(weights(W1)[i]), "dominant-baseline": "central", class: "rx-ink rx-label", text: m.name })));
    }
    const v = weights(wait), x = xs(wait);
    marks.append(s("line", { x1: x, y1: Y0 - 4, x2: x, y2: Y1, class: "rx-s-ink", "stroke-width": 0.8, "stroke-dasharray": "3 3" }));
    MEASURES.forEach((m, i) => marks.append(s("circle", { cx: x, cy: ys(v[i]), r: 4, class: m.fill, stroke: "var(--rx-surface)", "stroke-width": 1.2 })));
    readout.replaceChildren(
      h("span", { class: "rx-dim", text: `wait ${wait} s · ` }),
      MEASURES.map((m, i) => `${m.name} ${fmt(v[i], 3)}`.replaceAll(" ", "\u00a0")).join(" · "));
  }

  watch(root, (on) => { if (on && !started) { started = true; sweep(); } });
  draw();
}
