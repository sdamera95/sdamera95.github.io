// Information monotonicity on the Hasse diagram of the nine input pairs.
// Definitions: R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/2-preliminaries.tex:47-75
// (Definitions 1-3), extended componentwise to pairs (2-preliminaries.tex:65).
// Edges are the cover relations of the information order on pairs, computed below.
// Checking covers decides IM exactly, because the order on outputs is transitive;
// the verdicts are nevertheless taken over all comparable pairs.

import { h, s, uid, GRID, TRITS, cls, letter, word, loop, playButton } from "./core.js";

const infoLe = (x, y) => x === 0 || x === y;
const below = (le) => GRID.flatMap(([a, b], i) => GRID.flatMap(([c, d], j) => (i !== j && le(a, c) && le(b, d) ? [[i, j]] : [])));
const covers = (P) => P.filter(([i, j]) => !P.some(([p, q]) => p === i && P.some(([r, t]) => r === q && t === j)));
const IM_PAIRS = below(infoLe), NM_PAIRS = below((x, y) => x <= y);
const EDGES = covers(IM_PAIRS), NM_COVERS = covers(NM_PAIRS);

const GATES = [
  ["AND", "g(a, b) = a ∧ b = min(a, b)", (a, b) => Math.min(a, b)],
  ["OR", "g(a, b) = a ∨ b = max(a, b)", (a, b) => Math.max(a, b)],
  ["NOT a", "g(a, b) = ¬a = −a", (a) => -a],
  ["−ab", "g(a, b) = −ab, the Kleene XOR", (a, b) => -(a * b)],
  ["clip(a + b)", "g(a, b) = clip(a + b), the saturating sum", (a, b) => Math.max(-1, Math.min(1, a + b))],
].map(([key, title, f]) => [key, title, GRID.map(([a, b]) => f(a, b) || 0)]);
const EDIT = GATES.length;

// Node positions: one row per number of decided inputs, more information higher up.
const ROWS = [[[0, 0]], [[-1, 0], [0, -1], [0, 1], [1, 0]], [[-1, -1], [-1, 1], [1, -1], [1, 1]]];
const XS = [140, 260, 380, 500], YS = [288, 190, 92];
const POS = GRID.map(([a, b]) => {
  const r = (a !== 0) + (b !== 0), k = ROWS[r].findIndex(([p, q]) => p === a && q === b);
  return r === 0 ? [320, YS[0]] : [XS[k], YS[r]];
});

const pair = (i) => `(${letter(GRID[i][0])}, ${letter(GRID[i][1])})`;

