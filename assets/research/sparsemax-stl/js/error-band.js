// The error bands of paper 1, Proposition 1 and eq. (12), on the node of
// Fig. 3: k children at the extremum and N children a gap away from it. Both
// sparsemax lower extrema and the sound log-sum-exp lie in [exact - eps, exact];
// the plain log-sum-exp maximum lies above the exact maximum.

import { h, s, fmt, clamp, lin, path } from "../../common/js/base.js";
import { node, matchGamma, matchBeta } from "./ops.js";

// paper 1, Fig. 3: k = 10, N = 400, eps = 0.2
const START = { kind: "min", k: 10, n: 400, eps: 0.2, gap: 0.1 };
const NS = [10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000];
const GMAX = 0.5, STEPS = 125;

// Values of the node at one gap: k children at 0, and n children at +gap
// (minimum node) or -gap (maximum node). The exact extremum is 0.
export function values(kind, k, n, eps, gap) {
  const z = [...new Array(k).fill(0), ...new Array(n).fill(kind === "min" ? gap : -gap)];
  return {
    sm: node(kind, z, { name: "sparsemax", eps }).value,
    lse: node(kind, z, { name: "lse", eps }).value,
    plain: kind === "max" ? node(kind, z, { name: "lse-plain", eps }).value : null,
  };
}

// The gaps at which the curves are evaluated, with gamma / k added because the
// sparsemax value has a kink there.
export function gaps(k, n, eps) {
  const g = Array.from({ length: STEPS + 1 }, (_, i) => (i * GMAX) / STEPS);
  const kink = matchGamma(k + n, eps) / k;
  if (kink < GMAX) g.push(kink);
  return g.sort((a, b) => a - b);
}

const X0 = 58, X1 = 548, Y0 = 32, Y1 = 190;
const SERIES = [
  { key: "sm", name: "sparsemax", klass: "sm-s-q", dot: "sm-q" },
  { key: "lse", name: "sound LSE", klass: "sm-s-l", dot: "sm-l" },
  { key: "plain", name: "plain LSE", klass: "sm-s-l", dot: "sm-l", dash: "5 3" },
];

