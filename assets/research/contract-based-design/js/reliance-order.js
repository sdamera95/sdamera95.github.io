// When each aspect's tool can work on its own: aspect-wise reasoning under a
// reliance relation on three aspects (paper 2, Section "Soundness of
// aspect-wise reasoning"). Every aspect universe has one point, so an
// assertion is true or false and the product universe is the one behaviour b.
// A saturated aspect contract is then one of (B, ∅), (∅, B) and (B, B), and a
// tuple one of 27.

import { h, s, uid } from "../../common/js/base.js";
import { math } from "./tex.js";

export const ASPECTS = ["S", "P", "B"];
const N = ASPECTS.length;
const IDX = [...Array(N).keys()];

// (B, ∅), (∅, B), (B, B) as {a, g}, the truth of the assumption and the guarantee at the point
export const CONTRACTS = [{ a: true, g: false }, { a: false, g: true }, { a: true, g: true }];
const BROKEN = 0, OFF = 1, UNIT = 2;
const TUPLE_NAME = ["(B, ∅)", "(∅, B)", "(B, B)"];

// ------------------------------------------------------------------
// the algebra of saturated contracts on one point
//
// The formulas are those of the kernel's saturate, compose, quotient and
// finiteRefines (paper 2, Section "Preliminaries"), with an assertion read as
// its truth at the point.

const saturate = (c) => ({ a: c.a, g: c.g || !c.a });

export function compose(x, y) {
  const l = saturate(x), r = saturate(y);
  return { a: (l.a && r.a) || !(l.g && r.g), g: l.g && r.g };
}

export function quotient(target, sibling) {
  const t = saturate(target), sb = saturate(sibling);
  const a = t.a && sb.g;
  return { a, g: (t.g && sb.a) || !a };
}

// which halves of candidate ≼ target hold at b
export function refines(candidate, target) {
  const c = saturate(candidate), t = saturate(target);
  return { assumption: !(t.a && !c.a), guarantee: !(c.g && !t.g) };
}

// ------------------------------------------------------------------
// reliance relations and the lift
//
// rel[i][j]: the guarantee of aspect i relies on the assumption of aspect j.

export const relation = (pairs) => IDX.map((i) => IDX.map((j) => i === j || pairs.some(([x, y]) => x === i && y === j)));
export const IDENTITY = relation([]);
export const TOTAL = relation(IDX.flatMap((i) => IDX.filter((j) => j !== i).map((j) => [i, j])));
export const LAYERING = relation([[1, 0], [2, 0], [2, 1]]);

// paper 2, Lemma "Closed form": some aspect has every assumption it relies on
// hold; every aspect keeps its guarantee or has an assumption it relies on fail
export function lift(rel, tuple) {
  const on = (i) => IDX.filter((j) => rel[i][j]);
  return {
    a: IDX.some((i) => on(i).every((j) => tuple[j].a)),
    g: IDX.every((i) => tuple[i].g || on(i).some((j) => !tuple[j].a)),
  };
}

// the offending pair or triple, null when there is none
export function properties(rel) {
  let pair = null, triple = null;
  for (const i of IDX) for (const j of IDX) if (i < j && rel[i][j] && rel[j][i] && !pair) pair = [i, j];
  for (const i of IDX) for (const j of IDX) for (const k of IDX) {
    if (!triple && rel[i][j] && rel[j][k] && !rel[i][k]) triple = [i, j, k];
  }
  return { antisymmetric: !pair, transitive: !triple, order: !pair && !triple, pair, triple };
}

// ------------------------------------------------------------------
// the three checks by exhaustion (paper 2, Theorem "Soundness of aspect-wise
// reasoning", its composition and delegation statements, and Lemma
// "Delegation under every reliance relation")

export const TUPLES = (() => {
  const out = [];
  for (const x of CONTRACTS.keys()) for (const y of CONTRACTS.keys()) for (const z of CONTRACTS.keys()) out.push([x, y, z]);
  return out;
})();

const of = (t) => t.map((k) => CONTRACTS[k]);
const index = (c) => CONTRACTS.findIndex((d) => d.a === c.a && d.g === c.g);
const proper = (...ts) => ts.flat().filter((k) => k !== UNIT).length;

function judge(candidate, target) {
  const r = refines(candidate, target);
  return { ok: r.assumption && r.guarantee, halves: r, candidate, target };
}

