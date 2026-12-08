// The eight-trit code of robustness and the conformance property, on one tick.
// Thresholds theta_j = 2(2j - 7)/17, each with a band of half-width 1/17.
// A code trit is +1 when the set of robustness values still possible lies above
// the band, -1 when it lies below, 0 when the question at that threshold is open.
// The circuit's raw wires pass through a fixed AND chain, y_j = min_{i <= j} u_i.
// Conformance at bound b forbids, on the SAT side, C_4 = +1 with y_{4-b} = -1,
// and on the VIOL side, C_3 = -1 with y_{3+b} = +1.

import { h, s, cell, numeral, uid } from "./core.js";

const THETA = Array.from({ length: 8 }, (_, j) => (2 * (2 * j - 7)) / 17);
const HALF = 1 / 17;
const LABELS = ["−14/17", "−10/17", "−6/17", "−2/17", "+2/17", "+6/17", "+10/17", "+14/17"];
const next = (v) => (v === 1 ? -1 : v + 1);
const verdict = (code) => (code[4] === 1 ? "SAT" : code[3] === -1 ? "VIOL" : null);

export function mount(root) {
  let lo = 0.3, hi = 0.55, bound = 1;
  let raw = [1, 1, 1, 0, 0, -1, -1, -1];

  const svg = s("svg", { viewBox: "0 0 560 292", role: "group", "aria-label": "The robustness axis with eight thresholds, the interval of values the exact monitor still considers possible, the exact monitor's code, and the circuit's code." });
  const readout = h("div", { class: "rx-readout" });
  const loId = uid("lo"), hiId = uid("hi"), bId = uid("b");
  const loIn = h("input", { type: "range", id: loId, min: -1, max: 1, step: 0.01, value: lo, oninput: () => { lo = +loIn.value; if (lo > hi) { hi = lo; hiIn.value = hi; } draw(); } });
  const hiIn = h("input", { type: "range", id: hiId, min: -1, max: 1, step: 0.01, value: hi, oninput: () => { hi = +hiIn.value; if (hi < lo) { lo = hi; loIn.value = lo; } draw(); } });
  const bIn = h("select", { id: bId, onchange: () => { bound = +bIn.value; draw(); } }, ...[0, 1, 2, 3, 4].map((b) => h("option", { value: b, text: String(b), selected: b === bound })));
  root.append(svg,
    h("div", { class: "rx-controls" },
      h("label", { for: loId }, "Lowest possible robustness", loIn),
      h("label", { for: hiId }, "Highest possible", hiIn),
      h("label", { for: bId }, "Tolerance bound", bIn)),
    h("div", { class: "rx-controls" },
      h("button", { class: "rx-btn", type: "button", text: "Give the circuit the monitor's code", onclick: () => { raw = monitorCode(); draw(); } }),
      h("button", { class: "rx-btn", type: "button", text: "Random circuit wires", onclick: () => { raw = raw.map(() => Math.floor(Math.random() * 3) - 1); draw(); } })),
    readout);

  const x = (rho) => 286 + rho * 212;
  const above = (v) => (v > 0 ? "above" : v < 0 ? "below" : "open");
  const SIZE = 30, ROW = { mon: 112, raw: 168, chain: 214 };
  const monitorCode = () => THETA.map((t) => (lo > t + HALF ? 1 : hi < t - HALF ? -1 : 0));
  const chain = (u) => u.map((_, j) => Math.min(...u.slice(0, j + 1)));

  function rowLabel(y, name, sym) {
    svg.append(
      s("text", { x: 10, y: y + SIZE / 2 - 6, class: "rx-ink rx-label", text: name }),
      s("text", { x: 10, y: y + SIZE / 2 + 7, class: "rx-mute rx-small", text: sym })
    );
  }

  function draw() {
    const focus = document.activeElement && svg.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    svg.replaceChildren();
    const C = monitorCode(), y = chain(raw);

    // the robustness axis, its bands and the interval
    svg.append(s("line", { x1: x(-1), y1: 62, x2: x(1), y2: 62, class: "rx-s-mute", "stroke-width": 1 }));
    THETA.forEach((t, j) => {
      const pair = j === 3 || j === 4;
      svg.append(
        s("rect", { x: x(t - HALF), y: 50, width: x(t + HALF) - x(t - HALF), height: 24, rx: 2, class: "rx-blank" }),
        s("rect", { x: x(t - HALF), y: 50, width: x(t + HALF) - x(t - HALF), height: 24, rx: 2, class: `rx-none ${pair ? "rx-s-accent" : "rx-s-line"}`, "stroke-width": pair ? 1.4 : 0.8 }),
        s("text", { x: x(t), y: 88, "text-anchor": "middle", class: "rx-mute rx-small", text: LABELS[j] })
      );
    });
    svg.append(
      s("text", { x: x(0), y: 100, "text-anchor": "middle", class: "rx-accent rx-small", text: "verdict pair" }),
      s("text", { x: x(-1), y: 44, "text-anchor": "middle", class: "rx-mute rx-small", text: "−1" }),
      s("text", { x: x(1), y: 44, "text-anchor": "middle", class: "rx-mute rx-small", text: "+1" }),
      s("text", { x: 10, y: 14, class: "rx-ink rx-label", text: "robustness values still possible, given the samples seen so far" }),
      s("line", { x1: x(lo), y1: 30, x2: x(hi), y2: 30, class: "rx-s-accent", "stroke-width": 5, "stroke-linecap": "round" }),
      s("path", { d: `M${x(lo)} 30 V62 M${x(hi)} 30 V62`, class: "rx-none rx-s-accent", "stroke-width": 1, "stroke-dasharray": "2 3" })
    );

    rowLabel(ROW.mon, "exact monitor", "code C");
    rowLabel(ROW.raw, "circuit", "raw wires u");
    rowLabel(ROW.chain, "circuit", "chained code y");
    THETA.forEach((t, j) => {
      const cx = x(t) - SIZE / 2;
      const g = cell(cx, ROW.raw, SIZE, raw[j], { label: numeral });
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", `Circuit raw wire ${j}, threshold ${LABELS[j]}: ${above(raw[j])}. Activate to change.`);
      g.dataset.k = j;
      g.style.cursor = "pointer";
      const go = () => { raw[j] = next(raw[j]); draw(); };
      g.addEventListener("click", go);
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      svg.append(cell(cx, ROW.mon, SIZE, C[j], { label: numeral }), g, cell(cx, ROW.chain, SIZE, y[j], { label: numeral }));
    });

    // the two trits the property compares at this bound
    const sat = 4 - bound, viol = 3 + bound;
    const mark = (j, text, dy) => svg.append(
      s("path", { d: `M${x(THETA[j]) - 13} ${ROW.chain + SIZE + 5} h26`, class: "rx-none rx-s-ink", "stroke-width": 1.6 }),
      s("text", { x: x(THETA[j]), y: ROW.chain + SIZE + dy, "text-anchor": "middle", class: "rx-ink rx-small", text })
    );
    mark(sat, "SAT side", 18);
    mark(viol, "VIOL side", sat === viol ? 30 : 18);

    const mv = verdict(C), cv = verdict(y);
    svg.append(
      s("text", { x: 550, y: ROW.mon + SIZE / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label", text: mv || "open" }),
      s("text", { x: 550, y: ROW.chain + SIZE / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label", text: cv || "abstains" })
    );
    if (focus !== null && focus !== undefined) svg.querySelector(`[data-k="${focus}"]`)?.focus();

    const side = (decided, bad, name) => !decided ? `${name} side: the exact monitor has not decided ${name} at this tick, so nothing is compared`
      : bad ? `${name} side at bound ${bound}: violated at this tick`
      : `${name} side at bound ${bound}: holds at this tick`;
    readout.replaceChildren(
      h("div", { text: `exact monitor: ${mv || "undecided"} · circuit: ${cv || "abstains"}` }),
      h("div", { text: side(C[4] === 1, y[sat] === -1, "SAT") }),
      h("div", { text: side(C[3] === -1, y[viol] === 1, "VIOL") })
    );
  }

  draw();
}