export function mount(root) {
  let key = 0, t = GATES[0][2].slice();

  const svg = s("svg", { viewBox: "0 0 560 330", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const status = h("div", { class: "rx-sr", role: "status" });
  const arrow = uid("hs-arrow");

  const ctl = loop(root, () => { key = key + 1 < EDIT ? key + 1 : 0; t = GATES[key][2].slice(); draw(); }, 3200);
  const play = playButton(ctl, "tour of the five gates");
  const touch = () => { if (ctl.playing) play.click(); };

  const gateButtons = GATES.map(([name], k) => h("button", { class: "rx-btn", type: "button", text: name,
    onclick: () => { touch(); key = k; t = GATES[k][2].slice(); draw(); announce(); } }));
  const editButton = h("button", { class: "rx-btn", type: "button", text: "Edit the table",
    onclick: () => { touch(); key = EDIT; draw(); announce(); } });

  const cells = GRID.map(([a, b], i) => h("button", { type: "button",
    onclick: () => { touch(); key = EDIT; t[i] = t[i] === 1 ? -1 : t[i] + 1; draw(); announce(); } }));
  const grid = h("div", { class: "rx-hs-grid", role: "group", "aria-label": "Truth table of g: rows a, columns b" },
    h("span", { text: "a \\ b" }), ...TRITS.map((v) => h("span", { text: letter(v) })),
    ...TRITS.flatMap((a, r) => [h("span", { text: letter(a) }), ...cells.slice(r * 3, r * 3 + 3)]));

  root.append(svg,
    h("div", { class: "rx-controls" }, h("span", { text: "Gate" }), ...gateButtons, editButton, play),
    h("div", { class: "rx-controls" }, grid, h("span", { text: "Click a cell to change its output: F, then U, then T." })),
    readout, status);

  function verdict() {
    const bad = EDGES.filter(([i, j]) => t[i] !== 0 && t[i] !== t[j]);
    const im = IM_PAIRS.every(([i, j]) => infoLe(t[i], t[j]));
    const nm = NM_PAIRS.every(([i, j]) => t[i] <= t[j]);
    const drop = NM_COVERS.find(([i, j]) => t[i] > t[j]);
    return { bad, im, nm, drop };
  }

  function draw() {
    const { bad, im, nm, drop } = verdict();
    svg.replaceChildren(
      s("defs", {}, s("marker", { id: arrow, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto" },
        s("path", { d: "M0,0 L10,5 L0,10 z", class: "rx-mute" }))),
      s("text", { x: 8, y: 16, class: "rx-ink rx-head", text: key === EDIT ? "g(a, b) = the table below, as edited" : GATES[key][1] }),
      s("text", { x: 8, y: 34, class: "rx-ink rx-label",
        text: `${im ? "information monotone, no edge violated" : `not information monotone, ${bad.length} ${bad.length === 1 ? "edge" : "edges"} violated (dashed)`} · ${nm ? "numerically monotone" : "not numerically monotone"}` }),
      s("line", { x1: 40, y1: 306, x2: 40, y2: 70, class: "rx-s-mute", "stroke-width": 1.2, "marker-end": `url(#${arrow})` }),
      s("text", { x: 28, y: 188, "text-anchor": "middle", transform: "rotate(-90 28 188)", class: "rx-mute rx-label", text: "more information about (a, b)" })
    );
    for (const [i, j] of EDGES) {
      const v = bad.some(([p, q]) => p === i && q === j);
      svg.append(s("line", { x1: POS[i][0], y1: POS[i][1], x2: POS[j][0], y2: POS[j][1],
        class: v ? "rx-s-accent" : "rx-s-line", "stroke-width": v ? 2.6 : 1.2, "stroke-dasharray": v ? "7 4" : null }));
    }
    GRID.forEach(([a], i) => {
      const [x, y] = POS[i], row = YS.indexOf(y);
      svg.append(
        s("circle", { cx: x, cy: y, r: 17, class: `rx-${cls(t[i])}-tint` }),
        s("circle", { cx: x, cy: y, r: 17, class: `rx-none rx-s-${cls(t[i])}`, "stroke-width": 1.4 }),
        s("text", { x, y, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: letter(t[i]) })
      );
      // middle-row labels sit beside the node, away from the edges into it
      const side = row === 1 ? (a < 0 || (a === 0 && x < 320) ? -1 : 1) : 0;
      svg.append(s("text", { x: x + side * 24, y: row === 2 ? y - 27 : row === 0 ? y + 30 : y,
        "text-anchor": side < 0 ? "end" : side > 0 ? "start" : "middle", "dominant-baseline": "central", class: "rx-mute rx-label", text: pair(i) }));
    });
    svg.setAttribute("aria-label", `Hasse diagram of the information order on the nine input pairs (a, b), each node showing the output of ${key === EDIT ? "the edited gate" : GATES[key][1]}. ${bad.length} of ${EDGES.length} edges violated.`);

    gateButtons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === key)));
    editButton.setAttribute("aria-pressed", String(key === EDIT));
    cells.forEach((b, i) => {
      b.className = `rx-hs-${cls(t[i])}`;
      b.textContent = letter(t[i]);
      b.setAttribute("aria-label", `a ${word(GRID[i][0])}, b ${word(GRID[i][1])}: output ${word(t[i])}. Change`);
    });

    readout.replaceChildren(
      bad.length ? `violated: ${bad.map(([i, j]) => `${pair(i)} to ${pair(j)}, ${letter(t[i])} became ${letter(t[j])}`).join("; ")}`
        : h("span", { class: "rx-dim", text: "no edge from a decided output to a different output" }),
      h("br", {}),
      drop ? `not numerically monotone: ${pair(drop[0])} ≤ ${pair(drop[1])}, but g falls from ${letter(t[drop[0]])} to ${letter(t[drop[1]])}`
        : h("span", { class: "rx-dim", text: "raising an input in F < U < T never lowers the output" })
    );
  }

  function announce() {
    const { bad, im, nm } = verdict();
    status.textContent = `${key === EDIT ? "Edited gate" : GATES[key][0]}: ${im ? "information monotone" : `not information monotone, ${bad.length} edges violated`}, ${nm ? "numerically monotone" : "not numerically monotone"}.`;
  }

  draw();
}
