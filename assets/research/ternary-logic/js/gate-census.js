// The census of all 3^9 = 19,683 two-input ternary gates by the two
// monotonicity properties, enumerated in the reader's browser on mount.
// Definitions: R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/2-preliminaries.tex:47-75
// (Definitions 1-3). The paper states the counts at 2-preliminaries.tex:90-93 and :134;
// they are deliberately not written here, so the figure shows what the enumeration finds.

import { h, s, GRID, cell } from "./core.js";

const infoLe = (x, y) => x === 0 || x === y;

// Pairs (i, j) of grid points with GRID[i] below GRID[j], componentwise in the given order.
const below = (le) => GRID.flatMap(([a, b], i) => GRID.flatMap(([c, d], j) => (i !== j && le(a, c) && le(b, d) ? [[i, j]] : [])));
const NM_PAIRS = below((x, y) => x <= y);
const IM_PAIRS = below(infoLe);
const isNM = (t) => NM_PAIRS.every(([i, j]) => t[i] <= t[j]);
const isIM = (t) => IM_PAIRS.every(([i, j]) => infoLe(t[i], t[j]));

const table = (f) => GRID.map(([a, b]) => f(a, b) || 0);
const same = (t, u) => t.every((v, k) => v === u[k]);

// Named the way the paper names them (2-preliminaries.tex:124-127, 134-135); matched by truth table, not by position.
const NAMED = [
  [["AND", "a ∧ b"], (a, b) => Math.min(a, b)],
  [["OR", "a ∨ b"], (a, b) => Math.max(a, b)],
  [["π₁ = a"], (a) => a],
  [["π₂ = b"], (a, b) => b],
  [["constant", "F"], () => -1],
  [["constant", "U"], () => 0],
  [["constant", "T"], () => 1],
].map(([name, f]) => [name, table(f)]);

// Examples placed in whichever region the test puts them; examples from 2-preliminaries.tex:124-127 and the slide deck.
const EXAMPLES = [
  ["clip(a + b)", (a, b) => Math.max(-1, Math.min(1, a + b))],
  ["¬a", (a) => -a],
  ["NAND", (a, b) => -Math.min(a, b)],
  ["NOR", (a, b) => -Math.max(a, b)],
  ["XOR = −ab", (a, b) => -(a * b)],
  ["IMPLIES = max(−a, b)", (a, b) => Math.max(-a, b)],
].map(([name, f]) => [name, table(f)]);

function census() {
  const c = { all: 0, nm: 0, im: 0, both: 0, neither: 0, nmVar: 0, imVar: 0, bothVar: 0 }, both = [];
  for (let k = 0; k < 3 ** 9; k++) {
    const t = [];
    for (let i = 0, x = k; i < 9; i++, x = Math.floor(x / 3)) t.push((x % 3) - 1);
    const nm = isNM(t), im = isIM(t), varies = t.some((v) => v !== t[0]);
    c.all++;
    if (nm) { c.nm++; if (varies) c.nmVar++; }
    if (im) { c.im++; if (varies) c.imVar++; }
    if (nm && im) { c.both++; if (varies) c.bothVar++; both.push(t); }
    if (!nm && !im) c.neither++;
  }
  return { c, both };
}

const n = (x) => x.toLocaleString("en-US");

