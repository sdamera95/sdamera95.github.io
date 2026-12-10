// Moment propagation through the gate network of a short ternary temporal
// logic formula. Each predicate value f becomes a random trit through the
// paper's logistic relaxation, and its first two moments (m, q) = (E Z, E Z²)
// go through the AND and OR gates in closed form. Paper: arXiv 2610.04662.
//
// The formula is chosen so that each predicate value feeds one gate, which is
// the case the moment rules are written for (independent gate inputs).

import { h, s, uid, word, fmt } from "./core.js";
import { math, setMath } from "../../common/js/math.js";

export const DELTA = 0.2; // threshold δ, figs/overview.tex:5-7
const START = { a0: 30, a1: 0, b0: 35, b1: 30 }; // f in hundredths, the overview figure's illustrative values, figs/overview.tex:5-7
const START_TAU = 25; // τ = 0.25 in hundredths, figs/overview.tex:5-7

// ------------------------------------------------------------------
// the paper's rules

// Relaxed predicate, sections/5-theory.tex:106-107. At τ = 0 the formula is
// undefined, and the figure uses the hard predicate of
// sections/3-preliminaries.tex:48-52 (its limit, except exactly at f = ±δ).
export function leaf(f, tau, d = DELTA) {
  if (tau === 0) {
    const z = f >= d ? 1 : f <= -d ? -1 : 0;
    return [z, z * z];
  }
  const a = Math.tanh((f + d) / tau), b = Math.tanh((f - d) / tau);
  return [(a + b) / 2, 1 - (a - b) / 2];
}

export const UNKNOWN = [0, 0]; // sections/5-theory.tex:40, :52

// eq:con1 and eq:con2, sections/5-theory.tex:45-51 and :57-63
export const and = ([m1, q1], [m2, q2]) => [
  (m1 + m2 + m1 * m2 - q1 - q2 + q1 * q2) / 2,
  (q1 + q2 - m1 - m2 + q1 * m2 + m1 * q2) / 2,
];

// eq:dis1 and eq:dis2, sections/5-theory.tex:66-72 and :78-84
export const or = ([m1, q1], [m2, q2]) => [
  (m1 + m2 - m1 * m2 + q1 + q2 - q1 * q2) / 2,
  (q1 + q2 + m1 + m2 - q1 * m2 - m1 * q2) / 2,
];

// Pr(F), Pr(U), Pr(T). Pr(T) = (m + q)/2 is sections/5-theory.tex:130; the
// other two are solved from the identities at :124-125.
export const probs = ([m, q]) => [(q - m) / 2, 1 - q, (q + m) / 2];

// ------------------------------------------------------------------
// the network: φ = ◇[0,2] μ1 ∧ □[0,1] μ2 at t1 = 0, t2 = 1, by Definition 2
// (sections/3-preliminaries.tex:67-79). The ◇ window [0, 2] runs past t2, so
// it becomes U ∨ (a0 ∨ a1); the □ window [0, 1] closes, so it is b0 ∧ b1.

const INPUTS = [
  { key: "u", y: 20 },
  { key: "a0", name: "μ₁(x₀)", y: 62 },
  { key: "a1", name: "μ₁(x₁)", y: 104 },
  { key: "b0", name: "μ₂(x₀)", y: 154 },
  { key: "b1", name: "μ₂(x₁)", y: 196 },
];
const GATES = [
  { key: "g1", op: "or", from: ["a0", "a1"], x: 215, y: 83, chip: "below" },
  { key: "g2", op: "or", from: ["u", "g1"], x: 310, y: 51, chip: "above" },
  { key: "g3", op: "and", from: ["b0", "b1"], x: 215, y: 175, chip: "below" },
  { key: "out", op: "and", from: ["g2", "g3"], x: 400, y: 113 },
];
const OPS = { and, or };
const LEAVES = ["a0", "a1", "b0", "b1"];

