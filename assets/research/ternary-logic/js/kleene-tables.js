// Kleene's strong three-valued logic K3 on F = −1, U = 0, T = +1: AND is min,
// OR is max, NOT is negation (C:1273). Every cell is computed from those rules.
// Beside the tables are the two orders on the three values: the numerical
// order F < U < T, and the information order, where U is below both F and T
// and the decided values F and T are incomparable (C:345, C:352-380).

import { h, s, TRITS, cls, letter, numeral, word, cell } from "./core.js";
import { setMath } from "../../common/js/math.js";

const NOT = (a) => -a || 0; // || 0 turns −0 into 0
const tex = (v) => (v > 0 ? "+1" : v < 0 ? "-1" : "0"); // a truth value inside a formula
const CS = 30, STEP = 34; // cell size, and cell size plus gap

// Node positions [x, y] in the two Hasse diagrams; larger values sit higher.
const CHAIN = { 1: [50, 72], 0: [50, 136], [-1]: [50, 200] };
const INFO = { [-1]: [135, 104], 1: [255, 104], 0: [195, 200] };

export function mount(root) {
  let a = 1, b = 0; // T ∧ U = U, the example the slide gives (C:1275)

  const tables = s("svg", { viewBox: "0 0 310 264", role: "img", style: "--rx-minw: 300px" });
  const orders = s("svg", { viewBox: "0 0 290 264", role: "img", style: "--rx-minw: 280px" });
  // the three connectives at the chosen inputs, each a formula followed by its truth value's letter
  const parts = [0, 1, 2].map(() => ({ f: h("span", { class: "rx-math" }), w: h("span", {}) }));
  const readout = h("p", { class: "rx-account", "aria-live": "polite" }, ...parts.flatMap(({ f, w }) => [f, w]));

  const buttons = { a: [], b: [] };
  const row = (name) => h("div", { class: "rx-controls", role: "group", "aria-label": `input ${name}`, style: name === "b" ? "margin-top: 0.4rem" : null },
    h("span", { text: name, style: "min-width: 1em; font-style: italic" }),
    ...TRITS.map((v) => {
      const btn = h("button", { class: "rx-btn", type: "button", text: `${letter(v)} ${numeral(v)}`, onclick: () => { if (name === "a") a = v; else b = v; draw(); } });
      buttons[name].push(btn);
      return btn;
    }));

  root.append(
    h("div", { class: "rx-split", style: "--rx-left: 310fr; --rx-right: 290fr" }, tables, orders),
    row("a"), row("b"), readout);

  // One truth table; the cell for the current inputs gets an ink outline and
  // its row and column headers turn bold.
  function table(x0, y0, head, rule, corner, colSel, rows) {
    const g = s("g", {});
    const gx = x0 + 30;
    g.append(
      s("text", { x: x0, y: y0 + 12, class: "rx-ink rx-head", text: head }),
      s("text", { x: x0, y: y0 + 28, class: "rx-mute rx-label", text: rule }),
      s("text", { x: gx - 8, y: y0 + 50, "text-anchor": "end", class: "rx-mute rx-small", text: corner })
    );
    TRITS.forEach((v, j) => g.append(s("text", { x: gx + j * STEP + CS / 2, y: y0 + 50, "text-anchor": "middle", class: v === colSel ? "rx-ink rx-head" : "rx-mute rx-label", text: letter(v) })));
    rows.forEach(([label, vals, sel], i) => {
      const y = y0 + 58 + i * STEP;
      g.append(s("text", { x: gx - 8, y: y + CS / 2, "text-anchor": "end", "dominant-baseline": "central", class: sel ? "rx-ink rx-head" : "rx-mute rx-label", text: label }));
      vals.forEach((v, j) => {
        g.append(cell(gx + j * STEP, y, CS, v));
        if (sel && TRITS[j] === colSel) g.append(s("rect", { x: gx + j * STEP - 3, y: y - 3, width: CS + 6, height: CS + 6, rx: 5, class: "rx-none rx-s-ink", "stroke-width": 2 }));
      });
    });
    return g;
  }

  function drawTables() {
    const binary = (f) => TRITS.map((u) => [letter(u), TRITS.map((v) => f(u, v)), u === a]);
    tables.replaceChildren(
      table(0, 0, "AND", "a ∧ b = min(a, b)", "a \\ b", b, binary(Math.min)),
      table(180, 0, "OR", "a ∨ b = max(a, b)", "a \\ b", b, binary(Math.max)),
      table(0, 172, "NOT", "¬a = −a", "a", a, [["¬a", TRITS.map(NOT), true]])
    );
    tables.setAttribute("aria-label", `Kleene truth tables for AND, OR and NOT, rows a and columns b. For a = ${word(a)} and b = ${word(b)}: a AND b is ${word(Math.min(a, b))}, a OR b is ${word(Math.max(a, b))}, NOT a is ${word(NOT(a))}.`);
  }

  function node(g, [x, y], v) {
    const marked = v === a || v === b;
    if (marked) g.append(s("rect", { x: x - 23, y: y - 14, width: 46, height: 28, rx: 14, class: "rx-none rx-s-ink", "stroke-width": 1.8 }));
    g.append(
      s("rect", { x: x - 20, y: y - 11, width: 40, height: 22, rx: 11, class: `rx-${cls(v)}-tint` }),
      s("rect", { x: x - 20, y: y - 11, width: 40, height: 22, rx: 11, class: `rx-none rx-s-${cls(v)}`, "stroke-width": 1 }),
      s("text", { x, y, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: `${letter(v)} ${numeral(v)}` })
    );
    // a is always tagged on the left and b on the right, so a = b never collides.
    if (v === a) g.append(s("text", { x: x - 28, y, "text-anchor": "end", "dominant-baseline": "central", "font-style": "italic", class: "rx-ink rx-head", text: "a" }));
    if (v === b) g.append(s("text", { x: x + 28, y, "dominant-baseline": "central", "font-style": "italic", class: "rx-ink rx-head", text: "b" }));
  }

  const edge = (g, [x1, y1], [x2, y2]) => g.append(s("line", { x1, y1, x2, y2, class: "rx-s-mute", "stroke-width": 1.2 }));

  function drawOrders() {
    const g = s("g", {});
    g.append(
      s("text", { x: 50, y: 12, "text-anchor": "middle", class: "rx-ink rx-head", text: "numerical order" }),
      s("text", { x: 50, y: 28, "text-anchor": "middle", class: "rx-mute rx-label", text: "F < U < T" }),
      s("text", { x: 195, y: 12, "text-anchor": "middle", class: "rx-ink rx-head", text: "information order" }),
      s("text", { x: 195, y: 28, "text-anchor": "middle", class: "rx-mute rx-label", text: "U ⊑ F,  U ⊑ T" })
    );
    edge(g, [50, 83], [50, 125]);
    edge(g, [50, 147], [50, 189]);
    edge(g, [187, 189], [143, 115]);
    edge(g, [203, 189], [247, 115]);
    // An arc over the two decided values, so it stays clear of the a and b tags.
    g.append(
      s("path", { d: "M147 90 Q195 58 243 90", class: "rx-none rx-s-mute", "stroke-width": 1.2, "stroke-dasharray": "3 4" }),
      s("text", { x: 195, y: 64, "text-anchor": "middle", class: "rx-mute rx-small", text: "incomparable" }),
      s("text", { x: 50, y: 238, "text-anchor": "middle", class: "rx-mute rx-small", text: "∧ is min, ∨ is max" }),
      s("text", { x: 195, y: 238, "text-anchor": "middle", class: "rx-mute rx-small", text: "U = ⊥, the least information" })
    );
    for (const v of TRITS) node(g, CHAIN[v], v);
    for (const v of TRITS) node(g, INFO[v], v);
    orders.replaceChildren(g);
    orders.setAttribute("aria-label", `Hasse diagrams of the two orders. Numerical order: False below Unknown below True. Information order: Unknown at the bottom, below both False and True, which are incomparable. Marked: a = ${word(a)}, b = ${word(b)}.`);
  }

  function draw() {
    drawTables();
    drawOrders();
    TRITS.forEach((v, j) => {
      buttons.a[j].setAttribute("aria-pressed", v === a);
      buttons.b[j].setAttribute("aria-pressed", v === b);
    });
    const and = Math.min(a, b), or = Math.max(a, b), na = NOT(a);
    const lines = [
      [`a \\wedge b = \\min(${tex(a)}, ${tex(b)}) = ${tex(and)}`, and],
      [`a \\vee b = \\max(${tex(a)}, ${tex(b)}) = ${tex(or)}`, or],
      [`\\neg a = -(${tex(a)}) = ${tex(na)}`, na],
    ];
    lines.forEach(([formula, v], i) => {
      setMath(parts[i].f, formula);
      parts[i].w.textContent = ` (${letter(v)})${i < 2 ? ", " : "."}`;
    });
  }

  draw();
}
