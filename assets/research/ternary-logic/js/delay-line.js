// A bounded window operator as a recurrent ternary circuit. □[0,3] μ is a
// shift register of the last four samples feeding a tree of two-input AND
// gates (min); ◇[0,3] μ is the same register with OR gates (max).
// This is the plain register of length w that the paper describes
// (R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/3-analysis.tex:208 and :221);
// its size, 4 trits, is B(□[0,3] μ) = w = 4 from Definition 4 (same file, :190-196).

import { h, s, cell, cls, letter, word, loop, playButton } from "./core.js";

// The input stream of the slide (slides/PST_RDTLGN_combined.qmd:1619).
const STREAM = [1, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1, 1, 1, 0, 0, 1, 1, 1, -1, -1, -1, -1, 0, -1, -1, -1, 1, -1, -1, -1];
const OPS = {
  and: { name: "□[0,3]: windowed AND", op: "□", gate: "AND", rule: "min", sym: "∧", f: Math.min, wins: -1 },
  or: { name: "◇[0,3]: windowed OR", op: "◇", gate: "OR", rule: "max", sym: "∨", f: Math.max, wins: 1 },
};
const STEP_MS = 900;
const SL = 20, SR = 540; // x range of the strips; the buttons above the drawing use the same columns

// Register and outputs after reading samples 0 to t from the all-Unknown state.
// Everything drawn is recomputed from here, so edits to past samples take effect.
function run(p, t, f) {
  let reg = [0, 0, 0, 0];
  const outs = [];
  for (let i = 0; i <= t; i++) {
    reg = [p[i], reg[0], reg[1], reg[2]];
    outs.push(f(f(reg[3], reg[2]), f(reg[1], reg[0])));
  }
  return { reg: [reg[3], reg[2], reg[1], reg[0]], outs };
}

