// Why one number per wire is not enough (arXiv 2610.04662,
// sections/5-theory.tex:2-10). Left: the (m, q) plane of a random trit,
// with a point the reader moves. Right: AND with a constant Unknown, once as
// the scalar surrogate p∧(x, 0) and once through the two-moment rule.
//
// A scalar x matches every random trit with mean x, whose q can be anything
// from |x| to 1, so the two-moment result for "the same input" is a range.
// The figure draws that range as a band.

import { h, s, fmt } from "./core.js";
import { and, probs, UNKNOWN } from "./moment-wires.js";

const START = [50, 50]; // (m, q) in hundredths: half True, half Unknown, where p∧(x, 0) peaks
const PRESETS = [["F", "False", -100, 100], ["U", "Unknown", 0, 0], ["T", "True", 100, 100], ["even T/F mix", "an even mix of True and False", 0, 100]];

// p∧(x, 0) = ½(x − x²), sections/5-theory.tex:5
const scalarAnd = (x) => (x - x * x) / 2;

// (m, q) plane
const TX = (m) => 125 + 100 * m;
const TY = (q) => 180 - 130 * q;
// value against x
const PX = (x) => 46 + 120 * (x + 1);
const PY = (v) => 64 - 160 * v;

function bars(x0, title, mq) {
  const g = s("g", {}, s("text", { x: x0, y: 44, class: "rx-ink rx-label", text: title }));
  probs(mq).forEach((p, i) => {
    const x = x0 + 8 + i * 30, bh = 22 * Math.max(0, Math.min(1, p));
    g.append(
      s("text", { x, y: 57, "text-anchor": "middle", class: "rx-ink rx-small", text: fmt(p) }),
      s("rect", { x: x - 8, y: 84 - bh, width: 16, height: bh, class: `rx-${"fut"[i]}` }),
      s("text", { x, y: 95, "text-anchor": "middle", class: "rx-mute rx-small", text: "FUT"[i] })
    );
  });
  g.append(s("line", { x1: x0 - 4, y1: 84, x2: x0 + 80, y2: 84, class: "rx-s-line", "stroke-width": 0.8 }));
  return g;
}

