// One polynomial neuron: nine coefficients, nine outputs on the 3 x 3 grid,
// gradient descent toward a target gate, and hardening by rounding.
// The loss is the squared error to the target table plus the commitment term
// of the paper (mean squared distance of the nine outputs to the nearest trit).

import { h, s, GRID, V, matvec, tmatvec, solve, roundTrit, cls, letter, fmt, reducedMotion } from "./core.js";
import { math, setMath } from "../../common/js/math.js";

const TARGETS = {
  and: { name: "AND", rule: "min(a, b)", f: (a, b) => Math.min(a, b) },
  or: { name: "OR", rule: "max(a, b)", f: (a, b) => Math.max(a, b) },
  xor: { name: "XOR", rule: "−ab", f: (a, b) => -(a * b) || 0 },
  none: { name: "no target", rule: "commitment only", f: null },
};
// A named gate is its name in words followed by its rule, kept apart because
// the sentence under the drawing typesets the rule.
const NAMED = [
  ["AND, ", "min(a, b)", (a, b) => Math.min(a, b)],
  ["OR, ", "max(a, b)", (a, b) => Math.max(a, b)],
  ["XOR, ", "−ab", (a, b) => -(a * b) || 0],
  ["XNOR, ", "ab", (a, b) => a * b],
  ["NOT ", "a", (a) => -a || 0],
  ["NOT ", "b", (a, b) => -b || 0],
  ["the first input, ", "a", (a) => a],
  ["the second input, ", "b", (a, b) => b],
  ["constant False", "", () => -1],
  ["constant Unknown", "", () => 0],
  ["constant True", "", () => 1],
].map(([words, rule, f]) => ({ words, rule, table: GRID.map(([a, b]) => f(a, b)) }));
const UNNAMED = { words: "one of the 19,683 two-input gates", rule: "" };
const named = (table) => NAMED.find((g) => g.table.every((v, k) => v === table[k])) || UNNAMED;
const tex = (rule) => rule.replace(/min|max/, "\\$&").replace("−", "-");

const START = [0.3, -0.4, 0.6, -0.7, 0.2, 0.5, -0.3, 0.35, -0.55]; // outputs on the grid before training
const LAMBDA = 0.1; // commitment weight, the value the paper anneals up to
const LMAX = 20.808; // largest eigenvalue of V'V
const STEP_MS = 45; // one gradient step every 45 ms while training
const POWERS = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2], [2, 2]]; // (power of a, power of b) for each coefficient

