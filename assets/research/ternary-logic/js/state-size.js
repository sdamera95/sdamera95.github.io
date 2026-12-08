// State size read off the formula: the syntax tree of a bounded STL formula,
// each temporal operator's contribution, and the total B(φ) of Definition 4,
// R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/3-analysis.tex:187-203.
// Theorem 2 (3-analysis.tex:212-216) states sufficiency only: a cell with
// S ≥ B(φ) can compute the monitor; Remark 4 (229-233) says it claims nothing
// about S < B(φ). The figure says no more than that.

import { h, s, loop, playButton } from "./core.js";

const mu = (n) => ({ k: "mu", n, ch: [] });
const win = (sym) => (a, b, c) => ({ k: "win", sym, a, b, w: b - a + 1, ch: [c] });
const G = win("□"), F = win("◇");
const U = (a, b, l, r) => ({ k: "U", a, b, w: b - a + 1, ch: [l, r] });
const OR = (...ch) => ({ k: "bool", sym: "∨", ch });
const AND = (...ch) => ({ k: "bool", sym: "∧", ch });

// Formulas and the S column of Table I, R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/4-results.tex:
// formulas on lines 89, 94, 99, 102, 107, 110; S on lines 91, 96, 101, 104, 109, 112.
// The experiments size every cell as S = B(φ) (4-results.tex:40-41).
// φ₁ is the paper's sizing example (3-analysis.tex:257-258, which states B(φ₁) = 12); it is not an experiment.
const SPECS = [
  ["φ₁", U(0, 5, mu("safe"), mu("goal")), null],
  ["S01", G(0, 3, U(0, 3, mu("h"), mu("g"))), 12],
  ["S02", G(0, 2, U(0, 3, OR(mu("h"), mu("p")), mu("g"))), 11],
  ["S03", G(0, 2, U(0, 3, OR(mu("h"), mu("s")), OR(mu("g"), mu("p")))), 11],
  ["S04", G(0, 2, U(0, 3, OR(mu("h"), mu("p")), OR(mu("g"), mu("s")))), 11],
  ["S05", AND(G(0, 2, U(0, 3, OR(mu("h"), mu("s")), mu("g"))), F(0, 3, OR(mu("p"), mu("m")))), 15],
  ["S06", G(0, 2, U(0, 3, OR(mu("h"), mu("p"), mu("m")), OR(mu("g"), mu("s")))), 11],
];
const PHI1_STATED = 12; // 3-analysis.tex:258

// Predicate names, 4-results.tex:31-34.
const KEY = [["g", "at goal"], ["s", "safe"], ["m", "moving"], ["h", "heading toward goal"], ["p", "approach rate"]];

const own = (nd) => (nd.k === "win" ? nd.w : nd.k === "U" ? 2 * nd.w : 0);
const term = (nd) => (nd.k === "win" ? `${nd.w}` : `2·${nd.w}`);

function B(nd, terms) {
  if (own(nd)) terms.push(term(nd));
  return own(nd) + nd.ch.reduce((acc, c) => acc + B(c, terms), 0);
}

// The formula as text pieces [string, kind], kind "" | "sub" | "bold"; wrap puts brackets around a binary node.
function pieces(nd, wrap) {
  if (nd.k === "mu") return [["μ", ""], [nd.n, "sub"]];
  if (nd.k === "win") return [[`${nd.sym}[${nd.a},${nd.b}](`, ""], ...pieces(nd.ch[0], false), [")", ""]];
  const sep = nd.k === "U" ? [[" ", ""], ["U", "bold"], [`[${nd.a},${nd.b}] `, ""]] : [[` ${nd.sym} `, ""]];
  const body = nd.ch.flatMap((c, i) => [...(i ? sep : []), ...pieces(c, true)]);
  return wrap ? [["(", ""], ...body, [")", ""]] : body;
}

// Text with subscripts lowered; subscripts stay at the smallest allowed size.
function rich(x, y, ps, attrs) {
  const el = s("text", { x, y, ...attrs });
  let low = false;
  for (const [str, kind] of ps) {
    const sub = kind === "sub";
    el.append(s("tspan", { dy: sub === low ? null : sub ? 3.5 : -3.5, class: sub ? "rx-small" : null, "font-weight": kind === "bold" ? 700 : null }, str));
    low = sub;
  }
  return el;
}

function layout(nd, depth, st) {
  nd.depth = depth;
  if (!nd.ch.length) { nd.x = st.next++; return; }
  nd.ch.forEach((c) => layout(c, depth + 1, st));
  nd.x = nd.ch.reduce((acc, c) => acc + c.x, 0) / nd.ch.length;
}