export function evaluate(f, tau) {
  const v = { u: UNKNOWN };
  for (const k of LEAVES) v[k] = leaf(f[k], tau);
  for (const g of GATES) v[g.key] = OPS[g.op](v[g.from[0]], v[g.from[1]]);
  return v;
}

// ------------------------------------------------------------------
// drawing

const W = 560, H = 230;
const BOX_X = 8, BOX_W = 142, BOX_H = 36, GATE = 24;
const VX = 432, VY = 51, VW = 124, VH = 124; // verdict box
const PHI = "\\varphi=\\Diamond_{[0,2]}\\mu_1\\wedge\\Box_{[0,1]}\\mu_2";
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const at = (k) => {
  const g = GATES.find((n) => n.key === k);
  return g ? [g.x + GATE / 2, g.y] : [BOX_X + BOX_W, INPUTS.find((n) => n.key === k).y];
};

// Three bars for Pr(F), Pr(U), Pr(T) with their letters, and (m, q) beside them.
// A bar that holds all the mass gets a bold letter, so a hard value reads at once.
function chip(x, y, mq, key) {
  const g = s("g", { "data-wire": key });
  probs(mq).forEach((p, i) => {
    const bh = 17 * clamp01(p), hard = p > 0.9995;
    g.append(
      s("rect", { x: x + i * 10, y: y + 18 - bh, width: 7, height: bh, class: `rx-${"fut"[i]}` }),
      s("text", { x: x + i * 10 + 3.5, y: y + 28, "text-anchor": "middle", class: `${hard ? "rx-ink" : "rx-mute"} rx-small`, "font-weight": hard ? 700 : null, text: "FUT"[i] })
    );
  });
  g.append(
    s("line", { x1: x - 2, y1: y + 18, x2: x + 29, y2: y + 18, class: "rx-s-line", "stroke-width": 0.8 }),
    s("text", { x: x + 35, y: y + 11, class: "rx-ink rx-num", text: `m ${fmt(mq[0])}` }),
    s("text", { x: x + 35, y: y + 24, class: "rx-ink rx-num", text: `q ${fmt(mq[1])}` })
  );
  return g;
}

function sup(base, top, after, attrs) {
  return s("text", attrs, base, s("tspan", { dy: -4, class: "rx-small", text: top }), s("tspan", { dy: 4, text: after }));
}