function gauss() {
  const u = 1 - Math.random(), v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function mount(root) {
  let w = solve(V, START), key = "and", steps = 0, hard = false, raf = null;

  root.classList.add("rx-pn");
  const plot = s("svg", { viewBox: "0 0 560 146", role: "img" });
  const grids = s("svg", { viewBox: "0 0 560 97", role: "img", "aria-label": "The nine coefficients, the nine outputs on the grid, and the gate obtained by rounding them." });
  const rings = h("span", { text: "; rings mark the target gate" });
  const account = h("p", { class: "rx-account" });
  const commitment = math("\\mathcal{R}_A"), rule = h("span", { class: "rx-math" });
  const status = h("div", { class: "rx-sr", role: "status" });

  const select = h("select", { "aria-label": "Target gate", onchange: () => { key = select.value; steps = 0; hard = false; stop(); draw(); } },
    ...Object.entries(TARGETS).map(([k, t]) => h("option", { value: k, text: t.f ? `${t.name}, ${t.rule}` : "None (commitment only)" })));
  // pausing redraws, so that the button names the next press again
  const train = h("button", { class: "rx-btn", type: "button", onclick: () => { if (raf) { stop(); draw(); } else start(); } });
  const one = h("button", { class: "rx-btn", type: "button", text: "One step", onclick: () => { stop(); hard = false; step(); draw(); } });
  const harden = h("button", { class: "rx-btn", type: "button", text: "Harden", onclick: () => { stop(); w = solve(V, matvec(V, w).map(roundTrit)); hard = true; draw(); announce(); } });
  const fresh = h("button", { class: "rx-btn", type: "button", text: "New start", onclick: () => { stop(); w = Array.from({ length: 9 }, () => 0.45 * gauss()); steps = 0; hard = false; draw(); } });

  // The table heads are HTML above the drawing of the tables, so that their
  // symbols are typeset.
  root.append(
    h("p", { class: "rx-lede" }, "One neuron's output ", math("p_{\\mathbf{w}}(a, b)"), " on the nine input pairs", rings, "."),
    plot,
    h("div", { class: "rx-pn-tables" },
      h("div", { class: "rx-pn-heads" },
        h("span", {}, "coefficients ", math("\\mathbf{w}")),
        h("span", {}, "outputs on the grid ", math("\\mathbf{t} = \\mathbf{V}\\mathbf{w}")),
        h("span", { text: "rounded: a logic gate" })),
      grids),
    h("div", { class: "rx-controls" }, h("label", {}, "Target", select), train, one, harden, fresh),
    account, status);

  const target = () => (TARGETS[key].f ? GRID.map(([a, b]) => TARGETS[key].f(a, b)) : null);

  function losses(f, t) {
    const err = t ? f.reduce((acc, v, k) => acc + (v - t[k]) ** 2, 0) / 9 : null;
    const commit = f.reduce((acc, v) => acc + (v - roundTrit(v)) ** 2, 0) / 9;
    return { err, commit };
  }

  function step() {
    const f = matvec(V, w), t = target();
    const gf = f.map((v, k) => (2 / 9) * ((t ? v - t[k] : 0) + LAMBDA * (v - roundTrit(v))));
    const gw = tmatvec(V, gf);
    const lr = 1 / ((2 / 9) * ((t ? 1 : 0) + LAMBDA) * LMAX);
    w = w.map((v, j) => v - lr * gw[j]);
    steps++;
    return Math.hypot(...gw);
  }

  function start() {
    hard = false;
    let last = null, owed = 0;
    const tick = (now) => {
      owed += last === null ? STEP_MS : now - last;
      last = now;
      let g = 1;
      if (reducedMotion()) owed = STEP_MS * 4000;
      while (owed >= STEP_MS && g > 1e-4 && steps < 4000) { g = step(); owed -= STEP_MS; }
      draw();
      if (g > 1e-4 && steps < 4000) raf = requestAnimationFrame(tick);
      else { raf = null; draw(); announce(); }
    };
    raf = requestAnimationFrame(tick);
    draw();
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  }

  // Outputs are drawn up to ±1.6, so the plot keeps 0.6 of a unit beyond True and False.
  const X0 = 116, X1 = 538, MID = 63, SC = 36, AXIS = 140;
  const y = (v) => MID - v * SC;

  function drawPlot(f, t) {
    plot.replaceChildren();
    for (const v of [-1, 0, 1]) {
      plot.append(
        s("line", { x1: X0 - 22, y1: y(v), x2: X1 + 14, y2: y(v), class: `rx-s-${cls(v)}`, "stroke-width": 1, "stroke-opacity": 0.55 }),
        s("text", { x: X0 - 30, y: y(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label", text: ["False  −1", "Unknown  0", "True  +1"][v + 1] })
      );
    }
    for (const v of [-0.5, 0.5]) {
      plot.append(s("line", { x1: X0 - 22, y1: y(v), x2: X1 + 14, y2: y(v), class: "rx-s-mute", "stroke-width": 0.6, "stroke-dasharray": "2 4", "stroke-opacity": 0.7 }));
    }
    // named in the column of the axis labels, clear of the dots and rings
    plot.append(s("text", { x: X0 - 30, y: y(0.5), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: "rounding boundary" }));
    GRID.forEach(([a, b], k) => {
      const x = X0 + (k * (X1 - X0)) / 8, v = Math.max(-1.6, Math.min(1.6, f[k])), near = roundTrit(f[k]);
      plot.append(s("line", { x1: x, y1: y(v), x2: x, y2: y(near), class: `rx-s-${cls(near)}`, "stroke-width": 1.5, "stroke-opacity": 0.8 }));
      if (t) plot.append(s("circle", { cx: x, cy: y(t[k]), r: 7.5, class: "rx-none rx-s-ink", "stroke-width": 1.4 }));
      plot.append(
        s("circle", { cx: x, cy: y(v), r: 5, class: `rx-${cls(near)}` }),
        s("circle", { cx: x, cy: y(v), r: 5, class: "rx-none", stroke: "var(--rx-surface)", "stroke-width": 1 }),
        s("text", { x, y: AXIS, "text-anchor": "middle", class: "rx-mute rx-label", text: `${letter(a)}, ${letter(b)}` })
      );
    });
    plot.append(s("text", { x: X0 - 30, y: AXIS, "text-anchor": "end", class: "rx-mute rx-label", text: "inputs a, b" }));
    const { err, commit } = losses(f, t);
    plot.setAttribute("aria-label", `Outputs of one polynomial neuron on the nine input pairs. ${t ? `Mean squared error to the target gate ${fmt(err, 3)}. ` : ""}Commitment loss ${fmt(commit, 3)}.`);
  }

  const TOP = 14, PITCH = 23, CELL = 20;

  function block(x, corner, rows, cols, draw) {
    const g = s("g", {});
    g.append(s("text", { x: x + 16, y: 9, "text-anchor": "end", class: "rx-mute rx-small", text: corner }));
    cols.forEach((c, j) => g.append(s("text", { x: x + 22 + j * 46 + 21.5, y: 9, "text-anchor": "middle", class: "rx-mute rx-small", text: c })));
    rows.forEach((r, i) => g.append(s("text", { x: x + 16, y: TOP + i * PITCH + CELL / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: r })));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.append(draw(x + 22 + j * 46, TOP + i * PITCH, i, j));
    return g;
  }

  function numCell(x, y0, text, klass) {
    return s("g", {},
      s("rect", { x, y: y0, width: 43, height: CELL, rx: 3, class: klass }),
      s("text", { x: x + 21.5, y: y0 + CELL / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-num", text }));
  }

  function drawGrids(f) {
    grids.replaceChildren();
    const tv = ["F", "U", "T"];
    grids.append(
      block(10, "", ["1", "a", "a²"], ["1", "b", "b²"], (x, y0, i, j) => numCell(x, y0, fmt(w[POWERS.findIndex(([p, q]) => p === i && q === j)]), "rx-blank")),
      block(202, "a \\ b", tv, tv, (x, y0, i, j) => numCell(x, y0, fmt(f[i * 3 + j]), `rx-${cls(roundTrit(f[i * 3 + j]))}-tint`)),
      block(394, "a \\ b", tv, tv, (x, y0, i, j) => {
        const v = roundTrit(f[i * 3 + j]);
        return s("g", {},
          s("rect", { x, y: y0, width: 43, height: CELL, rx: 3, class: `rx-${cls(v)}-tint` }),
          s("rect", { x, y: y0, width: 43, height: CELL, rx: 3, class: `rx-none rx-s-${cls(v)}`, "stroke-width": 1 }),
          s("text", { x: x + 21.5, y: y0 + CELL / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: letter(v) }));
      })
    );
    const mid = TOP + PITCH + CELL / 2;
    for (const [x, label] of [[174, "evaluate"], [366, "round"]]) {
      grids.append(
        s("text", { x: x + 13, y: mid - 10, "text-anchor": "middle", class: "rx-mute rx-small", text: label }),
        s("path", { d: `M${x} ${mid} h26 m-6 -5 l6 5 l-6 5`, class: "rx-none rx-s-mute", "stroke-width": 1.2 })
      );
    }
    const gate = named(f.map(roundTrit));
    grids.append(s("text", { x: 416, y: 93, class: "rx-mute rx-small", text: gate.words + gate.rule }));
  }

  // What the neuron rounds to, in words; a named gate's rule follows as a formula.
  function summary() {
    const f = matvec(V, w), t = target(), { err, commit } = losses(f, t);
    const table = f.map(roundTrit), gate = named(table);
    const diff = t ? table.filter((v, k) => v !== t[k]).length : 0;
    const words = !t ? gate.words
      : diff === 0 ? `the target, ${TARGETS[key].name}`
      : `a gate that differs from ${TARGETS[key].name} in ${diff} of 9 entries`;
    return { err, commit, words, rule: t ? "" : gate.rule };
  }

  function draw() {
    const f = matvec(V, w), t = target();
    drawPlot(f, t);
    drawGrids(f);
    const { err, commit, words, rule: r } = summary();
    train.textContent = raf ? "Pause" : "Train";
    rings.hidden = !t;
    account.replaceChildren(
      hard ? "After hardening " : `At step ${steps} `,
      t ? `the error to the target is ${fmt(err, 3)} and ` : "",
      "the commitment ", commitment, ` is ${fmt(commit, 3)}; the neuron rounds to ${words}`,
      r ? setMath(rule, tex(r)) : "", ".");
  }

  function announce() {
    const { err, commit, words, rule: r } = summary();
    status.textContent = `${hard ? "Hardened." : `Stopped at step ${steps}.`} ${err === null ? "" : `Error to target ${fmt(err, 3)}.`} Commitment loss ${fmt(commit, 3)}. The neuron rounds to ${words}${r}.`;
  }

  draw();
}