export function mount(root) {
  let p = STREAM.slice(), key = "and", t = 0;
  const n = STREAM.length, dx = (SR - SL) / n, cx = (i) => SL + (i + 0.5) * dx;

  const ctl = loop(root, () => { t = (t + 1) % n; draw(); }, STEP_MS);
  if (!ctl.playing) t = 11;
  const play = playButton(ctl, "input stream");

  const ins = p.map((_, i) => h("button", { type: "button", onclick: () => { p[i] = p[i] === 1 ? -1 : p[i] + 1; draw(); } }));
  const svg = s("svg", { viewBox: "0 0 560 292", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const ops = Object.keys(OPS).map((k) => h("button", { class: "rx-btn", type: "button", text: OPS[k].name, onclick: () => { key = k; draw(); } }));
  const step = h("button", { class: "rx-btn", type: "button", text: "Step", onclick: () => { if (ctl.playing) play.click(); t = (t + 1) % n; draw(); } });
  const reset = h("button", { class: "rx-btn", type: "button", text: "Reset", "aria-label": "Reset the input stream", onclick: () => { p = STREAM.slice(); t = 0; draw(); } });

  root.append(
    h("div", { class: "rx-dl" },
      h("div", { class: "rx-dl-head", text: "example input stream p(τ), time runs left to right · press a sample to cycle it F → U → T" }),
      h("div", { class: "rx-controls rx-dl-in", style: `grid-template-columns: repeat(${n}, minmax(0, 1fr))` }, ...ins),
      svg),
    h("div", { class: "rx-controls" }, play, step, ...ops, reset),
    readout);

  const RX = [60, 150, 240, 330], RY = 50, RS = 36, SUBS = ["p(t−3)", "p(t−2)", "p(t−1)", "p(t)"];
  const GA = [105, 140], GB = [285, 140], GR = [195, 205], GRAD = 13;

  const wire = (d, v) => s("path", { d, class: `rx-none rx-s-${cls(v)}`, "stroke-width": 1.6 });

  function gate(x, y, sym) {
    return s("g", {},
      s("circle", { cx: x, cy: y, r: GRAD, class: "rx-surface rx-s-ink", "stroke-width": 1.2 }),
      s("text", { x, y, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: sym }));
  }

  function drawCircuit(o, reg, outs) {
    const g1 = o.f(reg[0], reg[1]), g2 = o.f(reg[2], reg[3]), y = o.f(g1, g2);

    // which samples sit in the register, and the newest one entering it
    const a = Math.max(0, t - 3), right = t < n - 3;
    svg.append(
      s("path", { d: `M${cx(a) - dx / 2 + 1} 2 V7 H${cx(t) + dx / 2 - 1} V2`, class: "rx-none rx-s-accent", "stroke-width": 1.4 }),
      s("text", { x: right ? cx(t) + 5 : cx(t) - 5, y: 21, "text-anchor": right ? "start" : "end", class: "rx-accent rx-small", text: `t = ${t}` }),
      wire(`M${cx(t)} 7 V28 H${RX[3]} V${RY - 1}`, reg[3]),
      s("path", { d: `M${RX[3] - 4} ${RY - 7} L${RX[3]} ${RY - 1} L${RX[3] + 4} ${RY - 7}`, class: `rx-none rx-s-${cls(reg[3])}`, "stroke-width": 1.6 })
    );

    reg.forEach((v, k) => {
      svg.append(
        cell(RX[k] - RS / 2, RY, RS, v),
        s("text", { x: RX[k], y: RY + RS + 12, "text-anchor": "middle", class: "rx-mute rx-small", text: SUBS[k] })
      );
      if (k > 0) {
        const x1 = RX[k] - RS / 2 - 4, x2 = RX[k - 1] + RS / 2 + 4, ym = RY + RS / 2;
        svg.append(s("path", { d: `M${x1} ${ym} H${x2} m6 -4 l-6 4 l6 4`, class: "rx-none rx-s-mute", "stroke-width": 1.2 }));
      }
    });

    const top = RY + RS + 18;
    svg.append(
      wire(`M${RX[0]} ${top} L${GA[0]} ${GA[1] - GRAD}`, reg[0]),
      wire(`M${RX[1]} ${top} L${GA[0]} ${GA[1] - GRAD}`, reg[1]),
      wire(`M${RX[2]} ${top} L${GB[0]} ${GB[1] - GRAD}`, reg[2]),
      wire(`M${RX[3]} ${top} L${GB[0]} ${GB[1] - GRAD}`, reg[3]),
      wire(`M${GA[0]} ${GA[1] + GRAD} L${GR[0]} ${GR[1] - GRAD}`, g1),
      wire(`M${GB[0]} ${GB[1] + GRAD} L${GR[0]} ${GR[1] - GRAD}`, g2),
      wire(`M${GR[0] + GRAD} ${GR[1]} H300`, y),
      gate(...GA, o.sym), gate(...GB, o.sym), gate(...GR, o.sym),
      cell((GA[0] + GR[0]) / 2 - 8, (GA[1] + GR[1]) / 2 - 8, 16, g1),
      cell((GB[0] + GR[0]) / 2 - 8, (GB[1] + GR[1]) / 2 - 8, 16, g2),
      cell(300, GR[1] - RS / 2, RS, y),
      s("text", { x: 318, y: GR[1] + RS / 2 + 12, "text-anchor": "middle", class: "rx-mute rx-small", text: "y(t)" })
    );

    const text = (y0, lines) => lines.forEach(([str, klass], k) => svg.append(s("text", { x: 372, y: y0 + k * 13, class: klass, text: str })));
    text(62, [["plain shift register, the cell's state", "rx-ink rx-label"], ["the last w = 4 samples, one trit each,", "rx-mute rx-small"], ["all Unknown before the first sample", "rx-mute rx-small"]]);
    text(180, [[`y(t): verdict of ${o.op}[0,3] μ`, "rx-ink rx-label"], ["for start time t − 3", "rx-mute rx-small"], [`two layers of two-input ${o.gate} gates (${o.rule})`, "rx-mute rx-small"]]);

    svg.append(s("text", { x: SL, y: 252, class: "rx-ink rx-small", text: "output y(τ) at each step τ" }));
    const c = Math.min(dx - 2, 16);
    for (let i = 0; i < n; i++) {
      svg.append(cell(cx(i) - c / 2, 258, c, outs[i], { blank: i >= outs.length }));
      if (i % 5 === 0 || i === n - 1) svg.append(s("text", { x: cx(i), y: 286, "text-anchor": "middle", class: "rx-mute rx-small", text: i }));
    }
    svg.append(s("rect", { x: cx(t) - c / 2 - 2, y: 256, width: c + 4, height: c + 4, rx: 4, class: "rx-none rx-s-accent", "stroke-width": 1.4 }));
    return { g1, g2, y };
  }

  function why(o, reg) {
    if (reg.includes(o.wins)) return `${o.wins < 0 ? "an" : "a"} ${letter(o.wins)} in the window decides ${o.gate}`;
    if (reg.includes(0)) return `no ${letter(o.wins)}, so a U leaves ${o.gate} Unknown`;
    return `every sample is ${letter(-o.wins)}, so ${o.gate} gives ${letter(-o.wins)}`;
  }

  function draw() {
    const o = OPS[key], { reg, outs } = run(p, t, o.f);
    ins.forEach((b, i) => {
      b.className = `${cls(p[i])}${i === t ? " now" : ""}${i > t ? " later" : ""}`;
      b.textContent = letter(p[i]);
      b.setAttribute("aria-label", `Sample p(${i}), ${word(p[i])}${i === t ? ", the newest" : ""}. Press to change.`);
    });
    ops.forEach((b, k) => b.setAttribute("aria-pressed", Object.keys(OPS)[k] === key));
    svg.replaceChildren();
    const { g1, g2, y } = drawCircuit(o, reg, outs);
    readout.replaceChildren(
      `t = ${t} · register p(t−3) … p(t) = ${reg.map(letter).join(" ")} · y(t) = ${letter(y)}`,
      h("span", { class: "rx-dim", text: ` · ${why(o, reg)}` }));
    svg.setAttribute("aria-label", `${o.name} at step ${t}. Register p(t−3) to p(t): ${reg.map(word).join(", ")}. The first-layer ${o.gate} gates give ${word(g1)} and ${word(g2)}; the output y(t) is ${word(y)}.`);
  }

  draw();
}