// Each check returns its count of failing cases and one failing case.
export function checks(rel) {
  const out = { a: { fail: 0, total: 0, witness: null }, b: { fail: 0, total: 0, witness: null }, c: { fail: 0, total: 0, witness: null } };
  const note = (key, res, inputs, rows) => {
    const o = out[key];
    o.total++;
    if (res.ok) return;
    o.fail++;
    if (!o.witness || proper(...inputs) < o.witness.proper) o.witness = { ...res, rows, proper: proper(...inputs) };
  };
  for (const x of TUPLES) for (const y of TUPLES) {
    const C = of(x), D = of(y);
    const parts = C.map((c, j) => compose(c, D[j]));
    note("a", judge(compose(lift(rel, C), lift(rel, D)), lift(rel, parts)), [x, y], [["C", x], ["C′", y]]);

    const sys = C, sib = D;
    const q = sys.map((c, j) => quotient(c, sib[j]));
    const qk = q.map(index);
    note("b", judge(compose(lift(rel, sib), lift(rel, q)), lift(rel, sys)), [x, y], [["sys", x], ["sib", y], ["q", qk]]);
    note("c", judge(compose(lift(rel, sib), lift(IDENTITY, q)), lift(rel, sys)), [x, y], [["sys", x], ["sib", y], ["q", qk]]);
  }
  return out;
}

// the six off-diagonal pairs: three below the diagonal of the grid (the
// layering's), three above
export const BELOW = [[1, 0], [2, 0], [2, 1]];
export const ABOVE = [[0, 1], [0, 2], [1, 2]];
const fromBits = (lo, hi) => relation([...BELOW.filter((_, k) => lo >> k & 1), ...ABOVE.filter((_, k) => hi >> k & 1)]);
const bitsOf = (rel) => [BELOW, ABOVE].map((ps) => ps.reduce((m, [i, j], k) => m | (rel[i][j] ? 1 << k : 0), 0));

// every reflexive relation on three aspects, with its properties and checks
export const summary = () => {
  const out = [];
  for (let lo = 0; lo < 8; lo++) for (let hi = 0; hi < 8; hi++) {
    const rel = fromBits(lo, hi), c = checks(rel);
    out.push({ lo, hi, rel, order: properties(rel).order, a: c.a.fail === 0, b: c.b.fail === 0, c: c.c.fail === 0 });
  }
  return out;
};

// ------------------------------------------------------------------
// the relation and its witness in words

export const NAME = ["structure", "budgets", "behaviour"];
const ADJ = ["structure", "budget", "behaviour"];

// A cycle among the arrows: two aspects relying on each other, or three in a
// ring. A relation that is not a partial order and has neither misses a link.
export function problem(rel) {
  const p = properties(rel);
  if (p.order) return null;
  if (p.pair) return { kind: "pair", aspects: p.pair };
  for (const [i, j, k] of [[0, 1, 2], [0, 2, 1]]) if (rel[i][j] && rel[j][k] && rel[k][i]) return { kind: "ring", aspects: [i, j, k] };
  return { kind: "missing", aspects: p.triple };
}

// Paper 2, Appendix A, "The constant witnesses", keyed on the two-cycle or on
// the failure of transitivity (i relies on j, j on l, i not on l), and run
// through this module's own algebra: two tuples C and C′ for composition, a
// system and a sibling for delegation.
export function witness(rel) {
  const p = properties(rel);
  if (p.order) return null;
  const [i, j, l] = p.pair ? [p.pair[0], p.pair[1], null] : p.triple;
  const C = [UNIT, UNIT, UNIT], D = [UNIT, UNIT, UNIT], sys = [UNIT, UNIT, UNIT], sib = [UNIT, UNIT, UNIT];
  C[i] = BROKEN;
  C[j] = OFF;
  sys[i] = BROKEN;
  if (l === null) {
    D[i] = OFF; D[j] = BROKEN;
    sib[i] = BROKEN; sib[j] = OFF;
  } else {
    D[j] = BROKEN; D[l] = OFF;
    sys[l] = OFF; sib[j] = BROKEN; sib[l] = OFF;
  }
  const Cc = of(C), Dc = of(D), parts = Cc.map((c, k) => compose(c, Dc[k]));
  const S = of(sys), B = of(sib), q = S.map((c, k) => quotient(c, B[k]));
  return {
    i, j, l, C, D, parts: parts.map(index), sys, sib, q: q.map(index),
    left: lift(rel, Cc), right: lift(rel, Dc),
    a: judge(compose(lift(rel, Cc), lift(rel, Dc)), lift(rel, parts)),
    b: judge(compose(lift(rel, B), lift(rel, q)), lift(rel, S)),
  };
}

