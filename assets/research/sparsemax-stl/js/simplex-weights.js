// The minimum over nine samples, three per class, on the simplex of the class
// weights (paper 1, eqs. (5) to (7) and Fig. 1). The sparsemax gradient is the
// Euclidean projection of -z / gamma onto the simplex; the sound log-sum-exp
// and the generalized-mean robustness weights are drawn beside it.

import { h, s, uid, fmt, clamp } from "../../common/js/base.js";
import { node, sparsemax, matchGamma } from "./ops.js";

const NAMES = ["approach", "in the zone", "waiting"];
const START = [0.25, -0.02, 0.04]; // paper 1, Fig. 1(a): margins from the zone
const EPS = 0.07; // paper 1, Fig. 1: worst-case error per node
const ZMIN = -0.3, ZMAX = 0.5;
const GMR = { name: "gmr", p: -10, q: 10 };
const PER = 3; // paper 1, Fig. 1(a): three samples per class

const sum = (w) => w.reduce((a, b) => a + b, 0);
export const samples = (z) => z.flatMap((v) => new Array(PER).fill(v));
const perClass = (w) => [0, 1, 2].map((c) => sum(w.slice(c * PER, (c + 1) * PER)));

// Everything the figure draws for class values z at worst-case error eps, from
// the operators of ops.js on the nine samples, with the weights summed per
// class. With equal samples in a class, those sums are the projection onto the
// triangle of the class sums of -z / gamma, that is of -PER z_c / gamma; y is
// that point moved along the all-ones direction into the plane of the simplex.
export function weights(z, eps) {
  const z9 = samples(z);
  const res = (spec) => {
    const r = node("min", z9, spec);
    return { ...r, weights: perClass(r.weights) };
  };
  const sm = res({ name: "sparsemax", eps }), lse = res({ name: "lse", eps }), gmr = res(GMR);
  const { theta } = sparsemax(z9.map((v) => -v), sm.gamma);
  const u = z.map((v) => (-PER * v) / sm.gamma);
  const shift = (1 - sum(u)) / 3;
  return {
    gamma: sm.gamma, beta: lse.beta, sm, lse, gmr,
    cut: -theta, // a sample at or above it gets sparsemax weight 0
    y: u.map((v) => v + shift),
    exact: Math.min(...z),
  };
}

// The triangle: the zone sample at the top, a similarity of the plane sum p = 1.
const SIDE = 168, CX = 122, TOP = 34;
const V = [[CX - SIDE / 2, TOP + (SIDE * Math.sqrt(3)) / 2], [CX, TOP], [CX + SIDE / 2, TOP + (SIDE * Math.sqrt(3)) / 2]];
export const toPlane = (b) => [0, 1].map((d) => b[0] * V[0][d] + b[1] * V[1][d] + b[2] * V[2][d]);
const fromPlane = ([x, y]) => {
  const [[x0, y0], [x1, y1], [x2, y2]] = V;
  const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / det;
  const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / det;
  return [a, b, 1 - a - b];
};
const PANEL = { x0: 2, y0: 4, x1: 246, y1: 200 };

// Where the segment from a (inside the panel) toward b leaves the panel, or b.
function clip(a, b) {
  let t = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [k, lo, hi] of [[0, PANEL.x0, PANEL.x1], [1, PANEL.y0, PANEL.y1]]) {
    if (d[k] > 0) t = Math.min(t, (hi - a[k]) / d[k]);
    if (d[k] < 0) t = Math.min(t, (lo - a[k]) / d[k]);
  }
  return { end: [a[0] + t * d[0], a[1] + t * d[1]], cut: t < 1 };
}