export function mount(root) {
  let cur = 0;

  const svg = s("svg", { viewBox: "0 0 560 290", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const status = h("div", { class: "rx-sr", role: "status" });

  const ctl = loop(root, () => { cur = (cur + 1) % SPECS.length; draw(); }, 3600);
  const play = playButton(ctl, "tour of the formulas");
  const buttons = SPECS.map(([name], k) => h("button", { class: "rx-btn", type: "button", text: name, "aria-label": `Formula ${name}`,
    onclick: () => { if (ctl.playing) play.click(); cur = k; draw(); announce(); } }));

  root.append(svg, readout, h("div", { class: "rx-controls" }, h("span", { text: "Formula" }), ...buttons, play), status);

  function drawNode(nd, px, py) {
    const X = px(nd.x), Y = py(nd.depth);
    for (const c of nd.ch) svg.append(s("line", { x1: X, y1: Y + 12, x2: px(c.x), y2: py(c.depth) - (c.k === "mu" ? 10 : 12), class: "rx-s-line", "stroke-width": 1.2 }));
    nd.ch.forEach((c) => drawNode(c, px, py));
    if (nd.k === "mu") {
      svg.append(rich(X, Y + 4, pieces(nd), { "text-anchor": "middle", class: "rx-ink", "font-size": 13 }));
    } else if (nd.k === "bool") {
      svg.append(
        s("circle", { cx: X, cy: Y, r: 11, class: "rx-blank" }),
        s("circle", { cx: X, cy: Y, r: 11, class: "rx-none rx-s-mute", "stroke-width": 1 }),
        s("text", { x: X, y: Y, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: nd.sym })
      );
    } else {
      const label = nd.k === "U" ? [["U", "bold"], [`[${nd.a},${nd.b}]`, ""]] : [[`${nd.sym}[${nd.a},${nd.b}]`, ""]];
      svg.append(
        s("rect", { x: X - 31, y: Y - 12, width: 62, height: 24, rx: 5, class: "rx-accent", "fill-opacity": 0.08 }),
        s("rect", { x: X - 31, y: Y - 12, width: 62, height: 24, rx: 5, class: "rx-none rx-s-accent", "stroke-width": 1.3 }),
        rich(X, Y + 4, label, { "text-anchor": "middle", class: "rx-ink", "font-size": 12 }),
        s("text", { x: X + 37, y: Y + 4, class: "rx-accent rx-label", "font-weight": 700, text: `+${term(nd)}` })
      );
    }
  }

  function draw() {
    const [name, tree, S] = SPECS[cur], st = { next: 0 }, terms = [];
    layout(tree, 0, st);
    const total = B(tree, terms);
    const px = (x) => 50 + ((x + 0.5) / st.next) * 460, py = (d) => 74 + d * 50;

    svg.replaceChildren(
      s("text", { x: 8, y: 20, class: "rx-accent", "font-size": 13, "font-weight": 700, text: name }),
      rich(48, 20, pieces(tree, false), { class: "rx-ink", "font-size": 13 }),
      s("text", { x: 8, y: 40, class: "rx-mute rx-small", text: "□ and ◇ add their window width w = b − a + 1; U adds 2w; ∧, ∨ and ¬ add nothing." })
    );
    drawNode(tree, px, py);

    const sum = terms.length > 1 ? `${terms.join(" + ")} = ${total}` : `${terms[0]} = ${total}`;
    readout.replaceChildren(
      `B(φ) from the formula: ${sum}`, h("br", {}),
      S === null ? `the paper's sizing example, B(φ₁) = ${PHI1_STATED}`
        : `state size used in the paper's experiment: S = ${S} (Table I)`,
      S === null ? "" : h("br", {}),
      S === null ? "" : h("span", { class: "rx-dim" }, ...KEY.flatMap(([n, w], i) => [i ? " · μ" : "μ", h("sub", { text: n }), ` ${w}`]))
    );

    svg.setAttribute("aria-label", `Syntax tree of ${name} with each temporal operator's contribution to the state size. B(φ) = ${sum}. ${S === null ? "The paper's sizing example." : `State size used in the paper's experiment: ${S}.`}`);
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === cur)));
  }

  function announce() {
    const [name, tree, S] = SPECS[cur];
    status.textContent = `${name}: B(φ) = ${B(tree, [])}${S === null ? "" : `, state size used in the paper's experiment ${S}`}.`;
  }

  draw();
}