export function mount(root) {
  let { kind, k, n, eps, gap } = START;
  let curves = null;

  const svg = s("svg", { viewBox: "0 0 560 228", role: "img" });
  const readout = h("div", { class: "rx-readout" });

  const shown = [], inputs = {};
  const range = (label, attrs, get, set, redo = true) => {
    const out = h("span", { class: "rx-num" });
    const input = h("input", { type: "range", ...attrs, "aria-label": label });
    input.addEventListener("input", () => { set(Number(input.value)); if (redo) update(); else draw(); });
    shown.push(() => { out.textContent = get(); });
    inputs[label] = input;
    return h("label", {}, label, input, out);
  };
  const select = h("select", { "aria-label": "Node", onchange: () => { kind = select.value; update(); } },
    h("option", { value: "min", text: "minimum" }), h("option", { value: "max", text: "maximum" }));
  root.append(svg,
    h("div", { class: "rx-controls" },
      h("label", {}, "node", select),
      range("k", { min: 1, max: 30, step: 1, value: k }, () => k, (v) => { k = v; }),
      range("N", { min: 0, max: NS.length - 1, step: 1, value: NS.indexOf(n) }, () => n, (v) => { n = NS[v]; }),
      range("ε", { min: 0.05, max: 0.4, step: 0.01, value: eps }, () => fmt(eps, 2), (v) => { eps = v; }),
      range("gap Δ", { min: 0, max: GMAX, step: 0.005, value: gap }, () => fmt(gap, 3), (v) => { gap = v; }, false)),
    readout);

  const x = lin(0, GMAX, X0, X1);
  let y = null;

  // Dragging in the plot moves the gap at which the values are read. A touch
  // starts a drag on the marker itself, so that the page still scrolls.
  let dragging = false;
  const toGap = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { gx: q.x, gy: q.y, g: clamp(Number(((Math.round(((q.x - X0) / (X1 - X0)) * GMAX * 200)) / 200).toFixed(3)), 0, GMAX) };
  };
  svg.addEventListener("pointerdown", (e) => {
    const { gx, gy, g } = toGap(e);
    if (gy < Y0 - 6 || gy > Y1 + 6 || gx < X0 - 6 || gx > X1 + 6) return;
    if (e.pointerType === "touch" && !e.target.dataset?.drag) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
    gap = g;
    draw();
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) { gap = toGap(e).g; draw(); } });
  svg.addEventListener("pointerup", () => { dragging = false; });
  svg.addEventListener("pointercancel", () => { dragging = false; });

  function update() {
    const g = gaps(k, n, eps);
    curves = g.map((d) => ({ d, ...values(kind, k, n, eps, d) }));
    draw();
  }

  function axes() {
    const g = s("g", {});
    const top = kind === "max" ? 1.25 * eps : 0.25 * eps;
    y = lin(-1.2 * eps, top, Y1, Y0);
    const ext = kind === "max" ? "max" : "min";
    g.append(s("rect", { x: X0, y: y(0), width: X1 - X0, height: y(-eps) - y(0), class: "sm-shade" }));
    const ticks = kind === "max" ? [-eps, 0, eps] : [-eps, 0];
    for (const v of ticks) {
      g.append(
        s("line", { x1: X0 - 4, y1: y(v), x2: X0, y2: y(v), class: "rx-s-mute", "stroke-width": 1 }),
        s("text", { x: X0 - 7, y: y(v) + 3.5, "text-anchor": "end", class: "rx-ink rx-small", text: fmt(v, 2) })
      );
    }
    for (let v = 0; v <= GMAX + 1e-9; v += 0.1) {
      g.append(
        s("line", { x1: x(v), y1: Y1, x2: x(v), y2: Y1 + 4, class: "rx-s-mute", "stroke-width": 1 }),
        s("text", { x: x(v), y: Y1 + 15, "text-anchor": "middle", class: "rx-ink rx-small", text: fmt(v, 1) })
      );
    }
    g.append(
      s("path", { d: `M${X0} ${Y0}V${Y1}H${X1}`, class: "rx-none rx-s-mute", "stroke-width": 1 }),
      s("text", { x: (X0 + X1) / 2, y: Y1 + 31, "text-anchor": "middle", class: "rx-mute rx-label", text: "gap Δ" }),
      s("text", { x: X0 - 7, y: Y0 - 8, "text-anchor": "end", class: "rx-mute rx-label", text: "value" })
    );
    const kink = matchGamma(k + n, eps) / k;
    if (kink < GMAX) {
      g.append(s("line", { x1: x(kink), y1: Y0, x2: x(kink), y2: Y1, class: "rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "1 3" }));
      const near = Math.abs(x(kink) - x(Math.round(kink * 10) / 10)) < 16;
      g.append(s("text", { x: x(kink), y: Y1 + (near ? 27 : 15), "text-anchor": "middle", class: "rx-mute rx-small", text: "γ/k" }));
    }
    g.append(s("line", { x1: X0, y1: y(0), x2: X1, y2: y(0), class: "rx-s-ink", "stroke-width": 1.4 }));

    // legend row: line swatches with their names in ink, spaced in draw() once measured
    const legend = s("g", { "data-legend": "1" });
    const item = (swatch, text) => legend.append(s("g", {}, swatch, s("text", { x: 22, y: 14, class: "rx-ink rx-label", text })));
    item(s("line", { x1: 0, y1: 10, x2: 16, y2: 10, class: "rx-s-ink", "stroke-width": 1.4 }), `exact ${ext}`);
    item(s("rect", { x: 0, y: 5, width: 16, height: 10, class: "sm-shade" }), `[${ext} − ε, ${ext}]`);
    for (const se of SERIES) {
      if (se.key === "plain" && kind !== "max") continue;
      item(s("line", { x1: 0, y1: 10, x2: 16, y2: 10, class: se.klass, "stroke-width": 2, "stroke-dasharray": se.dash || null }), se.name);
    }
    g.append(legend);
    return g;
  }

  function draw() {
    shown.forEach((f) => f());
    if (Number(inputs["gap Δ"].value) !== gap) inputs["gap Δ"].value = gap;
    const at = values(kind, k, n, eps, gap);
    const g = axes();
    const live = SERIES.filter((se) => at[se.key] !== null);
    for (const se of live) {
      g.append(s("path", { d: path(curves.map((c) => [x(c.d), y(c[se.key])])), class: `rx-none ${se.klass}`, "stroke-width": 2, "stroke-dasharray": se.dash || null, "stroke-linejoin": "round" }));
    }
    g.append(s("line", { x1: x(gap), y1: Y0, x2: x(gap), y2: Y1, class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "3 3" }));
    g.append(s("rect", { x: x(gap) - 12, y: Y0, width: 24, height: Y1 - Y0, class: "rx-none", "pointer-events": "all", "data-drag": "1", style: "cursor: ew-resize; touch-action: none" }));
    for (const se of live) g.append(s("circle", { cx: x(gap), cy: y(at[se.key]), r: 3.6, class: se.dot }));
    svg.replaceChildren(g);
    let lx = X0 + 10;
    for (const it of svg.querySelector("[data-legend]").children) {
      it.setAttribute("transform", `translate(${lx} 0)`);
      lx += 22 + it.lastChild.getComputedTextLength() + 20;
    }

    const m = k + n;
    // The exact extremum is 0: the lower bounds err below it, the plain LSE above it.
    const err = (se, v) => (se.key === "plain" ? `${fmt(v / eps, 2)}ε above` : `${fmt(-v / eps, 2)}ε below`);
    const parts = live.map((se) => `${se.name} ${fmt(at[se.key], 4)}, ${err(se, at[se.key])}`);
    readout.replaceChildren(
      `Δ ${fmt(gap, 3)} · m ${m} · γ ${fmt(matchGamma(m, eps), 4)} · β ${fmt(matchBeta(m, eps), 2)}`, h("br"),
      [`exact ${kind} 0`, ...parts].join(" · ")
    );
    svg.setAttribute("aria-label", `Value of a ${kind === "max" ? "maximum" : "minimum"} node with ${k} children at the extremum and ${n} children a gap Δ away, against Δ, at ε ${fmt(eps, 2)}. At Δ ${fmt(gap, 3)}: ${parts.join("; ")}.`);
  }

  update();
}
