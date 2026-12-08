// One polynomial neuron: nine coefficients, nine outputs on the 3 x 3 grid,
// gradient descent toward a target gate, and hardening by rounding.
// The loss is the squared error to the target table plus the commitment term
// of the paper (mean squared distance of the nine outputs to the nearest trit).

import { h, s, GRID, V, matvec, tmatvec, solve, roundTrit, cell, cls, letter, fmt, reducedMotion } from "./core.js";

const TARGETS = {
  and: { name: "AND", rule: "min(a, b)", f: (a, b) => Math.min(a, b) },
  or: { name: "OR", rule: "max(a, b)", f: (a, b) => Math.max(a, b) },
  xor: { name: "XOR", rule: "−ab", f: (a, b) => -(a * b) || 0 },
  none: { name: "no target", rule: "commitment only", f: null },
};
const NAMED = [
  ["AND, min(a, b)", (a, b) => Math.min(a, b)],
  ["OR, max(a, b)", (a, b) => Math.max(a, b)],
  ["XOR, −ab", (a, b) => -(a * b) || 0],
  ["XNOR, ab", (a, b) => a * b],
  ["NOT a", (a) => -a || 0],
  ["NOT b", (a, b) => -b || 0],
  ["the first input, a", (a) => a],
  ["the second input, b", (a, b) => b],
  ["constant False", () => -1],
  ["constant Unknown", () => 0],
  ["constant True", () => 1],
].map(([name, f]) => [name, GRID.map(([a, b]) => f(a, b))]);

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

  const plot = s("svg", { viewBox: "0 0 560 236", role: "img" });
  const grids = s("svg", { viewBox: "0 0 560 150", role: "img", "aria-label": "The nine coefficients, the nine outputs on the grid, and the gate obtained by rounding them." });
  const readout = h("div", { class: "rx-readout", "aria-hidden": "true" });
  const status = h("div", { class: "rx-sr", role: "status" });

  const select = h("select", { "aria-label": "Target gate", onchange: () => { key = select.value; steps = 0; hard = false; stop(); draw(); } },
    ...Object.entries(TARGETS).map(([k, t]) => h("option", { value: k, text: t.f ? `${t.name}, ${t.rule}` : "None (commitment only)" })));
  const train = h("button", { class: "rx-btn", type: "button", onclick: () => (raf ? stop() : start()) });
  const one = h("button", { class: "rx-btn", type: "button", text: "One step", onclick: () => { stop(); hard = false; step(); draw(); } });
  const harden = h("button", { class: "rx-btn", type: "button", text: "Harden", onclick: () => { stop(); w = solve(V, matvec(V, w).map(roundTrit)); hard = true; draw(); announce(); } });
  const fresh = h("button", { class: "rx-btn", type: "button", text: "New start", onclick: () => { stop(); w = Array.from({ length: 9 }, () => 0.45 * gauss()); steps = 0; hard = false; draw(); } });

  root.append(plot, grids,
    h("div", { class: "rx-controls" }, h("label", {}, "Target", select), train, one, harden, fresh),
    readout, status);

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

  const X0 = 100, X1 = 536, MID = 104, SC = 58;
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
    plot.append(s("text", { x: X1 + 14, y: y(0.5) - 5, "text-anchor": "end", class: "rx-mute rx-small", text: "rounding boundary" }));
    GRID.forEach(([a, b], k) => {
      const x = X0 + (k * (X1 - X0)) / 8, v = Math.max(-1.6, Math.min(1.6, f[k])), near = roundTrit(f[k]);
      plot.append(s("line", { x1: x, y1: y(v), x2: x, y2: y(near), class: `rx-s-${cls(near)}`, "stroke-width": 1.5, "stroke-opacity": 0.8 }));
      if (t) plot.append(s("circle", { cx: x, cy: y(t[k]), r: 7.5, class: "rx-none rx-s-ink", "stroke-width": 1.4 }));
      plot.append(
        s("circle", { cx: x, cy: y(v), r: 5, class: `rx-${cls(near)}` }),
        s("circle", { cx: x, cy: y(v), r: 5, class: "rx-none", stroke: "var(--rx-surface)", "stroke-width": 1 }),
        s("text", { x, y: 214, "text-anchor": "middle", class: "rx-mute rx-label", text: `${letter(a)}, ${letter(b)}` })
      );
    });
    plot.append(
      s("text", { x: X0 - 30, y: 214, "text-anchor": "end", class: "rx-mute rx-label", text: "inputs a, b" }),
      s("text", { x: X0 - 30, y: 230, "text-anchor": "end", class: "rx-mute rx-small", text: t ? "ring: target" : "" })
    );
    const { err, commit } = losses(f, t);
    plot.setAttribute("aria-label", `Outputs of one polynomial neuron on the nine input pairs. ${t ? `Mean squared error to the target gate ${fmt(err, 3)}. ` : ""}Commitment loss ${fmt(commit, 3)}.`);
  }

  function block(x, title, corner, rows, cols, draw) {
    const g = s("g", {});
    g.append(
      s("text", { x: x + 22, y: 12, class: "rx-ink rx-head", text: title }),
      s("text", { x: x + 16, y: 30, "text-anchor": "end", class: "rx-mute rx-small", text: corner })
    );
    cols.forEach((c, j) => g.append(s("text", { x: x + 22 + j * 46 + 21.5, y: 30, "text-anchor": "middle", class: "rx-mute rx-small", text: c })));
    rows.forEach((r, i) => g.append(s("text", { x: x + 16, y: 36 + i * 27 + 12, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: r })));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.append(draw(x + 22 + j * 46, 36 + i * 27, i, j));
    return g;
  }

  function numCell(x, y0, text, klass) {
    return s("g", {},
      s("rect", { x, y: y0, width: 43, height: 24, rx: 3, class: klass }),
      s("text", { x: x + 21.5, y: y0 + 12, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-num", text }));
  }

  function drawGrids(f) {
    grids.replaceChildren();
    const tv = ["F", "U", "T"];
    grids.append(
      block(10, "coefficients w", "", ["1", "a", "a²"], ["1", "b", "b²"], (x, y0, i, j) => numCell(x, y0, fmt(w[POWERS.findIndex(([p, q]) => p === i && q === j)]), "rx-blank")),
      block(202, "outputs on the grid", "a \\ b", tv, tv, (x, y0, i, j) => numCell(x, y0, fmt(f[i * 3 + j]), `rx-${cls(roundTrit(f[i * 3 + j]))}-tint`)),
      block(394, "rounded: a logic gate", "a \\ b", tv, tv, (x, y0, i, j) => {
        const v = roundTrit(f[i * 3 + j]);
        return s("g", {},
          s("rect", { x, y: y0, width: 43, height: 24, rx: 3, class: `rx-${cls(v)}-tint` }),
          s("rect", { x, y: y0, width: 43, height: 24, rx: 3, class: `rx-none rx-s-${cls(v)}`, "stroke-width": 1 }),
          s("text", { x: x + 21.5, y: y0 + 12, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: letter(v) }));
      })
    );
    for (const [x, label] of [[174, "evaluate"], [366, "round"]]) {
      grids.append(
        s("text", { x: x + 13, y: 64, "text-anchor": "middle", class: "rx-mute rx-small", text: label }),
        s("path", { d: `M${x} 75 h26 m-6 -5 l6 5 l-6 5`, class: "rx-none rx-s-mute", "stroke-width": 1.2 })
      );
    }
    const name = gateName(f.map(roundTrit));
    grids.append(s("text", { x: 416, y: 134, class: "rx-mute rx-small", text: name }));
  }

  function gateName(table) {
    const hit = NAMED.find(([, t]) => t.every((v, k) => v === table[k]));
    return hit ? hit[0] : "one of the 19,683 two-input gates";
  }

  function summary() {
    const f = matvec(V, w), t = target(), { err, commit } = losses(f, t);
    const table = f.map(roundTrit);
    const diff = t ? table.filter((v, k) => v !== t[k]).length : 0;
    const verdict = !t ? `rounds to ${gateName(table)}`
      : diff === 0 ? `rounds to the target, ${TARGETS[key].name}`
      : `rounds to a gate that differs from ${TARGETS[key].name} in ${diff} of 9 entries`;
    return { err, commit, verdict };
  }

  function draw() {
    const f = matvec(V, w), t = target();
    drawPlot(f, t);
    drawGrids(f);
    const { err, commit, verdict } = summary();
    train.textContent = raf ? "Pause" : "Train";
    readout.replaceChildren(
      h("span", { class: "rx-dim", text: hard ? "hardened · " : `step ${steps} · ` }),
      t ? `error to target ${fmt(err, 3)} · ` : "",
      `commitment ${fmt(commit, 3)} · `,
      h("span", { class: "rx-dim", text: verdict })
    );
  }

  function announce() {
    const { err, commit, verdict } = summary();
    status.textContent = `${hard ? "Hardened." : `Stopped at step ${steps}.`} ${err === null ? "" : `Error to target ${fmt(err, 3)}.`} Commitment loss ${fmt(commit, 3)}. The neuron ${verdict}.`;
  }

  draw();
}
