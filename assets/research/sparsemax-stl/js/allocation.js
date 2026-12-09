// Gradient allocation at equal error (paper 1, Theorem 2 and Corollary 1).
// A minimum node with k entries at 0 and N entries a gap Δ above them, as in
// Fig. 3, with sparsemax and the sound log-sum-exp matched to the same
// worst-case error ε by eq. (15). Every curve is the weight returned by the
// operators on the full vector of k + N entries, so that it can be read
// against eq. (16); the reference lines are the limits of eq. (17).

import { h, s, uid, fmt, lin, logScale, path } from "../../common/js/base.js";
import { node, matchBeta, matchGamma } from "./ops.js";

const NMIN = 10, NMAX = 10000, DMAX = 0.5, FLOOR = 1e-8;
const MX0 = 50, MX1 = 298, PX0 = 404, PX1 = 548, Y0 = 18, Y1 = 170;
const xN = logScale(NMIN, NMAX, MX0, MX1), yW = lin(0, 1.1, Y1, Y0);
const xD = lin(0, DMAX, PX0, PX1), yP = logScale(FLOOR, 1, Y1, Y0);
const SAMPLES = [...new Set(Array.from({ length: 64 }, (_, i) => Math.round(NMIN * (NMAX / NMIN) ** (i / 63))))];
const HALO = { stroke: "var(--rx-surface)", "stroke-width": 3, "paint-order": "stroke", "stroke-linejoin": "round" };

// The N slider runs on a logarithmic scale in thousandths of the three decades.
const toN = (u) => Math.round(NMIN * (NMAX / NMIN) ** (u / 1000));
const toU = (n) => Math.round((1000 * Math.log10(n / NMIN)) / 3);

function pair(k, n, gap, eps) {
  const z = new Array(k + n).fill(gap).fill(0, 0, k);
  return [node("min", z, { name: "sparsemax", eps }), node("min", z, { name: "lse", eps })];
}
const head = (w, k) => w.slice(0, k).reduce((a, b) => a + b, 0);

// A weight of exactly zero has no place on a logarithmic axis: the curve drops
// below the floor at the first zero and ends there.
function logCurve(pts) {
  const out = [];
  for (const [d, w] of pts) {
    out.push([xD(d), yP(Math.max(w, 1e-14))]);
    if (w <= 0) break;
  }
  return path(out);
}

const tick = (x1, y1, x2, y2) => s("line", { x1, y1, x2, y2, class: "rx-s-mute", "stroke-width": 0.8 });
const label = (x, y, text, attrs = {}) => s("text", { x, y, class: "rx-mute rx-small", text, ...attrs });
const item = (...kids) => h("span", { style: "white-space: nowrap" }, ...kids);
const limitText = (v) => (v === 0 || v === 1 ? String(v) : fmt(v, 3));

