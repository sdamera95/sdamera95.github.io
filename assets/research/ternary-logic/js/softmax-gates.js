// The binary baseline: a neuron of a differentiable logic gate network holds a
// softmax distribution over the 16 two-input Boolean gates, outputs the blend
// Σ p_k g_k(a, b) while training, and is hardened to the argmax gate g_k*.
// The two differ unless p_k* reaches 1 (C:175-176). Binary networks code
// F as 0 and T as 1 (PST paper, sections/2-dt-lgn_background.tex:13), so the
// blend on Boolean inputs is the probability mass on gates that output T.

import { h, s, fmt } from "./core.js";
import { math, setMath } from "../../common/js/math.js";

// Gate order of the slide (C:141). The constants are written False and True
// because ⊥ stands for Unknown elsewhere on the page.
const NAMES = ["False", "a ∧ b", "a ∧ ¬b", "a", "¬a ∧ b", "b", "a ⊕ b", "a ∨ b", "¬(a ∨ b)", "¬(a ⊕ b)", "¬b", "a ∨ ¬b", "¬a", "¬a ∨ b", "¬(a ∧ b)", "True"];
// The drawing labels the gates in Unicode; the sentence under it is HTML and
// typesets the same name.
const SYMBOLS = { "∧": "\\wedge ", "∨": "\\vee ", "¬": "\\neg ", "⊕": "\\oplus " };
const tex = (name) => (/^[A-Z]/.test(name) ? `\\text{${name}}` : name.replace(/[∧∨¬⊕]/g, (c) => SYMBOLS[c]));
// In that order gate k outputs bit (3 − 2a − b) of k, so its truth table on
// (0,0), (0,1), (1,0), (1,1) is k written in binary.
const gate = (k, a, b) => (k >> (3 - 2 * a - b)) & 1;
const INPUTS = [[0, 0], [0, 1], [1, 0], [1, 1]];
// Fixed scores from the slide (C:142): made up for the illustration, not trained.
const SCORES = [0.10, 0.95, 0.28, 0.55, 0.20, 0.58, 0.33, 0.72, 0.12, 0.22, 0.38, 0.27, 0.20, 0.31, 0.48, 0.12];
// The slider t in [0, 1] multiplies the scores by β = 0.6 · 30^t (C:146).
const beta = (t) => 0.6 * 30 ** t;

function softmax(z) {
  const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), sum = e.reduce((acc, v) => acc + v, 0);
  return e.map((v) => v / sum);
}

// Two-input gates over q truth values: q^(q^2) (C:404-410).
const gates = (q) => (q ** (q * q)).toLocaleString("en-US");

const X0 = 60, X1 = 552, Y0 = 120, Y1 = 28, SLOT = (X1 - X0) / 16, BW = 18;
const yp = (p) => Y0 - p * (Y0 - Y1);

