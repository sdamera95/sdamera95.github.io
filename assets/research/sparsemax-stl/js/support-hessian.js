// An always operator, a minimum node, over a window of W samples of a signal
// that dips. On a fixed support the sparsemax node is a quadratic polynomial
// of its children with Hessian (s/γ)(Diag 1_S − 1_S 1_Sᵀ/k), zero outside
// S × S, and the log-sum-exp node at the same worst-case error has Hessian
// sβ(Diag π − ππᵀ), nonzero on every pair (paper 2, Lemma 2). Where one
// sample crosses the threshold the sparsemax Hessian jumps by a rank-one term
// (paper 2, Theorem 3).

import { h, s, fmt, clamp, lin, path } from "../../common/js/base.js";
import { sparsemax, qMinus, qMinusWeights, lseMinWeights, matchBeta, matchGamma } from "./ops.js";

const SIGN = -1; // s_v at a minimum node
const DECADES = 12; // cells are shaded on a log scale over this many decades

// A baseline of 1 with a Gaussian dip. The centre avoids the window's
// symmetry points, so no two samples are equal.
export function dip(W, depth, width) {
  const c = 0.42 * (W - 1) + 0.137;
  return Array.from({ length: W }, (_, i) => 1 - depth * Math.exp(-((i - c) ** 2) / (2 * width ** 2)));
}

export function hessSparsemax(z, gamma) {
  const S = qMinusWeights(z, gamma).map((w) => w > 0);
  const k = S.filter(Boolean).length;
  const H = z.map((_, i) => z.map((_, j) => (S[i] && S[j] ? (SIGN / gamma) * ((i === j ? 1 : 0) - 1 / k) : 0)));
  return { H, S, k };
}

// The diagonal π_i − π_i² is taken as π_i times the sum of the other weights:
// when one weight rounds to 1 the difference would cancel to an exact zero.
export function hessLse(z, beta) {
  const pi = lseMinWeights(z, beta);
  const rest = pi.map((_, i) => pi.reduce((a, v, l) => (l === i ? a : a + v), 0));
  return z.map((_, i) => z.map((_, j) => SIGN * beta * (i === j ? pi[i] * rest[i] : -pi[i] * pi[j])));
}

// Both matrices are one full block on the samples with a nonzero diagonal
// entry (Lemma 2), so that number of samples is the largest clique of the
// pattern, and a star coloring needs at least that many Hessian-vector products.
export function coupling(H) {
  let nnz = 0, block = 0;
  H.forEach((row, i) => {
    for (const v of row) if (v !== 0) nnz++;
    if (row[i] !== 0) block++;
  });
  return { nnz, block };
}

// The threshold in units of the samples: a sample is in the support exactly
// when it lies below it.
export const level = (z, gamma) => -sparsemax(z.map((v) => -v), gamma).theta;

const shade = (r) => 0.12 + 0.88 * clamp(1 + Math.log10(r) / DECADES, 0, 1);

const MS = 156, MY = 24, MX = [10, 186];
const PX0 = 400, PX1 = 552;
const SIG = [18, 84];
const STRIPS = [[118, 144], [162, 188], [206, 232]];

