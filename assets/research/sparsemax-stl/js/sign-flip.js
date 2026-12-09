// Proposition 2 of paper 1 on a constructed until node. The left operand has A
// approach samples far above the rest, k samples at depth −δ, N waiting samples
// a gap Δ above that depth, and the window of n witnesses at the same height,
// where the right operand holds. The prefix of every witness holds the deepest
// samples, so all n witnesses tie at the exact value −δ.

import { h, s, fmt, clamp, lin, path } from "../../common/js/base.js";
import { until, matchBeta } from "./ops.js";

const PICK_IN = 0.8, PICK_OUT = -1; // pick values of paper 1, Fig. 1
const FAR = 1; // the approach, far above the other samples
// paper 1, Section V-A: 21 witnesses, k = 21 samples inside Red, N = 31 at the
// 3 s wait, ε = 0.1 m, δ = 0.015 m, Δ = 0.038 m = 0.38ε. A = 184 brings the last
// witness to the 257 values of the left operand that the until reads on S1 in
// the public repository.
const START = { n: 21, k: 21, N: 31, A: 184, eps: 0.1, gap: 0.38, delta: 0.015 };
const SERIES = [
  { name: "exact", label: "exact", line: "rx-s-ink", dot: "rx-ink", width: 1.5 },
  { name: "lse-plain", label: "plain LSE", line: "sm-s-l", dot: "rx-surface", width: 2, dash: "5 3" },
  { name: "lse", label: "sound LSE", line: "sm-s-l", dot: "sm-l", width: 2 },
  { name: "sparsemax", label: "sparsemax", line: "sm-s-q", dot: "sm-q", width: 2 },
];
const GRID = 32;
const W = 560, H = 226, PX0 = 58, PX1 = 424, PY0 = 16, PY1 = 194;

function node(p, delta, name) {
  const a = p.A + p.k + p.N;
  const phi = [...Array(p.A).fill(FAR), ...Array(p.k).fill(-delta), ...Array(p.N + p.n).fill(-delta + p.gap * p.eps)];
  const psi = [...Array(a).fill(PICK_OUT), ...Array(p.n).fill(PICK_IN)];
  return until(phi, psi, 0, a, a + p.n - 1, { name, eps: p.eps });
}

// The four values at depth δ, and the bound of Proposition 2, −δ − e + log n/β,
// with e the largest error of the smoothed inner minimum over the witnesses that
// attain the exact value and n their number.
function evaluate(p, delta) {
  const ex = node(p, delta, "exact"), pl = node(p, delta, "lse-plain");
  const tied = ex.witnesses.map((w, i) => [w.value, pl.witnesses[i].value]).filter(([v]) => v === ex.value);
  const e = Math.max(...tied.map(([v, sm]) => v - sm));
  return {
    vals: [ex.value, pl.value, node(p, delta, "lse").value, node(p, delta, "sparsemax").value],
    bound: ex.value - e + Math.log(tied.length) / matchBeta(p.n, p.eps),
    e,
  };
}

// Round ticks over [lo, hi] and the decimals they need.
function ticks(lo, hi, count) {
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => st >= raw * 0.999);
  const out = [];
  for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + 1e-9; t += step) out.push(Math.abs(t) < 1e-12 ? 0 : t);
  const lead = step / 10 ** Math.floor(Math.log10(step));
  const dec = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9) + (Number.isInteger(Math.round(lead * 1e6) / 1e6) ? 0 : 1));
  return { out, dec };
}

// Spreads label heights apart by at least gap, keeping their order.
function spread(ys, gap, lo, hi) {
  const order = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const out = order.map(([y]) => y);
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
  const over = out[out.length - 1] - hi;
  if (over > 0) for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], (i === out.length - 1 ? hi : out[i + 1] - gap));
  out[0] = Math.max(out[0], lo);
  const res = [];
  order.forEach(([, i], r) => { res[i] = out[r]; });
  return res;
}