export function mount(root) {
  let [M, Q] = START, drag = false;

  // Chrome ignores touch-action on SVG shapes, so the triangle gets an svg of
  // its own that does not pan, and the bars below it scroll the page as usual.
  const tri = s("svg", { viewBox: "0 0 268 202", role: "img", style: "touch-action: none" });
  const pbars = s("svg", { viewBox: "0 0 268 98", role: "img" });
  const plot = s("svg", { viewBox: "0 0 300 300", role: "img" });
  const readout = h("div", { class: "rx-readout", "aria-hidden": "true" });
  const status = h("div", { class: "rx-sr", role: "status" });

  const mText = h("span", { class: "rx-num" }), qText = h("span", { class: "rx-num" });
  const mSlider = h("input", { type: "range", min: -100, max: 100, step: 1, "aria-label": "Mean m of Z", oninput: () => set(Number(mSlider.value), Math.max(Q, Math.abs(Number(mSlider.value)))), onchange: announce });
  const qSlider = h("input", { type: "range", min: 0, max: 100, step: 1, "aria-label": "Second moment q of Z", oninput: () => set(M, Number(qSlider.value)), onchange: announce });
  const presets = PRESETS.map(([label, name, m, q]) => h("button", { class: "rx-btn", type: "button", text: label, "aria-label": `Set Z to ${name}`, onclick: () => { set(m, q); announce(); } }));

  root.append(
    h("div", { class: "rx-split", style: "--rx-left: 1fr; --rx-right: 1.15fr; --rx-minw: 0px" }, h("div", {}, tri, pbars), plot),
    h("div", { class: "rx-controls" }, h("label", {}, "mean m", mSlider, mText), h("label", {}, "second moment q", qSlider, qText)),
    h("div", { class: "rx-controls" }, h("span", { class: "rx-dim", text: "Z =" }), ...presets),
    readout, status);

  // Keeps Z inside the feasible region |m| ≤ q ≤ 1, in hundredths.
  function set(m, q) {
    Q = Math.max(0, Math.min(100, Math.round(q)));
    M = Math.max(-Q, Math.min(Q, Math.round(m)));
    draw();
  }

  // Only the triangle and a small margin start a drag, so the title and axis
  // stay inert. The hit area is never redrawn, so it keeps the pointer
  // capture during a drag.
  const layer = s("g", {});
  const hit = s("rect", { x: 8, y: TY(1) - 14, width: 234, height: 130 + 28, class: "rx-none", "pointer-events": "all", style: "cursor: crosshair" });
  tri.append(layer, hit);

  function fromPointer(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(tri.getScreenCTM().inverse());
    // TX maps one unit of m to 100 SVG units, so p.x − 125 is m in hundredths
    set(p.x - 125, 100 * (180 - p.y) / 130);
  }
  hit.addEventListener("pointerdown", (e) => { drag = true; hit.setPointerCapture(e.pointerId); fromPointer(e); });
  hit.addEventListener("pointermove", (e) => { if (drag) fromPointer(e); });
  hit.addEventListener("pointerup", () => { drag = false; announce(); });
  hit.addEventListener("pointercancel", () => { drag = false; });

  function drawTriangle(z, zu) {
    const [m, q] = z, [mu, qu] = zu;
    layer.replaceChildren(
      s("text", { x: 8, y: 12, class: "rx-ink rx-head", text: "a random trit Z as (m, q)" }),
      s("polygon", { points: `${TX(-1)},${TY(1)} ${TX(1)},${TY(1)} ${TX(0)},${TY(0)}`, class: "rx-blank rx-s-line", "stroke-width": 1 }),
      s("line", { x1: TX(0), y1: TY(0), x2: TX(0), y2: TY(1), class: "rx-s-mute", "stroke-width": 0.7, "stroke-dasharray": "2 3" }),
      s("text", { x: TX(0) + 4, y: TY(0.62), class: "rx-mute rx-small", text: "m = 0" }),
      s("line", { x1: 246, y1: TY(0), x2: 246, y2: TY(1), class: "rx-s-line", "stroke-width": 0.8 }),
      ...[0, 0.5, 1].map((v) => s("text", { x: 250, y: TY(v) + 3, class: "rx-mute rx-small", text: String(v) })),
      s("text", { x: 246, y: TY(1) - 24, "text-anchor": "middle", class: "rx-mute rx-small", text: "q" }),
      s("circle", { cx: TX(-1), cy: TY(1), r: 4, class: "rx-f" }),
      s("circle", { cx: TX(1), cy: TY(1), r: 4, class: "rx-t" }),
      s("circle", { cx: TX(0), cy: TY(0), r: 4, class: "rx-u" }),
      s("circle", { cx: TX(0), cy: TY(1), r: 3.5, class: "rx-surface rx-s-ink", "stroke-width": 1 }),
      s("text", { x: TX(-1), y: TY(1) - 8, "text-anchor": "middle", class: "rx-ink rx-small", text: "F (−1, 1)" }),
      s("text", { x: TX(1), y: TY(1) - 8, "text-anchor": "middle", class: "rx-ink rx-small", text: "T (+1, 1)" }),
      s("text", { x: TX(0), y: TY(1) - 8, "text-anchor": "middle", class: "rx-ink rx-small", text: "even T/F mix (0, 1)" }),
      s("text", { x: TX(0), y: TY(0) + 16, "text-anchor": "middle", class: "rx-ink rx-small", text: "U (0, 0)" }),
      s("line", { x1: TX(m), y1: TY(q), x2: TX(mu), y2: TY(qu), class: "rx-s-mute", "stroke-width": 0.9, "stroke-dasharray": "3 2" }),
      s("circle", { cx: TX(mu), cy: TY(qu), r: 4.5, class: "rx-ink" }),
      s("text", { x: TX(mu) - 8, y: TY(qu) + 4, "text-anchor": "end", class: "rx-ink rx-small", text: "Z ∧ U" }),
      s("circle", { cx: TX(m), cy: TY(q), r: 6, class: "rx-accent", stroke: "var(--rx-surface)", "stroke-width": 1.2 }),
      // below the point near the top edge, where the corner labels sit
      s("text", { x: TX(m) + 9, y: TY(q) + (q > 0.8 ? 16 : -6), class: "rx-ink rx-label", "font-weight": 700, text: "Z" })
    );
    tri.setAttribute("aria-label", `The plane of mean m and second moment q. Every random trit lies in the triangle with corners False (−1, 1), True (1, 1) and Unknown (0, 0); an even mix of True and False is (0, 1). Z is at (${fmt(m)}, ${fmt(q)}) and Z AND Unknown is at (${fmt(mu)}, ${fmt(qu)}).`);
    const p = probs(z), pu = probs(zu);
    pbars.replaceChildren(
      s("text", { x: 8, y: 10, class: "rx-mute rx-small", text: "m = Pr(T) − Pr(F),  q = Pr(T) + Pr(F)," }),
      s("text", { x: 8, y: 23, class: "rx-mute rx-small", text: "so every random trit lies in the triangle." }),
      bars(22, "Z", z),
      bars(150, "Z ∧ U", zu)
    );
    pbars.setAttribute("aria-label", `Probabilities of False, Unknown and True: for Z ${fmt(p[0])}, ${fmt(p[1])}, ${fmt(p[2])}; for Z AND Unknown ${fmt(pu[0])}, ${fmt(pu[1])}, ${fmt(pu[2])}.`);
  }

  function drawPlot(z, zu) {
    const m = z[0], curve = [];
    for (let i = 0; i <= 100; i++) {
      const x = -1 + i / 50;
      curve.push(`${i ? "L" : "M"}${PX(x).toFixed(1)} ${PY(scalarAnd(x)).toFixed(1)}`);
    }
    plot.replaceChildren(
      s("text", { x: 8, y: 12, class: "rx-ink rx-head", text: "AND with a constant Unknown" }),
      ...[0, -0.5, -1].map((v) => s("g", {},
        s("line", { x1: PX(-1), y1: PY(v), x2: PX(1), y2: PY(v), class: "rx-s-line", "stroke-width": 0.7 }),
        s("text", { x: PX(-1) - 5, y: PY(v) + 3, "text-anchor": "end", class: "rx-mute rx-small", text: fmt(v, v === -0.5 ? 1 : 0) }))),
      ...[[-1, "−1"], [0, "0"], [1, "+1"]].map(([x, t]) => s("text", { x: PX(x), y: PY(-1) + 15, "text-anchor": "middle", class: "rx-mute rx-small", text: t })),
      s("text", { x: PX(0), y: PY(-1) + 29, "text-anchor": "middle", class: "rx-mute rx-small", text: "input x, the mean of Z" }),
      s("text", { x: 8, y: PY(0.125) + 3, class: "rx-mute rx-small", text: "output" }),
      s("polygon", { points: `${PX(-1)},${PY(-1)} ${PX(0)},${PY(0)} ${PX(1)},${PY(0)}`, class: "rx-blank rx-s-mute", "stroke-width": 0.7 }),
      s("path", { d: curve.join(" "), class: "rx-none rx-s-accent", "stroke-width": 1.8 }),
      s("text", { x: PX(1), y: 30, "text-anchor": "end", class: "rx-ink rx-small", text: "one number per wire: p∧(x, 0) = ½(x − x²)" }),
      s("text", { x: PX(1), y: 180, "text-anchor": "end", class: "rx-ink rx-small", text: "band: two moments, E(Z ∧ U)" }),
      s("text", { x: PX(1), y: 192, "text-anchor": "end", class: "rx-ink rx-small", text: "for every Z with mean x" }),
      s("line", { x1: PX(m), y1: PY(scalarAnd(m)), x2: PX(m), y2: PY(zu[0]), class: "rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "2 3" }),
      s("circle", { cx: PX(m), cy: PY(scalarAnd(m)), r: 4, class: "rx-accent", stroke: "var(--rx-surface)", "stroke-width": 1 }),
      s("circle", { cx: PX(m), cy: PY(zu[0]), r: 4.5, class: "rx-ink" }),
      s("text", { x: PX(m) + 7, y: PY(zu[0]) + 12, class: "rx-ink rx-small", text: "Z ∧ U" }),
      s("text", { x: 8, y: 272, class: "rx-ink rx-small", text: "Two moments: Pr(Z ∧ U = True) = 0 for every Z." }),
      s("text", { x: 8, y: 286, class: "rx-ink rx-small", text: "One number: slope ½ − x, falling from x = ½ toward True." })
    );
    plot.setAttribute("aria-label", `AND of an input with a constant Unknown against the input mean x. With one number per wire the output is ½(x − x²), which peaks at x = ½ and falls toward True. With two moments the output mean lies in a band below zero and the probability of True is zero. At x = ${fmt(m)} the single number gives ${fmt(scalarAnd(m), 3)} and the two-moment mean is ${fmt(zu[0], 3)}.`);
  }

  function draw() {
    const z = [M / 100, Q / 100], zu = and(z, UNKNOWN), p = probs(z), pu = probs(zu);
    drawTriangle(z, zu);
    drawPlot(z, zu);
    mSlider.value = M;
    qSlider.value = Q;
    mText.textContent = fmt(z[0]);
    qText.textContent = fmt(z[1]);
    for (const [i, b] of presets.entries()) b.setAttribute("aria-pressed", M === PRESETS[i][2] && Q === PRESETS[i][3] ? "true" : "false");
    readout.replaceChildren(
      `Z = (${fmt(z[0])}, ${fmt(z[1])}) · `,
      h("span", { class: "rx-dim", text: `Pr(F) ${fmt(p[0])} Pr(U) ${fmt(p[1])} Pr(T) ${fmt(p[2])} · ` }),
      `Z ∧ U = (${fmt(zu[0])}, ${fmt(zu[1])}) · `,
      h("span", { class: "rx-dim", text: `Pr(T) ${fmt(pu[2])} · ` }),
      `one number: p∧(${fmt(z[0])}, 0) = ${fmt(scalarAnd(z[0]), 3)}`
    );
  }

  function announce() {
    const z = [M / 100, Q / 100], zu = and(z, UNKNOWN), p = probs(z);
    status.textContent = `Z has mean ${fmt(z[0])} and second moment ${fmt(z[1])}: probability of False ${fmt(p[0])}, Unknown ${fmt(p[1])}, True ${fmt(p[2])}. Z and Unknown has mean ${fmt(zu[0])} and probability of True 0. One number per wire gives ${fmt(scalarAnd(z[0]), 3)}.`;
  }

  draw();
}