export function mount(root) {
  let W = 24, depth = 1, width = 2.5, eps = 0.2;
  let base, gamma, beta, j, tau0, lo, hi, zj;

  const svg = s("svg", { viewBox: "0 0 560 262", role: "img" });
  const readout = h("div", { class: "rx-readout" });

  function slider(name, min, max, step, value, digits, set) {
    const out = h("span", { class: "sm-support-hessian-val" });
    const inp = h("input", { type: "range", min, max, step, value });
    const show = () => { out.textContent = fmt(Number(inp.value), digits); };
    inp.addEventListener("input", () => { set(Number(inp.value)); show(); draw(); });
    show();
    return { label: h("label", {}, name, inp, out), inp, out };
  }

  const wIn = slider("W", 8, 40, 1, W, 0, (v) => { W = v; setup(); });
  const dIn = slider("dip depth", 0.25, 2, 0.05, depth, 2, (v) => { depth = v; setup(); });
  const sIn = slider("dip width", 0.5, 6, 0.1, width, 1, (v) => { width = v; setup(); });
  const eIn = slider("ε", 0.05, 0.5, 0.01, eps, 2, (v) => { eps = v; setup(); });
  const zIn = slider(h("span", {}, "swept z", h("sub", { text: "j" })), 0, 1, 0.01, 0, 2, (v) => { zj = v; });

  root.append(svg,
    h("div", { class: "rx-controls sm-support-hessian-ctl" }, wIn.label, dIn.label, sIn.label, eIn.label, zIn.label),
    readout);

  // The swept sample is the lowest one outside the support (the highest one
  // when every sample is in it). It enters the support exactly when it falls
  // below the threshold of the other samples, tau0. The strips show z_j within
  // γ/2 of tau0; above tau0 nothing changes. The slider also reaches the
  // sample's own value, where it starts.
  function setup() {
    base = dip(W, depth, width);
    gamma = matchGamma(W, eps);
    beta = matchBeta(W, eps);
    const w = qMinusWeights(base, gamma);
    const out = base.map((_, i) => i).filter((i) => w[i] === 0);
    j = out.length ? out.reduce((a, b) => (base[b] < base[a] ? b : a)) : base.indexOf(Math.max(...base));
    tau0 = level(base.filter((_, i) => i !== j), gamma);
    lo = tau0 - gamma / 2;
    hi = tau0 + gamma / 2;
    zj = base[j];
    const a = Math.min(lo, zj), b = Math.max(hi, zj);
    Object.assign(zIn.inp, { min: a, max: b, step: (b - a) / 400 });
    zIn.inp.value = zj;
    zIn.out.textContent = fmt(zj, 2);
  }

  const swept = (x) => { const z = base.slice(); z[j] = x; return z; };
  const key = (x) => qMinusWeights(swept(x), gamma).map((w) => (w > 0 ? 1 : 0)).join("");

  // Value, first and second derivative in z_j over [lo, hi]. Support changes
  // between grid points are located by bisection, so every piece of the
  // second derivative ends exactly at a switch.
  function curves() {
    const N = 160, xs = Array.from({ length: N + 1 }, (_, i) => lo + ((hi - lo) * i) / N);
    const cuts = [];
    for (let i = 1; i <= N; i++) {
      let a = xs[i - 1], b = xs[i];
      const ka = key(a);
      if (ka === key(b)) continue;
      for (let n = 0; n < 50; n++) { const m = (a + b) / 2; if (key(m) === ka) a = m; else b = m; }
      cuts.push((a + b) / 2);
    }
    const pts = [...xs, ...cuts].sort((a, b) => a - b);
    const value = pts.map((x) => [x, qMinus(swept(x), gamma)]);
    const slope = pts.map((x) => [x, qMinusWeights(swept(x), gamma)[j]]);
    const ends = [lo, ...cuts, hi];
    const runs = ends.slice(1).map((b, i) => {
      const a = ends[i], { H, k } = hessSparsemax(swept((a + b) / 2), gamma);
      return { a, b, k, d2: H[j][j] };
    });
    return { value, slope, runs };
  }

  function matrix(x0, H, title, k) {
    const n = H.length, c = MS / n;
    let top = 0;
    for (const row of H) for (const v of row) top = Math.max(top, Math.abs(v));
    const g = s("g", { "shape-rendering": "crispEdges" });
    H.forEach((row, i) => row.forEach((v, m) => {
      if (v !== 0) g.append(s("rect", { x: x0 + m * c, y: MY + i * c, width: c, height: c, class: "rx-ink", "fill-opacity": shade(Math.abs(v) / top).toFixed(3) }));
    }));
    const { nnz, block } = coupling(H);
    svg.append(
      s("text", { x: x0, y: MY - 9, class: "rx-ink rx-label", text: title }),
      g,
      s("rect", { x: x0 - 1.5, y: MY - 1.5, width: MS + 3, height: MS + 3, rx: 2, class: `rx-none sm-s-${k}`, "stroke-width": 1.5 }),
      s("text", { x: x0, y: MY + MS + 15, class: "rx-ink rx-small", text: `nonzero entries ${nnz}` }),
      s("text", { x: x0, y: MY + MS + 28, class: "rx-ink rx-small", text: `largest coupled block ${block}` }),
      s("text", { x: x0, y: MY + MS + 41, class: "rx-ink rx-small", text: `Hessian-vector products ≥ ${block}` }));
    return { nnz, block };
  }

  function key2(y) {
    svg.append(
      s("rect", { x: 10.5, y: y - 5.5, width: 11, height: 11, class: "rx-none rx-s-line", "stroke-width": 1 }),
      s("text", { x: 26, y, "dominant-baseline": "central", class: "rx-mute rx-small", text: "0" }));
    const x0 = 44;
    for (let n = 0; n <= DECADES; n += 2) {
      svg.append(s("rect", { x: x0 + n * 7, y: y - 6, width: 13, height: 12, class: "rx-ink", "fill-opacity": shade(10 ** (n - DECADES)).toFixed(3) }));
    }
    svg.append(
      s("text", { x: x0 + DECADES * 7 + 18, y, "dominant-baseline": "central", class: "rx-mute rx-small", text: `|entry| / largest, 10⁻¹² to 1, log scale` }));
  }

  function drawSignal(z, tau, S) {
    const yMin = Math.min(-1.1, Number(zIn.inp.min) - 0.05), yMax = 1.15;
    const x = lin(0, W - 1, PX0, PX1), y = lin(yMin, yMax, SIG[1], SIG[0]);
    svg.append(s("text", { x: PX0 - 34, y: SIG[0] - 8, class: "rx-mute rx-small" }, "samples z", s("tspan", { dy: 3, text: "i" })));
    for (const v of [-1, 0, 1]) {
      if (v < yMin) continue;
      svg.append(s("text", { x: PX0 - 6, y: y(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: fmt(v, 0) }));
    }
    svg.append(
      s("line", { x1: PX0, y1: y(0), x2: PX1, y2: y(0), class: "rx-s-line", "stroke-width": 1 }),
      s("path", { d: path(z.map((v, i) => [x(i), y(v)])), class: "rx-none rx-s-mute", "stroke-width": 1 }),
      s("line", { x1: PX0, y1: y(tau), x2: PX1, y2: y(tau), class: "sm-s-q", "stroke-width": 1, "stroke-dasharray": "4 3" }),
      s("text", { x: PX1, y: y(tau) + 4, "text-anchor": "end", "dominant-baseline": "hanging", class: "rx-mute rx-small", text: "threshold" }));
    z.forEach((v, i) => svg.append(s("circle", { cx: x(i), cy: y(v), r: S[i] ? 2.6 : 1.8, class: S[i] ? "sm-q" : "rx-mute" })));
    svg.append(
      s("circle", { cx: x(j), cy: y(z[j]), r: 4.6, class: "rx-none rx-s-ink", "stroke-width": 1.2 }),
      s("text", { x: PX0, y: SIG[1] + 12, "text-anchor": "middle", class: "rx-mute rx-small", text: "1" }),
      s("text", { x: PX1, y: SIG[1] + 12, "text-anchor": "middle", class: "rx-mute rx-small", text: `${W}` }));
  }

  // One strip of the sweep, labelled at two values of its own scale.
  function strip([top, bot], name, ticks, lineFn, yLo, yHi) {
    const x = lin(lo, hi, PX0, PX1), y = lin(yLo, yHi, bot, top);
    svg.append(
      s("text", { x: PX0, y: top - 5, class: "rx-mute rx-small" }, ...name),
      s("rect", { x: PX0, y: top, width: PX1 - PX0, height: bot - top, class: "sm-shade" }),
      ...ticks.map((v) => s("text", { x: PX0 - 6, y: y(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: fmt(v, 2) })),
      s("line", { x1: x(tau0), y1: top, x2: x(tau0), y2: bot, class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "3 3" }));
    lineFn(x, y);
    if (zj >= lo && zj <= hi) svg.append(s("line", { x1: x(zj), y1: top - 1, x2: x(zj), y2: bot + 1, class: "rx-s-ink", "stroke-width": 1, "stroke-opacity": 0.6 }));
  }

  const range = (vals, pad) => {
    let a = Math.min(...vals), b = Math.max(...vals);
    if (b - a < 1e-9) { a -= 0.5; b += 0.5; }
    return [a - pad * (b - a), b + pad * (b - a)];
  };

  function drawSweep() {
    const { value, slope, runs } = curves();
    const zsub = (pre, post = "") => [pre, s("tspan", { dy: 3, text: "j" }), s("tspan", { dy: -3, text: post })];
    const vs = value.map((p) => p[1]), [v0, v1] = range(vs, 0.12);
    strip(STRIPS[0], ["node value y"], [Math.min(...vs), Math.max(...vs)], (x, y) => {
      svg.append(s("path", { d: path(value.map(([a, b]) => [x(a), y(b)])), class: "rx-none sm-s-q", "stroke-width": 1.6 }));
    }, v0, v1);
    const smax = Math.max(...slope.map((p) => p[1]));
    strip(STRIPS[1], zsub("∂y/∂z"), [0, smax], (x, y) => {
      svg.append(s("path", { d: path(slope.map(([a, b]) => [x(a), y(b)])), class: "rx-none sm-s-q", "stroke-width": 1.6 }));
    }, -0.08 * (smax || 1), (smax || 1) * 1.08);
    const dmin = Math.min(...runs.map((r) => r.d2));
    strip(STRIPS[2], zsub("∂²y/∂z", "²"), [0, dmin], (x, y) => {
      runs.forEach((r, i) => {
        svg.append(s("line", { x1: x(r.a), y1: y(r.d2), x2: x(r.b), y2: y(r.d2), class: "sm-s-q", "stroke-width": 1.8 }));
        if (i) svg.append(s("line", { x1: x(r.a), y1: y(runs[i - 1].d2), x2: x(r.a), y2: y(r.d2), class: "sm-s-q", "stroke-width": 1, "stroke-dasharray": "2 2" }));
        if (x(r.b) - x(r.a) > 30) svg.append(s("text", { x: (x(r.a) + x(r.b)) / 2, y: (STRIPS[2][0] + STRIPS[2][1]) / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-small", text: `k = ${r.k}` }));
      });
    }, (dmin || -1) * 1.12, -0.12 * (dmin || -1));
    const xs = lin(lo, hi, PX0, PX1);
    svg.append(
      s("text", { x: xs(tau0), y: STRIPS[2][1] + 12, "text-anchor": "middle", class: "rx-mute rx-small", text: fmt(tau0, 2) }),
      s("text", { x: PX1, y: STRIPS[2][1] + 25, "text-anchor": "end", class: "rx-mute rx-small" }, ...zsub("swept sample z")));

    // The second derivative on either side of the switch of the swept sample.
    const at = runs.findIndex((r) => Math.abs(r.b - tau0) < 1e-6 * (1 + Math.abs(tau0)));
    return at >= 0 ? runs[at].d2 - runs[at + 1].d2 : null;
  }

  function draw() {
    const z = swept(zj);
    const { H, S, k } = hessSparsemax(z, gamma);
    svg.replaceChildren();
    const l = matrix(MX[0], hessLse(z, beta), "log-sum-exp", "l");
    const q = matrix(MX[1], H, "sparsemax", "q");
    key2(MY + MS + 64);
    drawSignal(z, level(z, gamma), S);
    const jump = drawSweep();
    svg.setAttribute("aria-label", `Hessian of the smoothed minimum over ${W} samples: log-sum-exp has ${l.nnz} nonzero entries, sparsemax ${q.nnz}, on its support of ${k} samples. Second derivative in the swept sample against its value.`);
    const d = (t) => h("span", { class: "rx-dim", text: t });
    readout.replaceChildren(
      d("γ "), fmt(gamma, 3), " · ", d("β "), fmt(beta, 1), " · ", d("support k "), `${k}`, " · ",
      d("switch at z"), h("sub", { class: "rx-dim", text: "j" }), " ", fmt(tau0, 3),
      ...(jump === null ? [] : [" · ", d("jump of ∂²y/∂z"), h("sub", { class: "rx-dim", text: "j" }), d("² "), fmt(jump, 3)]));
  }

  setup();
  draw();
}