export function mount(root) {
  // slider units: Δ/ε in twentieths, ε in hundredths
  let k = 10, r = 10, e = 20, n = 400, pending = false, drag = false;
  let curves = null, curvesKey = "", side = null, sideKey = "";

  const clipMain = uid("sm-alloc-main"), clipSide = uid("sm-alloc-side");
  const svg = s("svg", { viewBox: "0 0 560 212", role: "img" },
    s("defs", {},
      s("clipPath", { id: clipMain }, s("rect", { x: MX0, y: Y0 - 2, width: MX1 - MX0, height: Y1 - Y0 + 4 })),
      s("clipPath", { id: clipSide }, s("rect", { x: PX0, y: Y0, width: PX1 - PX0, height: Y1 - Y0 }))));
  const layer = s("g", {});
  const hit = s("rect", { x: MX0 - 6, y: Y0, width: MX1 - MX0 + 12, height: Y1 - Y0, class: "rx-none", "pointer-events": "all", style: "cursor: ew-resize; touch-action: pan-y" });
  svg.append(layer, hit);

  const readout = h("div", { class: "rx-readout" });
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; draw(); });
  };

  function slider(name, aria, min, max, value, set) {
    const out = h("span", { class: "rx-ink" });
    const input = h("input", { type: "range", min, max, step: 1, value, "aria-label": aria, oninput: () => { set(+input.value); schedule(); } });
    return { el: h("label", {}, name, input, out), out, input };
  }
  const kIn = slider("k", "Number k of entries at the minimum", 1, 30, k, (v) => { k = v; });
  const rIn = slider("Δ/ε", "Gap Δ in units of ε", 1, 40, r, (v) => { r = v; });
  const eIn = slider("ε", "Worst-case error ε per node", 5, 40, e, (v) => { e = v; });
  const nIn = slider("N", "Number N of other entries at the marker", 0, 1000, toU(n), (v) => { n = toN(v); });

  root.append(svg,
    h("div", { class: "rx-key" }, h("span", { class: "kq", text: "sparsemax" }), h("span", { class: "kl", text: "sound LSE" })),
    h("div", { class: "rx-controls" }, kIn.el, rIn.el, eIn.el, nIn.el),
    readout);

  function fromPointer(ev) {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const u = Math.max(0, Math.min(1, (p.x - MX0) / (MX1 - MX0)));
    n = Math.round(NMIN * (NMAX / NMIN) ** u);
    nIn.input.value = toU(n);
    schedule();
  }
  hit.addEventListener("pointerdown", (ev) => { drag = true; hit.setPointerCapture(ev.pointerId); fromPointer(ev); });
  hit.addEventListener("pointermove", (ev) => { if (drag) fromPointer(ev); });
  hit.addEventListener("pointerup", () => { drag = false; });
  hit.addEventListener("pointercancel", () => { drag = false; });

  function axes() {
    const g = [];
    g.push(tick(MX0, Y0, MX0, Y1), tick(MX0, Y1, MX1, Y1), tick(PX0, Y0, PX0, Y1), tick(PX0, Y1, PX1, Y1));
    for (let d = 1; d <= 4; d++) {
      const x = xN(10 ** d);
      g.push(tick(x, Y1, x, Y1 + 4), label(x, Y1 + 14, d === 1 ? "10" : `10${"¹²³⁴"[d - 1]}`, { "text-anchor": "middle" }));
      if (d < 4) for (let j = 2; j < 10; j++) g.push(tick(xN(j * 10 ** d), Y1, xN(j * 10 ** d), Y1 + 2));
    }
    for (const v of [0, 0.5, 1]) g.push(tick(MX0 - 4, yW(v), MX0, yW(v)), label(MX0 - 6, yW(v), String(v), { "text-anchor": "end", "dominant-baseline": "central" }));
    for (const v of [0, 0.2, 0.4]) g.push(tick(xD(v), Y1, xD(v), Y1 + 4), label(xD(v), Y1 + 14, String(v), { "text-anchor": "middle" }));
    for (let p = 0; p >= -8; p--) {
      const y = yP(10 ** p), major = p % 4 === 0;
      g.push(tick(PX0 - (major ? 4 : 2), y, PX0, y));
      if (major) g.push(label(PX0 - 6, y, p === 0 ? "1" : `10⁻${-p}`, { "text-anchor": "end", "dominant-baseline": "central" }));
    }
    const mid = (Y0 + Y1) / 2;
    g.push(
      label((MX0 + MX1) / 2, Y1 + 32, "number N of other entries", { class: "rx-mute rx-label", "text-anchor": "middle" }),
      label(14, mid, "weight on the k entries", { class: "rx-mute rx-label", "text-anchor": "middle", transform: `rotate(-90 14 ${mid})` }),
      label(PX0 - 32, mid, "weight per entry", { class: "rx-mute rx-label", "text-anchor": "middle", transform: `rotate(-90 ${PX0 - 32} ${mid})` }));
    return g;
  }

  // Thin neutral lines at the limits of eq. (17), labelled to the right of the
  // plot; labels closer than a line height are pushed apart.
  function limits(k, r) {
    const wq = Math.min(1, (k * r) / 40);
    const wl = r < 20 ? 0 : r === 20 ? k / (k + 1) : 1;
    const g = [label(MX1 + 8, Y0 - 6, "N → ∞")];
    const rows = Math.abs(wq - wl) < 1e-12 ? [[wq, ["sm-s-q", "sm-s-l"]]] : [[wq, ["sm-s-q"]], [wl, ["sm-s-l"]]];
    rows.sort((a, b) => a[0] - b[0]);
    let below = Infinity;
    for (const [v, marks] of rows) {
      g.push(s("line", { x1: MX0, y1: yW(v), x2: MX1 + 4, y2: yW(v), class: "rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "1.5 2.5" }));
      const y = Math.min(yW(v), below - 11);
      below = y;
      marks.forEach((m, i) => g.push(s("line", { x1: MX1 + 8 + i * 12, y1: y, x2: MX1 + 17 + i * 12, y2: y, class: m, "stroke-width": 2 })));
      g.push(label(MX1 + 12 + marks.length * 12, y, limitText(v), { class: "rx-ink rx-small", "dominant-baseline": "central" }));
    }
    return g;
  }

  function draw() {
    const eps = e / 100, gap = (r / 20) * eps;
    const key = `${k} ${r} ${e}`;
    if (key !== curvesKey) {
      curves = SAMPLES.map((nn) => { const [q, l] = pair(k, nn, gap, eps); return [nn, head(q.weights, k), head(l.weights, k)]; });
      curvesKey = key;
    }
    const gamma = matchGamma(k + n, eps), beta = matchBeta(k + n, eps), edge = gamma / k;
    const skey = `${k} ${e} ${n}`;
    if (skey !== sideKey) {
      const ds = Array.from({ length: 41 }, (_, i) => (i * DMAX) / 40);
      // the sparsemax weight on an other entry falls linearly to zero at γ/k;
      // samples closing in on γ/k carry the curve down to the floor
      if (edge < DMAX) { for (let j = 1; j <= 9; j++) ds.push(edge * (1 - 10 ** -j)); ds.push(edge); }
      ds.sort((a, b) => a - b);
      side = ds.map((d) => { const [q, l] = pair(k, n, d, eps); return [d, q.weights[0], q.weights[k], l.weights[0], l.weights[k]]; });
      sideKey = skey;
    }
    const [qn, ln] = pair(k, n, gap, eps);
    const wq = head(qn.weights, k), wl = head(ln.weights, k);

    const g = axes();
    g.push(...limits(k, r));

    const main = s("g", { "clip-path": `url(#${clipMain})` },
      s("path", { d: path(curves.map(([nn, , w]) => [xN(nn), yW(w)])), class: "rx-none sm-s-l", "stroke-width": 1.8 }),
      s("path", { d: path(curves.map(([nn, w]) => [xN(nn), yW(w)])), class: "rx-none sm-s-q", "stroke-width": 1.8 }));
    const xm = xN(n);
    g.push(main,
      s("line", { x1: xm, y1: Y0 - 2, x2: xm, y2: Y1, class: "rx-s-ink", "stroke-width": 1, "stroke-opacity": 0.5 }),
      s("circle", { cx: xm, cy: yW(wl), r: 3.5, class: "sm-l", stroke: "var(--rx-surface)", "stroke-width": 1 }),
      s("circle", { cx: xm, cy: yW(wq), r: 3.5, class: "sm-q", stroke: "var(--rx-surface)", "stroke-width": 1 }),
      // near the right edge the label moves inside the plot, clear of the N → ∞ column
      xm > MX1 - 40
        ? label(xm - 4, Y0 + 5, `N = ${n}`, { class: "rx-ink rx-small", "text-anchor": "end", ...HALO })
        : label(xm, Y0 - 6, `N = ${n}`, { class: "rx-ink rx-small", "text-anchor": xm < MX0 + 24 ? "start" : "middle" }));

    const col = (i) => side.map((row) => [row[0], row[i]]);
    const sideG = s("g", { "clip-path": `url(#${clipSide})` },
      s("path", { d: logCurve(col(4)), class: "rx-none sm-s-l", "stroke-width": 0.9 }),
      s("path", { d: logCurve(col(2)), class: "rx-none sm-s-q", "stroke-width": 0.9 }),
      s("path", { d: logCurve(col(3)), class: "rx-none sm-s-l", "stroke-width": 1.8 }),
      s("path", { d: logCurve(col(1)), class: "rx-none sm-s-q", "stroke-width": 1.8 }));
    g.push(sideG, label((PX0 + PX1) / 2, Y1 + 32, `gap Δ at N = ${n}`, { class: "rx-mute rx-label", "text-anchor": "middle" }));
    if (edge <= DMAX) {
      g.push(
        s("line", { x1: xD(edge), y1: Y0, x2: xD(edge), y2: Y1, class: "rx-s-mute", "stroke-width": 0.9, "stroke-dasharray": "1.5 2" }),
        label(xD(edge), Y0 - 6, "γ/k", { class: "rx-ink rx-small", "text-anchor": "middle" }));
    }
    if (gap <= DMAX) {
      g.push(
        s("line", { x1: xD(gap), y1: Y0, x2: xD(gap), y2: Y1, class: "rx-s-ink", "stroke-width": 0.8, "stroke-opacity": 0.45 }),
        label(xD(gap) + 3, Y1 - 4, "Δ", { class: "rx-ink rx-small", ...HALO }));
    }
    // "minimal" above the plateau of the two thick curves at the right edge,
    // or below it when it would meet the γ/k label in the row above the plot
    const top = yP(Math.max(side.at(-1)[1], side.at(-1)[3]));
    const clash = top < Y0 + 7 && edge <= DMAX && xD(edge) > PX1 - 48;
    g.push(label(PX1, clash ? yP(Math.min(side.at(-1)[1], side.at(-1)[3])) + 11 : top - 4, "minimal", { "text-anchor": "end", ...HALO }));
    // "other" beside the thin LSE curve where it crosses the middle of the axis
    const mid = side.find((row) => row[4] <= 10 ** -4.5);
    if (mid && mid[0] <= 0.38) g.push(label(xD(mid[0]) + 5, yP(mid[4]) - 3, "other", HALO));
    else g.push(label(PX1, Math.min(Y1 - 14, yP(Math.max(side.at(-1)[4], FLOOR)) + 12), "other", { "text-anchor": "end", ...HALO }));

    layer.replaceChildren(...g);

    kIn.out.textContent = k;
    rIn.out.textContent = fmt(r / 20, 2);
    eIn.out.textContent = fmt(eps, 2);
    nIn.out.textContent = n;
    const reached = k * gap >= gamma;
    svg.setAttribute("aria-label", `Weight on the ${k} minimal entries against the number N of other entries at a gap Δ = ${fmt(r / 20, 2)}ε, ε = ${fmt(eps, 2)}: at N = ${n}, sparsemax ${fmt(wq, 3)} and sound LSE ${fmt(wl, 3)}. Beside it, the weight on one minimal entry and on one other entry against the gap Δ at N = ${n}; the sparsemax weight on an other entry is zero from γ/k = ${fmt(edge, 3)}.`);
    readout.replaceChildren(...[
      item(`N ${n}`),
      item("W", h("sub", { text: "Q" }), ` ${fmt(wq, 4)}`),
      item("W", h("sub", { text: "L" }), ` ${fmt(wl, 4)}`),
      item(h("span", { class: "rx-dim", text: `γ ${fmt(gamma, 4)}` })),
      item(h("span", { class: "rx-dim", text: `β ${fmt(beta, 2)}` })),
      item(`Δ ≥ γ/k ${reached}`),
      item(`min{1, kΔ/γ} ${fmt(Math.min(1, (k * gap) / gamma), 4)}`),
    ].flatMap((x, i) => (i ? [" · ", x] : [x])));
  }

  draw();
}