export function verdict(rel) {
  const pb = problem(rel);
  if (!pb) return "Each tool can work on its own aspect, and the three answers combine into one sound contract.";
  const [i, j, k] = pb.aspects, waits = (x) => `${NAME[x]} ${x === 1 ? "wait" : "waits"}`;
  if (pb.kind === "pair") return `Not sound: ${NAME[i]} and ${NAME[j]} each wait on the other's assumption.`;
  if (pb.kind === "ring") return `Not sound: ${waits(i)} on ${NAME[j]}, ${NAME[j]} on ${NAME[k]} and ${NAME[k]} on ${NAME[i]}, a cycle.`;
  return `Not sound: ${waits(i)} on ${NAME[j]} and ${NAME[j]} on ${NAME[k]}, but the link from ${NAME[k]} to ${NAME[i]} is missing.`;
}

// the composition witness as what each component does and what the pair then owes
export function explain(rel) {
  const w = witness(rel);
  if (!w) return [];
  const one = (t, who) => {
    const b = t.indexOf(BROKEN), f = t.indexOf(OFF);
    return `${who} breaks its ${ADJ[b]} promise, which its failed ${ADJ[f]} assumption ${rel[b][f] ? "drops" : "does not drop"}.`;
  };
  const parts = w.parts.map((k) => CONTRACTS[k]);
  const owed = IDX.find((k) => !parts[k].g && IDX.every((m) => !rel[k][m] || parts[m].a));
  const failed = IDX.filter((k) => !parts[k].a);
  const why = failed.length ? `the one failed assumption is the ${ADJ[failed[0]]} assumption, which the ${ADJ[owed]} promise does not rely on` : "every assumption holds";
  return [one(w.C, "One component"), one(w.D, "The other"),
    `Each keeps its own contract, yet in the pair's contract as the tools compute it, ${why}, so the pair owes the ${ADJ[owed]} promise and breaks it.`];
}

const cyclic = (rel) => !!problem(rel) && problem(rel).kind !== "missing";

export function counts(all) {
  return {
    all: all.length, cycle: all.filter((c) => cyclic(c.rel)).length, missing: all.filter((c) => !c.order && !cyclic(c.rel)).length,
    order: all.filter((c) => c.order).length, exact: all.every((c) => c.order === (c.a && c.b)),
  };
}

// ------------------------------------------------------------------
// drawing

const CARDS = [
  { says: "which topics it reads and writes, with compatible quality of service", tool: "a satisfiability solver" },
  { says: "the loop's timing, the mission's energy and the stopping distances", tool: "Pacti" },
  { says: "keep clear of the worker and dock in time", tool: "a temporal-logic quotient" },
];
const PRESETS = [
  ["each on its own", "conjunction", IDENTITY],
  ["all or nothing", "strong merge", TOTAL],
  ["layered: structure, then budgets, then behaviour", "chain", LAYERING],
];
const MX = 30, MY = 22, MC = 13, MP = 15;
const sameRel = (x, y) => IDX.every((i) => IDX.every((j) => x[i][j] === y[i][j]));