function arrow(a, b, klass) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 8) return null;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const head = `M${b[0] - 6 * ux - 3.5 * uy} ${b[1] - 6 * uy + 3.5 * ux}L${b[0]} ${b[1]}L${b[0] - 6 * ux + 3.5 * uy} ${b[1] - 6 * uy - 3.5 * ux}`;
  return s("path", { d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}${head}`, class: `rx-none ${klass}`, "stroke-width": 1 });
}

const mark = {
  sm: (x, y) => s("circle", { cx: x, cy: y, r: 4.2, class: "sm-q" }),
  lse: (x, y) => s("rect", { x: x - 4.6, y: y - 4.6, width: 9.2, height: 9.2, class: "sm-l" }),
  gmr: (x, y) => s("path", { d: `M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z`, class: "sm-g" }),
};
const ROWS = [
  { key: "sm", name: "sparsemax", klass: "sm-q" },
  { key: "lse", name: "sound LSE", klass: "sm-l" },
  { key: "gmr", name: "GMR", sub: "(−10, 10)", klass: "sm-g" },
];

export function mount(root) {
  let z = [...START], eps = EPS;
  const clipId = uid("sm-simplex-clip");

  const svg = s("svg", { viewBox: "0 0 560 206", role: "img" });
  const readout = h("div", { class: "rx-readout" });

  const sliders = [];
  const slider = (label, min, max, value, set) => {
    const out = h("span", { class: "rx-num" });
    const input = h("input", { type: "range", min, max, step: 0.01, value, "aria-label": label });
    input.addEventListener("input", () => { set(Number(input.value)); draw(); });
    sliders.push({ input, out });
    return h("label", {}, label, input, out);
  };
  const controls = h("div", { class: "rx-controls" },
    ...NAMES.map((n, i) => slider(`${n} z`, ZMIN, ZMAX, z[i], (v) => { z[i] = v; })),
    slider("ε", 0.01, 0.3, eps, (v) => { eps = v; }));
  root.append(svg, controls, readout);

  // Dragging -z / gamma moves z along the plane and keeps the mean of z. A
  // touch starts a drag on the point itself, so that the page still scrolls.
  let dragging = false;
  const at = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  };
  const setFromPointer = (e) => {
    const q = at(e), y = fromPlane([q.x, q.y]);
    const mean = sum(z) / 3, g = matchGamma(3 * PER, eps) / PER;
    z = y.map((v) => clamp(Math.round((mean - g * (v - 1 / 3)) * 1000) / 1000, ZMIN, ZMAX));
    draw();
  };
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" && !e.target.dataset?.drag) return;
    if (at(e).x > PANEL.x1) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
    setFromPointer(e);
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) setFromPointer(e); });
  svg.addEventListener("pointerup", () => { dragging = false; });
  svg.addEventListener("pointercancel", () => { dragging = false; });

  function drawSimplex(r) {
    const g = s("g", {});
    g.append(s("defs", {}, s("clipPath", { id: clipId }, s("rect", { x: PANEL.x0, y: PANEL.y0, width: PANEL.x1 - PANEL.x0, height: PANEL.y1 - PANEL.y0 }))));
    g.append(s("rect", { x: PANEL.x0, y: PANEL.y0, width: PANEL.x1 - PANEL.x0, height: PANEL.y1 - PANEL.y0, class: "rx-none", "pointer-events": "all", style: "cursor: crosshair" }));
    g.append(s("path", { d: `M${V[0]}L${V[1]}L${V[2]}Z`, class: "sm-shade rx-s-mute", "stroke-width": 1 }));
    const c = toPlane([1 / 3, 1 / 3, 1 / 3]);
    g.append(s("circle", { cx: c[0], cy: c[1], r: 2, class: "rx-mute" }));

    const Y = toPlane(r.y), P = toPlane(r.sm.weights), L = toPlane(r.lse.weights);
    const far = Math.hypot(Y[0] - P[0], Y[1] - P[1]);
    const clipped = s("g", { "clip-path": `url(#${clipId})` });
    if (far > 1) clipped.append(s("circle", { cx: Y[0], cy: Y[1], r: far, class: "rx-none sm-s-q", "stroke-width": 0.8, "stroke-opacity": 0.35 }));
    g.append(clipped);
    const push = arrow(c, clip(c, Y).end, "rx-s-mute");
    if (push) g.append(push);
    const drop = clip(P, Y);
    if (far > 1) g.append(s("path", { d: `M${P[0]} ${P[1]}L${drop.end[0]} ${drop.end[1]}`, class: "rx-none sm-s-q", "stroke-width": 1.3, "stroke-dasharray": "4 3" }));

    const sumG = sum(r.gmr.weights);
    const G = sumG > 0 ? toPlane(r.gmr.weights.map((v) => v / sumG)) : null;
    if (G) g.append(mark.gmr(...G));
    g.append(mark.lse(...L), mark.sm(...P));
    if (!drop.cut) {
      g.append(s("circle", { cx: Y[0], cy: Y[1], r: 6.5, class: "rx-none sm-s-q", "stroke-width": 1.5 }));
      g.append(s("circle", { cx: Y[0], cy: Y[1], r: 13, class: "rx-none", "pointer-events": "all", "data-drag": "1", style: "cursor: grab; touch-action: none" }));
    }

    // Labels go on top. Each takes the first candidate spot clear of the marks
    // and of the labels placed before it, or else the spot with least overlap;
    // -z/gamma is placed first.
    const pad = ([x, y], d) => [x - d, y - d, x + d, y + d];
    const taken = [pad(P, 5), pad(L, 6), ...(G ? [pad(G, 8)] : []), ...(drop.cut ? [] : [pad(Y, 8)])];
    const probe = s("text", { x: 0, y: 0 });
    const label = (text, klass, cands) => {
      probe.setAttribute("class", klass);
      probe.textContent = text;
      svg.append(probe);
      const bb = probe.getBBox();
      probe.remove();
      const box = ([x, y, a]) => {
        const x0 = a === "end" ? x - bb.width : a === "middle" ? x - bb.width / 2 : x;
        return [x0 - 4, y + bb.y - 1, x0 + bb.width + 4, y + bb.y + bb.height + 1];
      };
      const cost = (b) => taken.reduce((acc, o) => acc + Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) * Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1])),
        100 * (Math.max(0, -b[0]) + Math.max(0, b[2] - PANEL.x1 - 4) + Math.max(0, -b[1]) + Math.max(0, b[3] - 206)));
      let pick = cands[0], best = Infinity;
      for (const cd of cands) {
        const v = cost(box(cd));
        if (v < best) { best = v; pick = cd; }
        if (v === 0) break;
      }
      taken.push(box(pick));
      g.append(s("text", { x: pick[0], y: pick[1], "text-anchor": pick[2], class: klass, text,
        stroke: "var(--rx-surface)", "stroke-width": 3, "stroke-linejoin": "round", "paint-order": "stroke" }));
    };
    const around = ([x, y], d) => [[x + d, y - 6, "start"], [x - d, y - 6, "end"], [x + d, y + 13, "start"], [x - d, y + 13, "end"],
      [x, y - d - 3, "middle"], [x, y + d + 11, "middle"], [x + d + 4, y + 4, "start"], [x - d - 4, y + 4, "end"]];
    let zc = around(Y, 12);
    if (drop.cut) {
      // along the dashed segment, back from where it leaves the panel
      const [ex, ey] = drop.end, len = Math.hypot(ex - P[0], ey - P[1]);
      const ux = (P[0] - ex) / len, uy = (P[1] - ey) / len;
      zc = [];
      for (const back of [6, 18, 30, 42, 54, 66]) {
        if (back > len - 12) break;
        const ax = ex + back * ux, ay = ey + back * uy;
        zc.push(...around([ax, ay], 10));
      }
      zc.push(...around(drop.end, 12));
    }
    label("−z/γ", "rx-ink rx-label", zc);
    const [A, Z, W] = V;
    label(NAMES[1], "rx-ink rx-label", [[Z[0], Z[1] - 13, "middle"], [Z[0] + 11, Z[1] + 1, "start"], [Z[0] - 11, Z[1] + 1, "end"],
      [Z[0] + 12, Z[1] - 10, "start"], [Z[0] - 12, Z[1] - 10, "end"], [Z[0] + 16, Z[1] + 13, "start"], [Z[0] - 16, Z[1] + 13, "end"],
      [Z[0] + 30, Z[1] - 10, "start"], [Z[0] - 30, Z[1] - 10, "end"]]);
    label(NAMES[0], "rx-ink rx-label", [[A[0], A[1] + 21, "middle"], [A[0] + 6, A[1] + 19, "start"], [A[0] - 10, A[1] + 4, "end"],
      [A[0] - 8, A[1] - 10, "end"], [A[0] + 26, A[1] + 19, "start"], [A[0] - 10, A[1] + 19, "end"], [A[0] + 44, A[1] + 19, "start"]]);
    label(NAMES[2], "rx-ink rx-label", [[W[0], W[1] + 21, "middle"], [W[0] - 6, W[1] + 19, "end"], [W[0] + 10, W[1] + 4, "start"],
      [W[0] + 8, W[1] - 10, "start"], [W[0] - 26, W[1] + 19, "end"], [W[0] + 10, W[1] + 19, "start"], [W[0] - 44, W[1] + 19, "end"]]);
    if (G) label(`sum ${fmt(sumG, 2)}`, "rx-ink rx-small", [...around(G, 13), ...around(G, 21)]);
    label("equal weights", "rx-mute rx-small", [[c[0], c[1] + 15, "middle"], [c[0], c[1] - 9, "middle"], [c[0] - 10, c[1] + 3, "end"],
      [c[0] + 10, c[1] + 3, "start"], [c[0], c[1] + 28, "middle"], [c[0], c[1] - 22, "middle"]]);
    return g;
  }

  function drawTable(r) {
    const g = s("g", {});
    const X0 = 256, CELL = [342, 394, 446], SUM = 506, BW = 44;
    NAMES.forEach((n, i) => g.append(s("text", { x: CELL[i], y: 14, class: "rx-mute rx-small", text: n })));
    g.append(s("text", { x: SUM, y: 14, class: "rx-mute rx-small", text: "sum" }));
    ROWS.forEach((row, j) => {
      const top = 24 + j * 34, w = r[row.key].weights;
      g.append(mark[row.key](X0 + 5, top + 13), s("text", { x: X0 + 16, y: top + 17, class: "rx-ink rx-label", text: row.name }));
      if (row.sub) g.append(s("text", { x: X0 + 16, y: top + 29, class: "rx-mute rx-small", text: row.sub }));
      w.forEach((v, i) => g.append(
        s("text", { x: CELL[i], y: top + 11, class: "rx-ink rx-small", text: v === 0 ? "0" : fmt(v, 2) }),
        s("rect", { x: CELL[i], y: top + 16, width: BW, height: 8, class: "rx-blank" }),
        s("rect", { x: CELL[i], y: top + 16, width: Math.max(0, v) * BW, height: 8, class: row.klass })
      ));
      const total = sum(w);
      g.append(s("text", { x: SUM, y: top + 23, class: "rx-ink rx-small", text: total === 0 ? "0" : fmt(total, 2) }));
    });

    // the three values of the nine-sample minimum beside the exact minimum, on one axis
    const vals = ROWS.map((row) => r[row.key].value);
    const lo0 = Math.min(r.exact - eps, ...vals), hi0 = Math.max(r.exact, ...vals), pad = 0.08 * (hi0 - lo0);
    const A0 = 342, A1 = 490, lo = lo0 - pad, hi = hi0 + pad;
    const x = (v) => A0 + ((v - lo) / (hi - lo)) * (A1 - A0);
    const Y0 = 132, ROW = 13, AX = Y0 + 3 * ROW + 2;
    g.append(
      s("rect", { x: x(r.exact - eps), y: Y0, width: x(r.exact) - x(r.exact - eps), height: AX - Y0, class: "sm-shade" }),
      s("line", { x1: x(r.exact), y1: Y0 - 2, x2: x(r.exact), y2: AX, class: "rx-s-ink", "stroke-width": 1.2 }),
      s("line", { x1: A0, y1: AX, x2: A1, y2: AX, class: "rx-s-mute", "stroke-width": 1 }),
      s("text", { x: X0 + 16, y: Y0 + 22, class: "rx-mute rx-label", text: "value" })
    );
    ROWS.forEach((row, j) => {
      const yy = Y0 + ROW / 2 + j * ROW;
      g.append(mark[row.key](x(vals[j]), yy), s("text", { x: 556, y: yy + 3.5, "text-anchor": "end", class: "rx-ink rx-num", text: fmt(vals[j], 3) }));
    });
    const ex = x(r.exact), toLeft = ex > (A0 + A1) / 2;
    g.append(s("text", { x: ex + (toLeft ? 3 : -3), y: AX + 13, "text-anchor": toLeft ? "end" : "start", class: "rx-ink rx-small", text: `min z ${fmt(r.exact, 3)}` }));
    const be = x(r.exact - eps);
    if (Math.abs(ex - be) > 82) g.append(s("text", { x: be, y: AX + 13, "text-anchor": "middle", class: "rx-mute rx-small", text: "min z − ε" }));
    return g;
  }

  function draw() {
    const r = weights(z, eps);
    sliders.forEach(({ input, out }, i) => {
      const v = i < 3 ? z[i] : eps;
      if (Number(input.value) !== v) input.value = v;
      out.textContent = fmt(v, 2);
    });
    svg.replaceChildren(drawSimplex(r), drawTable(r));
    const vec = (w) => `(${w.map((v) => fmt(v, 3)).join(", ")})`;
    svg.setAttribute("aria-label", `The simplex of class weights at the minimum over nine samples, three per class, with values ${z.map((v) => fmt(v, 2)).join(", ")} at ε ${fmt(eps, 2)}. Sparsemax class weights ${vec(r.sm.weights)}, sound LSE ${vec(r.lse.weights)}, GMR ${vec(r.gmr.weights)}.`);
    readout.replaceChildren(
      `${3 * PER} samples, ${PER} per class · γ ${fmt(r.gamma, 3)} · β ${fmt(r.beta, 1)} · weight zero at z ≥ ${fmt(r.cut, 4)}`, h("br"),
      `sparsemax ${vec(r.sm.weights)} · sound LSE ${vec(r.lse.weights)} · GMR ${vec(r.gmr.weights)}`
    );
  }

  draw();
}