export function mount(root) {
  const t0 = performance.now();
  const { c, both } = census();
  const ms = performance.now() - t0;

  const region = (t) => (isNM(t) ? (isIM(t) ? "both" : "nm") : isIM(t) ? "im" : "neither");
  const examples = (r) => EXAMPLES.filter(([, t]) => region(t) === r).map(([name]) => name);

  const svg = s("svg", { viewBox: "0 0 560 452", role: "img",
    "aria-label": `Two overlapping regions over all ${n(c.all)} two-input ternary gates: ${c.nm} numerically monotone, ${c.im} information monotone, ${c.both} in both, ${n(c.neither)} in neither. Below, the ${c.both} gates in both as truth tables.` });
  const txt = (x, y, text, klass, anchor = "middle", extra = {}) => s("text", { x, y, "text-anchor": anchor, class: klass, text, ...extra });
  const big = (x, y, v) => txt(x, y, n(v), "rx-ink", "middle", { "font-size": 22, "font-weight": 700 });

  svg.append(
    s("rect", { x: 1, y: 1, width: 558, height: 266, rx: 6, class: "rx-none rx-s-line", "stroke-width": 1 }),
    txt(12, 18, `all two-input ternary gates: 3⁹ = ${n(c.all)}`, "rx-mute rx-label", "start"),
    txt(548, 256, `neither: ${n(c.neither)}`, "rx-mute rx-label", "end"),

    s("ellipse", { cx: 205, cy: 156, rx: 150, ry: 88, class: "rx-accent", "fill-opacity": 0.07 }),
    s("ellipse", { cx: 355, cy: 156, rx: 150, ry: 88, class: "rx-mute", "fill-opacity": 0.09 }),
    s("ellipse", { cx: 205, cy: 156, rx: 150, ry: 88, class: "rx-none rx-s-accent", "stroke-width": 1.5 }),
    s("ellipse", { cx: 355, cy: 156, rx: 150, ry: 88, class: "rx-none rx-s-ink", "stroke-width": 1.2, "stroke-dasharray": "5 3" }),

    txt(150, 42, `numerically monotone (NM): ${c.nm}`, "rx-accent rx-head"),
    txt(150, 56, `${c.nmVar} non-constant · respects ≤`, "rx-mute rx-small"),
    txt(410, 42, `information monotone (IM): ${c.im}`, "rx-ink rx-head"),
    txt(410, 56, `${c.imVar} non-constant · respects ⊑`, "rx-mute rx-small"),

    big(128, 146, c.nm - c.both),
    txt(128, 162, "NM only", "rx-mute rx-small"),
    big(280, 140, c.both),
    txt(280, 156, "in both", "rx-mute rx-small"),
    txt(280, 169, `${c.bothVar} non-constant`, "rx-mute rx-small"),
    txt(280, 190, "listed below", "rx-mute rx-small"),
    big(426, 146, c.im - c.both),
    txt(426, 162, "IM only", "rx-mute rx-small"),
  );
  // joins names into short lines so the list stays inside its region
  const wrap = (names) => names.reduce((out, nm) => {
    const last = out[out.length - 1];
    if (last && last.length + nm.length < 16) out[out.length - 1] = `${last}, ${nm}`;
    else out.push(nm);
    return out;
  }, []);
  wrap(examples("nm")).forEach((line, k) => svg.append(txt(128, 182 + k * 12, line, "rx-ink rx-small")));
  wrap(examples("im")).forEach((line, k) => svg.append(txt(426, 182 + k * 12, line, "rx-ink rx-small")));

  // the gates in both: non-constant first, named ones leading, constants last
  const name = (t) => { const hit = NAMED.find(([, u]) => same(t, u)); return hit ? hit[0] : []; };
  const rank = (t) => { const k = NAMED.findIndex(([, u]) => same(t, u)); return k < 0 ? 4 : k < 4 ? k : 10 + k; };
  const list = both.slice().sort((t, u) => rank(t) - rank(u));

  svg.append(txt(12, 292, `The ${c.both} gates in both, as truth tables: rows a, columns b, each in the order F, U, T.`, "rx-ink rx-label", "start"));
  const SZ = 15, SLOT = 54, X0 = 10;
  list.forEach((t, k) => {
    const x = X0 + (k % 10) * SLOT + (SLOT - 3 * SZ) / 2, y = 306 + Math.floor(k / 10) * 74;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) svg.append(cell(x + j * SZ, y + i * SZ, SZ, t[i * 3 + j], { r: 2 }));
    if (t.every((v) => v === t[0])) svg.append(s("rect", { x: x - 3, y: y - 3, width: 3 * SZ + 6, height: 3 * SZ + 6, rx: 4, class: "rx-none rx-s-mute", "stroke-width": 1, "stroke-dasharray": "3 2" }));
    name(t).forEach((line, i) => svg.append(txt(x + 1.5 * SZ, y + 3 * SZ + 13 + i * 11, line, i ? "rx-mute rx-small" : "rx-ink rx-small")));
  });

  const readout = h("div", { class: "rx-readout" },
    `Counted in your browser when this figure loaded: all ${n(c.all)} truth tables, each tested against both definitions, in ${Math.max(1, Math.round(ms))} ms.`);

  root.append(svg, readout);
}