export function mount(root) {
  let rel = LAYERING.map((r) => [...r]);
  const all = summary();

  const pick = h("select", { onchange: () => { const p = PRESETS[+pick.value]; if (p) { rel = p[2].map((x) => [...x]); draw(); } } },
    h("option", { value: "", text: "your own relation", disabled: true }),
    ...PRESETS.map(([name, paper], k) => h("option", { value: String(k), text: `${name} (${paper})` })));

  // a card per aspect; under each, what its promise relies on
  const boxes = [], cards = IDX.map((i) => {
    const toggles = IDX.filter((j) => j !== i).map((j) => {
      const box = h("input", {
        type: "checkbox", "aria-label": `the ${ADJ[i]} promise counts only where the ${ADJ[j]} assumption holds`,
        onchange: () => { rel[i][j] = box.checked; draw(); },
      });
      boxes.push({ i, j, box });
      return h("label", {}, box, `the ${ADJ[j]} assumption holds`);
    });
    return h("div", { class: "cb-reliance-order-card" },
      h("div", { class: "cb-reliance-order-name" }, NAME[i], h("span", { class: "cb-reliance-order-sym", text: ` ${ASPECTS[i]}` })),
      h("div", { class: "cb-reliance-order-says", text: CARDS[i].says }),
      h("div", { class: "cb-reliance-order-tool", text: `tool: ${CARDS[i].tool}` }),
      h("div", { class: "rx-controls cb-reliance-order-relies", role: "group", "aria-label": `What the ${ADJ[i]} promise relies on` },
        h("span", { text: "its promise counts only where" }), ...toggles));
  });
  const arrows = s("svg", { class: "cb-reliance-order-arrows", role: "img" });
  const board = h("div", { class: "cb-reliance-order-board" }, h("div", { class: "cb-reliance-order-cards" }, ...cards), arrows);
  const said = h("div", { class: "cb-reliance-order-verdict" });
  const why = h("div", { class: "cb-reliance-order-why" });
  const panel = uid("cb-reliance-order-details");
  const more = h("button", { class: "rx-btn", type: "button", "aria-expanded": "false", "aria-controls": panel, text: "details" });
  const details = h("div", { class: "cb-reliance-order-details", id: panel, hidden: true });
  const n = counts(all);
  root.append(
    h("div", { class: "rx-controls cb-reliance-order-top" }, h("label", {}, "reliance", pick)),
    h("div", { class: "cb-reliance-order-scroll" }, board,
      h("div", { class: "cb-reliance-order-key", text: "an arrow runs from an assumption to a promise that counts only where it holds" })),
    said, why,
    h("div", { class: "rx-controls cb-reliance-order-more" }, more,
      h("span", { class: "cb-reliance-order-count", text: `Of the ${n.all} ways three aspects can rely on each other, ${n.cycle} contain a cycle, ${n.missing} more miss a link, and aspect-wise reasoning is sound for exactly the other ${n.order}.` })),
    details);
  more.addEventListener("click", () => {
    const open = more.getAttribute("aria-expanded") !== "true";
    more.setAttribute("aria-expanded", String(open));
    details.hidden = !open;
  });
  new ResizeObserver(() => drawArrows()).observe(board);

  // ------------------------------------------------------------------
  // arrows between the cards, in units of a 560-wide view box

  function drawArrows() {
    const bw = board.clientWidth, bh = board.clientHeight;
    if (!bw) return;
    const k = 560 / bw, top = board.getBoundingClientRect();
    const box = cards.map((c) => {
      const r = c.getBoundingClientRect();
      return { l: (r.left - top.left) * k, r: (r.right - top.left) * k, t: (r.top - top.top) * k, b: (r.bottom - top.top) * k };
    });
    arrows.setAttribute("viewBox", `0 0 560 ${bh * k}`);
    arrows.replaceChildren();
    const pb = problem(rel), ink = new Set(), ghost = [];
    if (pb) {
      const [i, j, l] = pb.aspects;
      if (pb.kind === "pair") ink.add(`${i}-${j}`).add(`${j}-${i}`);
      if (pb.kind === "ring") ink.add(`${i}-${j}`).add(`${j}-${l}`).add(`${l}-${i}`);
      if (pb.kind === "missing") { ink.add(`${i}-${j}`).add(`${j}-${l}`); ghost.push([i, l]); }
    }
    // an arrow from the card of j to the card of i: i relies on j
    const route = (i, j) => {
      const L = Math.min(i, j), R = Math.max(i, j), right = j < i;
      if (R - L === 1) {
        const y = box[L].t + (right ? 22 : 40) * k, x0 = box[L].r + 4, x1 = box[R].l - 4;
        // a label in the band above the cards, or below them where the upper arc runs
        const mid = [(x0 + x1) / 2, rel[2][0] ? box[L].b + 12 : box[L].t - 6];
        return right ? { d: [[x0, y], [x1, y]], mid } : { d: [[x1, y], [x0, y]], mid };
      }
      const cx0 = box[0].r - 24, cx1 = box[2].l + 24;
      if (right) {
        const y = box[0].t, apex = y - 34;
        return { d: [[cx0, y - 2], [280, apex], [cx1, y - 2]], mid: [280, y - 7] };
      }
      const y = box[0].b, apex = y + 34;
      return { d: [[cx1, y + 2], [280, apex], [cx0, y + 2]], mid: [280, y + 13] };
    };
    const draw1 = (i, j, how) => {
      const { d, mid } = route(i, j), [p, c, q] = d.length === 3 ? d : [d[0], null, d[1]];
      const from = c ?? p, ux = q[0] - from[0], uy = q[1] - from[1], len = Math.hypot(ux, uy), ex = ux / len, ey = uy / len;
      const base = [q[0] - ex * 7, q[1] - ey * 7];
      const stroke = how === "on" ? "cb-s-a" : "rx-s-ink", fill = how === "on" ? "cb-a" : "rx-ink";
      arrows.append(
        s("path", { d: c ? `M${p[0]} ${p[1]}Q${c[0]} ${c[1]} ${base[0]} ${base[1]}` : `M${p[0]} ${p[1]}L${base[0]} ${base[1]}`, class: `rx-none ${stroke}`, "stroke-width": how === "on" ? 1.6 : 2, "stroke-dasharray": how === "ghost" ? "4 3" : null }),
        s("path", { d: `M${q[0]} ${q[1]}L${base[0] - ey * 3.5} ${base[1] + ex * 3.5}L${base[0] + ey * 3.5} ${base[1] - ex * 3.5}Z`, class: fill }));
      if (how === "ghost") arrows.append(s("text", { x: mid[0], y: mid[1], "text-anchor": "middle", class: "rx-ink rx-small cb-reliance-order-halo", text: "missing" }));
    };
    arrows.append(s("text", { x: 0, y: box[0].t - 8, class: "rx-mute rx-small", text: "the controller's contract" }));
    for (const i of IDX) for (const j of IDX) if (i !== j && rel[i][j]) draw1(i, j, ink.has(`${i}-${j}`) ? "bad" : "on");
    for (const [i, l] of ghost) draw1(i, l, "ghost");
    const on = [];
    for (const i of IDX) for (const j of IDX) if (i !== j && rel[i][j]) on.push(`${NAME[i]} relies on ${NAME[j]}`);
    arrows.setAttribute("aria-label", `Arrows between the three aspects: ${on.length ? on.join(", ") : "none, each relies on its own assumption alone"}.`);
  }

  // ------------------------------------------------------------------
  // details: the formal statements, the witness's tuples and the 64 relations

  const K = (sub, arg) => `K_{${sub}}(${arg})`;
  function statement(label, tex, c) {
    return h("div", { class: "cb-reliance-order-statement" }, `${label} `, math(tex), h("span", { class: "cb-reliance-order-dim", text: c.fail ? `  fails in ${c.fail} of ${c.total}` : `  holds in all ${c.total}` }));
  }
  function table(rows, note) {
    return h("table", { class: "cb-reliance-order-table" },
      h("tr", {}, h("th", {}), ...ASPECTS.map((a) => h("th", { text: a }))),
      ...rows.map(([name, t]) => h("tr", {}, h("th", { text: name }), ...t.map((k) => h("td", { text: TUPLE_NAME[k] })))),
      h("caption", { text: note }));
  }
  const half = (r) => (!r.assumption && !r.guarantee ? "both halves" : !r.assumption ? "the assumption" : "the guarantee");

  function grid() {
    const g = s("svg", { viewBox: `0 0 ${MX + 8 * MP + 150} ${MY + 8 * MP + 4}`, role: "group", class: "cb-reliance-order-grid",
      "aria-label": "The 64 reflexive relations on three aspects, the partial orders filled, the others crossed where composition and delegation fail. Each cell sets the relation." });
    const tri = (x, y, pairs, bits) => pairs.forEach(([i, j], k) => g.append(
      s("rect", { x: x + j * 4.5, y: y + i * 4.5, width: 4, height: 4, class: bits >> k & 1 ? "cb-a" : "cb-shade-strong" })));
    for (let k = 0; k < 8; k++) {
      tri(MX - 18, MY + k * MP - 0.5, BELOW, k);
      tri(MX + k * MP - 0.5, MY - 17, ABOVE, k);
    }
    const [lo, hi] = bitsOf(rel);
    for (const c of all) {
      const x = MX + c.hi * MP, y = MY + c.lo * MP;
      const choose = () => { rel = c.rel.map((r) => [...r]); draw(); };
      const on = IDX.flatMap((i) => IDX.filter((j) => i !== j && c.rel[i][j]).map((j) => `${NAME[i]} on ${NAME[j]}`));
      const cell = s("g", {
        style: "cursor: pointer", role: "button", tabindex: 0, "aria-label": on.length ? on.join(", ") : "each on its own", onclick: choose,
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); } },
      },
        s("rect", { x, y, width: MC, height: MC, rx: 1.5, class: c.order ? "cb-shade-strong" : "rx-surface rx-s-line", "stroke-width": 0.8 }));
      if (!c.a) cell.append(s("path", { d: `M${x + 2.5} ${y + 2.5}l${MC - 5} ${MC - 5}`, class: "cb-s-x", "stroke-width": 1.2 }));
      if (!c.b) cell.append(s("path", { d: `M${x + MC - 2.5} ${y + 2.5}l${5 - MC} ${MC - 5}`, class: "cb-s-x", "stroke-width": 1.2 }));
      g.append(cell);
      if (c.lo === lo && c.hi === hi) g.append(s("rect", { x: x - 2, y: y - 2, width: MC + 4, height: MC + 4, rx: 3, class: "rx-none rx-s-accent", "stroke-width": 1.6, "pointer-events": "none" }));
    }
    const LX = MX + 8 * MP + 10;
    g.append(
      s("rect", { x: LX, y: MY + 2, width: 10, height: 10, rx: 1.5, class: "cb-shade-strong" }),
      s("text", { x: LX + 16, y: MY + 10, class: "rx-ink rx-small", text: "partial order" }),
      s("path", { d: `M${LX + 1} ${MY + 23}l8 8`, class: "cb-s-x", "stroke-width": 1.2 }),
      s("text", { x: LX + 16, y: MY + 31, class: "rx-ink rx-small", text: "(a) fails" }),
      s("path", { d: `M${LX + 9} ${MY + 44}l-8 8`, class: "cb-s-x", "stroke-width": 1.2 }),
      s("text", { x: LX + 16, y: MY + 52, class: "rx-ink rx-small", text: "(b) fails" }),
      s("text", { x: LX, y: MY + 74, class: "rx-mute rx-small", text: "rows: arrows up the layers" }),
      s("text", { x: LX, y: MY + 86, class: "rx-mute rx-small", text: "columns: arrows down" }));
    return g;
  }

  function fillDetails(c, w) {
    const parts = [
      statement("(a) composition", `${K("E", "\\mathbf{C}")} \\otimes ${K("E", "\\mathbf{C}'")} \\preccurlyeq ${K("E", "\\mathbf{C} \\otimes \\mathbf{C}'")}`, c.a),
      statement("(b) delegation", `${K("E", "\\mathrm{sib}")} \\otimes ${K("E", "\\mathrm{q}")} \\preccurlyeq ${K("E", "\\mathrm{sys}")}`, c.b),
      statement("(c) the quotients under the conjunction", `${K("E", "\\mathrm{sib}")} \\otimes ${K("\\mathrm{id}", "\\mathrm{q}")} \\preccurlyeq ${K("E", "\\mathrm{sys}")}`, c.c),
    ];
    const tables = w ? h("div", { class: "cb-reliance-order-tables" },
      table([["C", w.C], ["C′", w.D], ["C ⊗ C′", w.parts]], `(a) fails at b on ${half(w.a.halves)}`),
      table([["sys", w.sys], ["sib", w.sib], ["q", w.q]], `(b) fails at b on ${half(w.b.halves)}`)) : null;
    // replaceChildren writes a null as the text "null": a sound relation has no witness tables
    details.replaceChildren(...[h("div", { class: "cb-reliance-order-statements" }, ...parts), tables, grid()].filter(Boolean));
  }

  function draw() {
    const c = checks(rel), w = witness(rel);
    boxes.forEach(({ i, j, box }) => { box.checked = rel[i][j]; });
    said.textContent = verdict(rel);
    why.replaceChildren(...explain(rel).map((t) => h("span", { text: `${t} ` })));
    why.hidden = !w;
    fillDetails(c, w);
    const k = PRESETS.findIndex((p) => sameRel(rel, p[2]));
    pick.value = k < 0 ? "" : String(k);
    drawArrows();
  }

  draw();
}