export function mount(root) {
  const p = { ...START };
  let curves = null, drag = false, queued = false;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  const readout = h("div", { class: "rx-readout" });

  function slider(text, aria, min, max, step, get, set, digits) {
    const out = h("span", { class: "sm-sign-flip-val" });
    const input = h("input", { class: "sm-sign-flip-range", type: "range", min, max, step, value: get(), "aria-label": aria,
      oninput: () => { set(+input.value); later(); } });
    const sync = () => { out.textContent = digits === 0 ? String(get()) : fmt(get(), digits); input.value = get(); };
    return { el: h("label", {}, text, input, out), input, sync };
  }
  const reset = () => { curves = null; };
  const nIn = slider("witnesses n", "Number of tied witnesses n", 2, 60, 1, () => p.n, (x) => { p.n = x; reset(); }, 0);
  const kIn = slider("at −δ, k", "Number of samples at the violation depth k", 1, 60, 1, () => p.k, (x) => { p.k = x; reset(); }, 0);
  const wIn = slider("waiting N", "Number of waiting samples N before the window", 1, 400, 1, () => p.N, (x) => { p.N = x; reset(); }, 0);
  const aIn = slider("approach A", "Number of approach samples A", 0, 400, 1, () => p.A, (x) => { p.A = x; reset(); }, 0);
  const gapIn = slider("Δ / ε", "Gap Δ as a fraction of ε", 0.05, 1.5, 0.01, () => p.gap, (x) => { p.gap = x; reset(); }, 2);
  const epsIn = slider("ε", "Worst-case error per node ε", 0.02, 0.2, 0.01, () => p.eps, (x) => {
    p.delta = (p.delta / p.eps) * x;
    p.eps = x;
    reset();
  }, 2);
  const dIn = slider("δ", "Violation depth δ", 0, START.eps, START.eps / 200, () => p.delta, (x) => { p.delta = x; }, 3);

  root.append(svg,
    h("div", { class: "rx-controls" }, nIn.el, kIn.el, wIn.el),
    h("div", { class: "rx-controls" }, aIn.el, gapIn.el, epsIn.el),
    h("div", { class: "rx-controls" }, dIn.el),
    readout);

  // A long prefix makes every evaluation slower, so slider input redraws once per frame.
  function later() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  }

  function compute() {
    const xs = Array.from({ length: GRID + 1 }, (_, i) => (p.eps * i) / GRID);
    const at = xs.map((d) => evaluate(p, d));
    const ys = SERIES.map((_, i) => at.map((r) => r.vals[i]));
    const bound = at.map((r) => r.bound);
    // The plain LSE value falls as δ grows, so bisection finds its zero.
    const plain = (d) => node(p, d, "lse-plain").value;
    let cross = null;
    const whole = plain(p.eps) >= 0;
    if (whole) cross = p.eps;
    else if (plain(0) >= 0) {
      let lo = 0, hi = p.eps;
      for (let i = 0; i < 32; i++) { const m = (lo + hi) / 2; if (plain(m) >= 0) lo = m; else hi = m; }
      cross = lo;
    }
    const all = [...ys.flat(), ...bound];
    const lo = Math.min(...all), hi = Math.max(0, ...all), pad = 0.06 * (hi - lo);
    curves = { xs, ys, bound, cross, whole, lo: lo - pad, hi: hi + pad };
  }

  const toSvg = (e) => {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return { x: pt.x, y: pt.y };
  };
  const setFrom = (x) => {
    const st = p.eps / 200;
    p.delta = clamp(Math.round(((x - PX0) / (PX1 - PX0)) * p.eps / st) * st, 0, p.eps);
    draw();
  };
  // Touch is left to scrolling; the δ slider sets the depth there.
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    const { x, y } = toSvg(e);
    if (x < PX0 - 6 || x > PX1 + 6 || y < PY0 || y > PY1) return;
    drag = true;
    svg.setPointerCapture(e.pointerId);
    setFrom(x);
  });
  svg.addEventListener("pointermove", (e) => { if (drag) setFrom(toSvg(e).x); });
  svg.addEventListener("pointerup", () => { drag = false; });
  svg.addEventListener("pointercancel", () => { drag = false; });

  // The region's name sits along its foot, where the curves are farthest from
  // it, on whichever side of the δ marker has room; upright when it is narrow.
  function flipLabel(x1, mx) {
    const text = "sign flip", len = 42, y = PY1 - 6;
    const free = (a, b) => b <= x1 - 3 && a >= PX0 + 3 && (mx < a - 4 || mx > b + 4);
    const flat = [[(PX0 + x1 - len) / 2, "middle", len / 2], [PX0 + 4, "start", 0], [x1 - 4 - len, "end", len]]
      .find(([a]) => free(a, a + len));
    if (flat) return svg.append(s("text", { x: flat[0] + flat[2], y, "text-anchor": flat[1], class: "rx-mute rx-small", text }));
    const up = [(PX0 + x1) / 2, PX0 + 8, x1 - 8].find((c) => free(c - 6, c + 6));
    if (up !== undefined) svg.append(s("text", { x: up, y, "dominant-baseline": "central", transform: `rotate(-90 ${up} ${y})`, class: "rx-mute rx-small", text }));
  }

  function draw() {
    if (!curves) compute();
    const { xs, ys, bound, cross, whole, lo, hi } = curves;
    const x = lin(0, p.eps, PX0, PX1), y = lin(lo, hi, PY1, PY0);
    const yt = ticks(lo, hi, 5), xt = ticks(0, p.eps, 4);

    svg.replaceChildren();
    if (cross !== null && cross > 0) svg.append(s("rect", { x: PX0, y: PY0, width: x(cross) - PX0, height: PY1 - PY0, class: "sm-shade" }));
    flipLabel(cross === null ? 0 : x(cross), x(p.delta));
    for (const t of yt.out) {
      svg.append(
        s("line", { x1: PX0 - 4, y1: y(t), x2: PX0, y2: y(t), class: "rx-s-mute", "stroke-width": 1 }),
        s("text", { x: PX0 - 7, y: y(t), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: fmt(t, yt.dec) }));
    }
    // The zero of the plain LSE is labelled in the row of the depth ticks, which give way to it.
    const mark = cross !== null && cross > 0 && !whole ? x(cross) : null;
    for (const t of xt.out) {
      if (mark !== null && Math.abs(x(t) - mark) < 30) continue;
      svg.append(
        s("line", { x1: x(t), y1: PY1, x2: x(t), y2: PY1 + 4, class: "rx-s-mute", "stroke-width": 1 }),
        s("text", { x: x(t), y: PY1 + 15, "text-anchor": "middle", class: "rx-mute rx-small", text: fmt(t, xt.dec) }));
    }
    svg.append(
      s("line", { x1: PX0, y1: PY1, x2: PX1, y2: PY1, class: "rx-s-mute", "stroke-width": 1 }),
      s("line", { x1: PX0, y1: PY0, x2: PX0, y2: PY1, class: "rx-s-mute", "stroke-width": 1 }),
      s("line", { x1: PX0, y1: y(0), x2: PX1, y2: y(0), class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "2 3" }),
      s("text", { x: (PX0 + PX1) / 2, y: H - 2, "text-anchor": "middle", class: "rx-mute rx-label", text: "violation depth δ" }),
      s("text", { x: 12, y: (PY0 + PY1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(PY0 + PY1) / 2})`, class: "rx-mute rx-label", text: "robustness" }));

    svg.append(s("path", { d: path(xs.map((d, k) => [x(d), y(bound[k])])), class: "rx-none rx-s-mute", "stroke-width": 1 }));
    SERIES.forEach((sr, i) => svg.append(s("path", { d: path(xs.map((d, k) => [x(d), y(ys[i][k])])), class: `rx-none ${sr.line}`, "stroke-width": sr.width, "stroke-dasharray": sr.dash || null })));

    if (mark !== null) {
      svg.append(
        s("line", { x1: mark, y1: y(0), x2: mark, y2: PY1, class: "sm-s-l", "stroke-width": 1, "stroke-dasharray": "2 2" }),
        s("path", { d: `M${mark} ${PY1 - 7} l4.5 7 h-9 z`, class: "sm-l" }),
        s("text", { x: mark, y: PY1 + 15, "text-anchor": "middle", class: "rx-ink rx-small", text: fmt(cross, 3) }));
    }

    const now = evaluate(p, p.delta), at = now.vals;
    const mx = x(p.delta);
    svg.append(
      s("line", { x1: mx, y1: PY0, x2: mx, y2: PY1, class: "rx-s-ink", "stroke-width": 1, "stroke-opacity": 0.55 }),
      s("text", { x: mx, y: PY0 - 4, "text-anchor": "middle", class: "rx-ink rx-small", text: "δ" }));
    SERIES.forEach((sr, i) => svg.append(s("circle", { cx: mx, cy: y(at[i]), r: 3.4, class: `${sr.dot} ${sr.line}`, "stroke-width": 1.5 })));

    const keys = [...SERIES, { label: "bound of Proposition 2", line: "rx-s-mute", width: 1 }];
    const ly = spread([...SERIES.map((_, i) => y(ys[i][GRID])), y(bound[GRID])], 12, PY0 + 4, PY1 - 2);
    keys.forEach((sr, i) => svg.append(
      s("line", { x1: PX1 + 5, y1: ly[i], x2: PX1 + 19, y2: ly[i], class: sr.line, "stroke-width": sr.width, "stroke-dasharray": sr.dash ? "4 2" : null }),
      s("text", { x: PX1 + 23, y: ly[i], "dominant-baseline": "central", class: "rx-ink rx-small", text: sr.label })));

    const hit = s("rect", { x: PX0, y: PY0, width: PX1 - PX0, height: PY1 - PY0, class: "rx-none", "pointer-events": "all" });
    hit.style.cursor = "ew-resize";
    svg.append(hit);

    const zero = cross === null || cross === 0 ? "plain LSE < 0 at every δ" : whole ? "plain LSE ≥ 0 at every δ" : `zero of plain LSE at δ ${fmt(cross, 3)}`;
    svg.setAttribute("aria-label", `Reported robustness of the until node against the violation depth δ from 0 to ${fmt(p.eps)}: exact value −δ, plain LSE, sound LSE, sparsemax, and the bound of Proposition 2. ${cross === null || cross === 0 ? "The plain LSE is negative at every depth." : `The plain LSE is nonnegative up to δ = ${fmt(cross, 3)}.`}`);
    readout.replaceChildren(
      h("span", { class: "rx-dim", text: `δ ${fmt(p.delta, 3)} · ` }),
      SERIES.map((sr, i) => `${sr.label} ${fmt(at[i], 3)}`).join(" · "),
      h("span", { class: "rx-dim", text: ` · e/ε ${fmt(now.e / p.eps)} · ${zero}` }));

    dIn.input.max = p.eps;
    dIn.input.step = p.eps / 200;
    [nIn, kIn, wIn, aIn, gapIn, epsIn, dIn].forEach((c) => c.sync());
  }

  draw();
}
