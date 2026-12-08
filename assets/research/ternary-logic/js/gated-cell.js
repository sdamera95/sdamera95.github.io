// The gated state update on a row of trits.
// c = g_f * h + (1 - |g_f|) * g_w, then clip. At the three truth values the
// selector g_f keeps (+1), negates (-1) or overwrites (0) each state trit.

import { h, s, cell, cls, letter, numeral, word } from "./core.js";

const N = 8;
const OPS = { 1: "keep", "-1": "negate", 0: "write" };
const next = (v) => (v === 1 ? -1 : v + 1); // -1 -> 0 -> +1 -> -1
const update = (gf, hp, gw) => Math.max(-1, Math.min(1, gf * hp + (1 - Math.abs(gf)) * gw));
const rand = () => Math.floor(Math.random() * 3) - 1;

export function mount(root) {
  let hp = [0, 0, 0, 1, -1, 1, -1, 0];
  let gf = [0, 0, 1, 1, 1, -1, -1, 0];
  let gw = [1, -1, 1, 0, -1, 1, 0, 0];

  const svg = s("svg", { viewBox: "0 0 560 226", role: "group", "aria-label": "Gated state update. Each column is one state trit: its previous value, its selector, its write candidate, and the new value." });
  const readout = h("div", { class: "rx-readout" });
  root.append(svg,
    h("div", { class: "rx-controls" },
      h("button", { class: "rx-btn", type: "button", text: "State all unknown", onclick: () => { hp = hp.map(() => 0); draw(); } }),
      h("button", { class: "rx-btn", type: "button", text: "Selectors all keep", onclick: () => { gf = gf.map(() => 1); draw(); } }),
      h("button", { class: "rx-btn", type: "button", text: "Selectors all write", onclick: () => { gf = gf.map(() => 0); draw(); } }),
      h("button", { class: "rx-btn", type: "button", text: "Random", onclick: () => { hp = hp.map(rand); gf = gf.map(rand); gw = gw.map(rand); draw(); } })),
    readout);

  const X0 = 176, DX = 46, SIZE = 34;
  const ROWS = [
    { y: 22, name: "previous state", sym: ["h(t − 1)"] },
    { y: 68, name: "selector", sym: ["g", "f"] },
    { y: 128, name: "write candidate", sym: ["g", "w"] },
    { y: 186, name: "new state", sym: ["h(t)"] },
  ];

  // A cell the reader can click or reach with the keyboard to cycle its value.
  function editable(x, y, v, what, set, label) {
    const g = cell(x, y, SIZE, v, { label });
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", `${what}: ${word(v)}. Activate to change.`);
    g.style.cursor = "pointer";
    const go = () => { set(next(v)); draw(); };
    g.addEventListener("click", go);
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    return g;
  }

  function draw() {
    const focus = document.activeElement && svg.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    svg.replaceChildren();
    for (const r of ROWS) {
      svg.append(
        s("text", { x: X0 - 16, y: r.y + SIZE / 2 - 6, "text-anchor": "end", class: "rx-ink rx-label", text: r.name }),
        s("text", { x: X0 - 16, y: r.y + SIZE / 2 + 8, "text-anchor": "end", class: "rx-mute rx-small" }, r.sym[0],
          r.sym[1] ? s("tspan", { dy: 2.5, "font-size": 7.5, text: r.sym[1] }) : null)
      );
    }
    const out = hp.map((v, i) => update(gf[i], v, gw[i]));
    for (let i = 0; i < N; i++) {
      const x = X0 + i * DX;
      const cells = [
        editable(x, ROWS[0].y, hp[i], `Previous state, trit ${i + 1}`, (v) => (hp[i] = v), letter),
        editable(x, ROWS[1].y, gf[i], `Selector, trit ${i + 1}`, (v) => (gf[i] = v), numeral),
        editable(x, ROWS[2].y, gw[i], `Write candidate, trit ${i + 1}`, (v) => (gw[i] = v), letter),
      ];
      cells.forEach((c, r) => { c.dataset.k = `${r}-${i}`; svg.append(c); });
      // the write candidate matters only when the selector is 0
      if (gf[i] !== 0) cells[2].setAttribute("opacity", 0.35);
      svg.append(
        s("text", { x: x + SIZE / 2, y: 115, "text-anchor": "middle", class: "rx-mute rx-small", text: OPS[gf[i]] }),
        cell(x, ROWS[3].y, SIZE, out[i])
      );
    }
    svg.append(s("line", { x1: X0 - 6, y1: 174, x2: X0 + (N - 1) * DX + SIZE + 6, y2: 174, class: "rx-s-line", "stroke-width": 1 }));
    if (focus) svg.querySelector(`[data-k="${focus}"]`)?.focus();
    const count = (op) => gf.filter((v) => OPS[v] === op).length;
    const loaded = out.filter((v, i) => hp[i] === 0 && v !== 0).length;
    readout.textContent = `keep ${count("keep")} · negate ${count("negate")} · write ${count("write")} · trits that went from unknown to a decided value: ${loaded}`;
  }

  draw();
}