export function mount(root) {
  const f = { ...START };
  let tau = START_TAU, lastTau = START_TAU;
  const arrow = uid("mw-arrow");

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  const status = h("div", { class: "rx-sr", role: "status" });

  // MathJax cannot typeset inside SVG text, so the output formula is HTML
  // laid over the drawing, under the verdict box, at the drawing's own coordinates.
  const slot = () => h("span", { class: "rx-math" });
  const outMath = slot();
  const out = h("p", { class: "rx-mw-out", style: `right: ${(100 * (W - VX - VW)) / W}%; top: ${(100 * (VY + VH + 4)) / H}%` },
    h("span", { class: "rx-mw-sub", text: "likelihood of satisfaction" }), outMath);

  // the status line below speaks the same values when a control is released
  const prT = slot(), prF = slot(), prU = slot(), hardWord = h("span", {});
  const soft = h("span", { class: "rx-dim" }, "; at ", math("\\tau=0"), " the verdict on these predicate values is ", hardWord, ".");
  const hardNote = h("span", {}, "; at ", math("\\tau=0"), " every wire holds one truth value.");
  const account = h("p", { class: "rx-account rx-mw-account", "aria-hidden": "true" },
    "The likelihood of satisfaction is ", prT, h("span", { class: "rx-dim" }, ", with ", prF, " and ", prU), soft, hardNote);

  const sliders = {};
  const valueText = {};
  const field = {};
  for (const n of INPUTS.filter((n) => n.name)) {
    valueText[n.key] = h("span", { class: "rx-num" });
    sliders[n.key] = h("input", {
      type: "range", min: -50, max: 50, step: 1, value: f[n.key],
      "aria-label": `Predicate value f for ${n.name}`,
      oninput: () => { f[n.key] = Number(sliders[n.key].value); draw(); },
      onchange: announce,
    });
    field[n.key] = h("label", {}, n.name, sliders[n.key], valueText[n.key]);
  }
  const tauText = h("span", { class: "rx-num" });
  const tauSlider = h("input", {
    type: "range", min: 0, max: 50, step: 1, value: tau, "aria-label": "Noise scale τ",
    oninput: () => { tau = Number(tauSlider.value); draw(); },
    onchange: announce,
  });
  const hardBtn = h("button", {
    class: "rx-btn", type: "button", text: "Hard inputs, τ = 0",
    onclick: () => {
      if (tau > 0) { lastTau = tau; tau = 0; } else tau = lastTau || START_TAU;
      tauSlider.value = tau;
      draw();
      announce();
    },
  });
  const reset = h("button", {
    class: "rx-btn", type: "button", text: "Reset",
    onclick: () => {
      Object.assign(f, START);
      tau = START_TAU;
      for (const k of LEAVES) sliders[k].value = f[k];
      tauSlider.value = tau;
      draw();
      announce();
    },
  });

  // one row of sliders per predicate, as the inputs are stacked in the drawing
  root.append(
    h("p", { class: "rx-lede" }, "Each wire of ", math(PHI), " carries a random truth value ", math("Z"), " as ", math("(m,q)=(\\mathbb{E}Z,\\ \\mathbb{E}Z^2)"), "."),
    h("div", { class: "rx-mw-scroll" }, h("div", { class: "rx-mw-draw" }, svg, out)),
    h("div", { class: "rx-controls rx-mw-ctl" },
      field.a0, field.a1, h("label", { class: "rx-mw-tau" }, "noise τ", tauSlider, tauText),
      field.b0, field.b1, h("span", { class: "rx-mw-btns" }, hardBtn, reset)),
    account, status);

  const fval = () => Object.fromEntries(LEAVES.map((k) => [k, f[k] / 100]));

  function wire(from, to, dy) {
    const [x1, y1] = at(from), x2 = to.x - GATE / 2 - 2, y2 = to.y + dy, xm = (x1 + x2) / 2;
    return s("path", { d: `M${x1} ${y1} C${xm} ${y1} ${xm} ${y2} ${x2} ${y2}`, class: "rx-none rx-s-mute", "stroke-width": 0.9, "marker-end": `url(#${arrow})` });
  }

  function drawNet(v) {
    svg.replaceChildren(
      s("defs", {}, s("marker", { id: arrow, viewBox: "0 0 6 6", refX: 5, refY: 3, markerWidth: 6, markerHeight: 6, orient: "auto" },
        s("path", { d: "M0 0 L6 3 L0 6 z", class: "rx-mute" })))
    );

    for (const g of GATES) {
      svg.append(wire(g.from[0], g, -6), wire(g.from[1], g, 6));
    }
    svg.append(s("path", { d: `M${GATES[3].x + GATE / 2} ${GATES[3].y} H${VX - 2}`, class: "rx-none rx-s-mute", "stroke-width": 0.9, "marker-end": `url(#${arrow})` }));
    svg.append(
      s("text", { x: BOX_X + BOX_W + 8, y: 12, class: "rx-mute rx-small", text: "window runs past the horizon" }),
      s("text", { x: BOX_X, y: H - 5, class: "rx-mute rx-small", text: `threshold δ = ${DELTA}` })
    );

    for (const n of INPUTS) {
      const y0 = n.y - BOX_H / 2, unknown = n.key === "u";
      svg.append(
        s("rect", { x: BOX_X, y: y0, width: BOX_W, height: BOX_H, rx: 3, class: `rx-surface ${unknown ? "rx-s-mute" : "rx-s-line"}`, "stroke-width": unknown ? 0.9 : 1, "stroke-dasharray": unknown ? "3 2" : null }),
        s("text", { x: BOX_X + 9, y: n.y - 3, class: "rx-ink rx-glyph", text: unknown ? "U" : n.name }),
        s("text", { x: BOX_X + 9, y: n.y + 12, class: "rx-mute rx-small", text: unknown ? "constant" : `f ${fmt(f[n.key] / 100)}` }),
        chip(BOX_X + 57, n.y - 15, v[n.key], n.key)
      );
    }

    for (const g of GATES) {
      svg.append(
        s("rect", { x: g.x - GATE / 2, y: g.y - GATE / 2, width: GATE, height: GATE, rx: 4, class: "rx-surface rx-s-ink", "stroke-width": 1 }),
        s("text", { x: g.x, y: g.y + 1, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", style: "font-size: 16px", text: g.op === "and" ? "∧" : "∨" })
      );
      if (g.chip) svg.append(chip(g.x - GATE / 2, g.chip === "below" ? g.y + GATE / 2 + 5 : g.y - GATE / 2 - 35, v[g.key], g.key));
    }

    drawVerdict(v.out);
  }

  function drawVerdict(mq) {
    const p = probs(mq), cx = VX + VW / 2, base = VY + 84;
    const g = s("g", { "data-wire": "out" });
    g.append(
      s("rect", { x: VX, y: VY, width: VW, height: VH, rx: 4, class: "rx-surface rx-s-ink", "stroke-width": 1 }),
      sup("verdict Z", "φ", "", { x: cx, y: VY + 16, "text-anchor": "middle", class: "rx-ink rx-head" }),
      s("line", { x1: cx - 46, y1: base, x2: cx + 46, y2: base, class: "rx-s-line", "stroke-width": 0.8 })
    );
    p.forEach((v, i) => {
      const x = cx + (i - 1) * 30, bh = 46 * clamp01(v);
      g.append(
        s("rect", { x: x - 9, y: base - bh, width: 18, height: bh, class: `rx-${"fut"[i]}` }),
        s("text", { x, y: base - bh - 4, "text-anchor": "middle", class: "rx-ink rx-num", text: fmt(v) }),
        s("text", { x, y: base + 13, "text-anchor": "middle", class: "rx-ink rx-label", "font-weight": v > 0.9995 ? 700 : null, text: "FUT"[i] })
      );
    });
    g.append(s("text", { x: cx, y: VY + VH - 8, "text-anchor": "middle", class: "rx-ink rx-num", text: `m ${fmt(mq[0])}  q ${fmt(mq[1])}` }));
    svg.append(g);
    setMath(outMath, `\\Pr(Z^{\\varphi}=+1)=\\tfrac{1}{2}(m+q)=${fmt(p[2])}`);
  }

  function draw() {
    const v = evaluate(fval(), tau / 100), p = probs(v.out);
    const hard = evaluate(fval(), 0).out[0];
    drawNet(v);
    for (const k of LEAVES) valueText[k].textContent = fmt(f[k] / 100);
    tauText.textContent = fmt(tau / 100);
    hardBtn.setAttribute("aria-pressed", tau === 0 ? "true" : "false");
    svg.setAttribute("aria-label", `Gate network for φ = eventually within [0, 2] μ1 and always within [0, 1] μ2, at partial horizon 1. Each wire shows the mean and second moment of its random truth value and the probabilities of False, Unknown and True. Likelihood of satisfaction ${fmt(p[2], 3)}.`);
    setMath(prT, `\\Pr(Z^{\\varphi}=+1)=${fmt(p[2], 3)}`);
    setMath(prF, `\\Pr(\\mathrm{F})=${fmt(p[0], 3)}`);
    setMath(prU, `\\Pr(\\mathrm{U})=${fmt(p[1], 3)}`);
    hardWord.textContent = word(hard);
    soft.hidden = tau === 0;
    hardNote.hidden = tau !== 0;
  }

  function announce() {
    const p = probs(evaluate(fval(), tau / 100).out);
    status.textContent = `Noise scale ${fmt(tau / 100)}. Likelihood of satisfaction ${fmt(p[2], 3)}, probability of False ${fmt(p[0], 3)}, of Unknown ${fmt(p[1], 3)}.`;
  }

  draw();
}