export function mount(root) {
  let t = 0, hard = false;

  root.classList.add("rx-sg");
  // the rotated gate names reach about 48 units below the baseline Y0
  const bars = s("svg", { viewBox: "0 0 560 170", role: "img" });
  const gaps = s("svg", { viewBox: "0 0 560 78", role: "img" });
  const value = h("span", { class: "rx-math rx-sg-beta" });
  const slider = h("input", { type: "range", min: 0, max: 100, step: 1, value: 0, "aria-label": "Sharpness of the distribution", oninput: () => { t = Number(slider.value) / 100; hard = false; draw(); } });
  const account = h("p", { class: "rx-account", "aria-live": "polite" });
  const name = h("span", { class: "rx-math" });

  root.append(
    bars, gaps,
    h("div", { class: "rx-controls" },
      h("label", {}, "sharpness of the distribution", slider, value),
      h("button", { class: "rx-btn", type: "button", text: "Harden (argmax)", onclick: () => { hard = true; draw(); } }),
      h("button", { class: "rx-btn", type: "button", text: "Reset", onclick: () => { t = 0; slider.value = 0; hard = false; draw(); } })),
    account,
    h("p", { class: "rx-sg-count" },
      h("span", { class: "rx-dim" }, "two-input gates over ", math("q"), " truth values"),
      math("q^{q^2}"), `: ${gates(2)} for `, math("q = 2"), `, ${gates(3)} for `, math("q = 3"), `, ${gates(4)} for `, math("q = 4")));

  function state() {
    const p = softmax(SCORES.map((z) => beta(t) * z));
    const top = p.indexOf(Math.max(...p));
    const rows = INPUTS.map(([a, b]) => {
      const soft = p.reduce((acc, pk, k) => acc + pk * gate(k, a, b), 0), out = gate(top, a, b);
      return { a, b, soft, out, gap: Math.abs(soft - out) };
    });
    return { p, top, rows };
  }

  function drawBars(p, top) {
    bars.replaceChildren();
    for (const q of [0, 0.25, 0.5, 0.75, 1]) {
      bars.append(
        s("line", { x1: X0, y1: yp(q), x2: X1, y2: yp(q), class: q ? "rx-s-line" : "rx-s-mute", "stroke-width": q ? 0.6 : 1 }),
        s("text", { x: X0 - 8, y: yp(q), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: q === 0 || q === 1 ? q : q.toFixed(2) })
      );
    }
    bars.append(s("text", { x: 4, y: 8, class: "rx-mute rx-label", text: "probability of each gate" }));
    if (hard) bars.append(s("text", { x: X1, y: 8, "text-anchor": "end", class: "rx-mute rx-small", text: "dashed: before hardening" }));
    p.forEach((pk, k) => {
      const cx = X0 + (k + 0.5) * SLOT, shown = hard ? (k === top ? 1 : 0) : pk;
      if (shown > 0) bars.append(s("rect", { x: cx - BW / 2, y: yp(shown), width: BW, height: Y0 - yp(shown), rx: 2, class: k === top ? "rx-accent" : "rx-mute", "fill-opacity": k === top ? 1 : 0.5 }));
      if (hard && k !== top) bars.append(s("rect", { x: cx - BW / 2, y: yp(pk), width: BW, height: Y0 - yp(pk), class: "rx-none rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "2 2" }));
      const lx = cx + 3, ly = Y0 + 12;
      bars.append(s("text", { x: lx, y: ly, "text-anchor": "end", transform: `rotate(-40 ${lx} ${ly})`, class: k === top ? "rx-ink rx-head" : "rx-mute rx-label", text: NAMES[k] }));
    });
    const pt = hard ? 1 : p[top], tx = X0 + (top + 0.5) * SLOT;
    bars.append(s("text", { x: tx, y: yp(pt) - 5, "text-anchor": "middle", class: "rx-ink rx-num", text: fmt(pt) }));
    bars.setAttribute("aria-label", hard
      ? `After hardening by argmax all probability is on the gate ${NAMES[top]}.`
      : `Softmax probabilities of the 16 two-input Boolean gates. The largest is ${fmt(p[top])}, on ${NAMES[top]}.`);
  }

  function drawGaps(rows) {
    gaps.replaceChildren(
      s("text", { x: 0, y: 11, class: "rx-ink rx-head", text: "output on the four inputs" }),
      // the key sits beside the label, where a phone shows it without scrolling
      s("circle", { cx: 156, cy: 7, r: 4.5, class: "rx-accent" }),
      s("text", { x: 165, y: 11, class: "rx-mute rx-label", text: "soft output" }),
      s("rect", { x: 234, y: 0.5, width: 13, height: 13, rx: 3, class: "rx-none rx-s-ink", "stroke-width": 1.6 }),
      s("text", { x: 253, y: 11, class: "rx-mute rx-label", text: "argmax gate" }));
    const W = 64, ay = 47;
    rows.forEach(({ a, b, soft, out, gap }, i) => {
      const px = 40 + i * 138, sx = px + soft * W, hx = px + out * W;
      gaps.append(
        s("text", { x: px + W / 2, y: 29, "text-anchor": "middle", class: "rx-mute rx-label", text: `a = ${a ? "T" : "F"}, b = ${b ? "T" : "F"}` }),
        s("line", { x1: px, y1: ay, x2: px + W, y2: ay, class: "rx-s-line", "stroke-width": 1 }),
        s("line", { x1: px, y1: ay - 4, x2: px, y2: ay + 4, class: "rx-s-mute", "stroke-width": 1 }),
        s("line", { x1: px + W, y1: ay - 4, x2: px + W, y2: ay + 4, class: "rx-s-mute", "stroke-width": 1 }),
        endCell(px - 26, ay, -1, !out), endCell(px + W + 8, ay, 1, out),
        s("line", { x1: sx, y1: ay, x2: hx, y2: ay, class: "rx-s-accent", "stroke-width": 3, "stroke-opacity": 0.55 }),
        s("circle", { cx: sx, cy: ay, r: 4.5, class: "rx-accent" }),
        s("text", { x: px - 26, y: 73, class: "rx-mute rx-small", text: `soft ${fmt(soft)}` }),
        s("text", { x: px + W + 26, y: 73, "text-anchor": "end", class: "rx-ink rx-num", text: `gap ${fmt(gap)}` })
      );
    });
    gaps.setAttribute("aria-label", `Soft output and argmax gate output on the four Boolean inputs. Gaps: ${rows.map((r) => fmt(r.gap)).join(", ")}.`);
  }

  function endCell(x0, cy, v, chosen) {
    return s("g", {},
      s("rect", { x: x0, y: cy - 9, width: 18, height: 18, rx: 3, class: `rx-${v > 0 ? "t" : "f"}-tint` }),
      chosen ? s("rect", { x: x0 - 2.5, y: cy - 11.5, width: 23, height: 23, rx: 4, class: "rx-none rx-s-ink", "stroke-width": 1.8 }) : null,
      s("text", { x: x0 + 9, y: cy, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: v > 0 ? "T" : "F" }));
  }

  function draw() {
    const { p, top, rows } = state();
    const worst = Math.max(...rows.map((r) => r.gap)), mean = rows.reduce((acc, r) => acc + r.gap, 0) / 4;
    drawBars(p, top);
    drawGaps(rows);
    setMath(value, `\\beta = ${fmt(beta(t))}`);
    setMath(name, tex(NAMES[top]));
    account.replaceChildren(...(hard
      ? ["Hardened by argmax to ", name, `; at this sharpness the soft neuron differed from it by up to ${fmt(worst)}.`]
      : ["The likeliest gate is ", name, `, at ${fmt(p[top])}; the soft output differs from it by up to ${fmt(worst)}, mean ${fmt(mean)}.`]));
  }

  draw();
}
