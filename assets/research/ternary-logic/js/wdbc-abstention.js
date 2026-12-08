// What the Unknown verdict buys on WDBC. Every number is computed here from
// the hardened circuit's output class sums of each test and validation patient
// (data/wdbc-abstention.json, built from the trit files of the public
// repository), with the readout rule of the paper, Appendix C.3,
// sections/7-dt-lgn_appendix.tex:753-759. The means and SDs reproduce Table 14
// (sections/7-dt-lgn_appendix.tex:764-789) exactly.

import { h, s, fmt } from "./core.js";

const OPS = ["forced", 1, 2, 3, 4, 5, 6, 7, 8, 9, "val"];
const TARGET = 0.98; // validation accuracy the chosen T must reach, 7-dt-lgn_appendix.tex:759
const WORD = { 0: "malignant", 1: "benign" };

// v_c = +1 if s_c >= T, -1 if s_c <= -T, else 0 (eq. wdbc-verdict).
const verdict = (sc, T) => (sc >= T ? 1 : sc <= -T ? -1 : 0);

// 0 = malignant, 1 = benign, null = Unknown. The Kleene conjunction v_c AND NOT v_c'
// is +1 only when v_c = +1 and v_c' = -1. Forced choice is the larger sum,
// ties to malignant, as in the paper.
function decide(s0, s1, T) {
  if (T === "forced") return s1 > s0 ? 1 : 0;
  const v0 = verdict(s0, T), v1 = verdict(s1, T);
  if (v0 === 1 && v1 === -1) return 0;
  if (v1 === 1 && v0 === -1) return 1;
  return null;
}

function score(rows, T) {
  let decided = 0, correct = 0, mal = 0, missed = 0, delegated = 0;
  for (const [s0, s1, y] of rows) {
    const d = decide(s0, s1, T);
    if (y === 0) mal++;
    if (d === null) { if (y === 0) delegated++; continue; }
    decided++;
    if (d === y) correct++;
    else if (y === 0) missed++;
  }
  return { n: rows.length, decided, errors: decided - correct, mal, missed, delegated,
    coverage: decided / rows.length, acc: decided ? correct / decided : NaN };
}

// Per seed: the T with the largest validation coverage among those whose
// validation accuracy on decided patients is at least 98%.
function chooseT(val) {
  let best = null, cov = 0;
  for (let T = 1; T <= 9; T++) {
    const m = score(val, T);
    if (m.coverage > 0 && m.acc >= TARGET && (best === null || m.coverage > cov)) { best = T; cov = m.coverage; }
  }
  return best;
}

function meanSd(v) {
  const x = v.filter((a) => !Number.isNaN(a)), m = x.reduce((a, b) => a + b, 0) / x.length;
  return { mean: m, sd: Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)) };
}

function summarize(seeds) {
  const out = {};
  for (const op of OPS) {
    const per = seeds.map((sd) => score(sd.test, op === "val" ? sd.T : op));
    out[op] = {
      coverage: meanSd(per.map((m) => m.coverage)),
      acc: meanSd(per.map((m) => m.acc)),
      missed: meanSd(per.map((m) => m.missed / m.mal)).mean,
      delegated: meanSd(per.map((m) => m.delegated / m.mal)).mean,
    };
  }
  return out;
}

const pct = (x) => fmt(100 * x, 1);
const span = (v) => (Math.min(...v) === Math.max(...v) ? String(v[0]) : `${Math.min(...v)} to ${Math.max(...v)}`);
const opName = (op) => (op === "forced" ? "forced choice" : op === "val" ? "T chosen on validation" : `T = ${op}`);

// ------------------------------------------------------------------
// layout of the two panels, which share the coverage axis

const X0 = 62, X1 = 528;
const cx = (c) => X0 + c * (X1 - X0);
const A = { top: 30, bot: 178, lo: 0.92, hi: 1.01 };
const B = { top: 222, bot: 290, lo: 0, hi: 0.09 };
const py = (P, v) => P.bot - ((v - P.lo) / (P.hi - P.lo)) * (P.bot - P.top);

const PITCH = 12.4, CELL = 10.8, PER_ROW = 43;

function dataUrl() {
  const main = document.querySelector('script[src*="ternary-logic/js/main.js"]');
  return new URL("../data/wdbc-abstention.json", main ? main.src : location.href);
}

export function mount(root) {
  fetch(dataUrl())
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((doc) => build(root, doc.seeds))
    .catch(() => root.replaceChildren(h("p", { class: "rx-failed", text: "The data for this figure could not be loaded." })));
}

function build(root, raw) {
  const seeds = raw.map((r) => ({ seed: r.seed, test: r.test, val: r.val, T: chooseT(r.val) }));
  const sum = summarize(seeds), K = seeds.length;
  let op = "val", seedIx = seeds.findIndex((r) => r.seed === 44), table = false;

  const curve = s("svg", { viewBox: "0 0 560 330", role: "img" });
  const strip = s("svg", { viewBox: "0 0 560 138", role: "img" });
  // Built on first use: the theme restyles every <table> present at DOMContentLoaded.
  const tableBox = h("div", { class: "rx-pe-tablewrap", style: "display: none" });
  const readout = h("div", { class: "rx-readout", "aria-live": "polite" });

  const pickOp = h("select", { "aria-label": "Readout", onchange: () => { op = OPS.find((o) => String(o) === pickOp.value); draw(); } },
    ...OPS.map((o) => h("option", { value: String(o), text: opName(o) })));
  const pickSeed = h("select", { "aria-label": "Seed for the patient cells", onchange: () => { seedIx = Number(pickSeed.value); draw(); } },
    ...seeds.map((r, i) => h("option", { value: i, text: `seed ${r.seed}` })));
  const toggle = h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", onclick: () => {
    table = !table;
    if (!tableBox.firstChild) buildTable();
    curve.style.display = table ? "none" : "";
    tableBox.style.display = table ? "" : "none";
    toggle.setAttribute("aria-pressed", String(table));
    toggle.textContent = table ? "Show as chart" : "Show as table";
  } }, "Show as table");

  root.append(curve, tableBox, strip,
    h("div", { class: "rx-controls" }, h("label", {}, "Readout", pickOp), h("label", {}, "Patients of", pickSeed), toggle),
    readout);

  curve.setAttribute("aria-label", `WDBC, mean over ${K} seeds. Accuracy on decided patients against coverage as the threshold T goes from 1 to 9: from ${pct(sum[1].acc.mean)}% at ${pct(sum[1].coverage.mean)}% coverage to ${pct(sum[9].acc.mean)}% at ${pct(sum[9].coverage.mean)}%. Forced choice: ${pct(sum.forced.acc.mean)}% at full coverage, missing ${pct(sum.forced.missed)}% of malignant patients. T chosen on validation: ${pct(sum.val.acc.mean)}% at ${pct(sum.val.coverage.mean)}% coverage, missing ${pct(sum.val.missed)}%.`);

  function axes() {
    curve.append(
      s("text", { x: X0 - 34, y: A.top - 12, class: "rx-mute rx-label", text: "accuracy on decided patients (%)" }),
      s("text", { x: X0 - 34, y: B.top - 12, class: "rx-mute rx-label", text: "malignant patients missed (% of malignant)" }),
      s("text", { x: (X0 + X1) / 2, y: B.bot + 34, "text-anchor": "middle", class: "rx-mute rx-label", text: "coverage: share of patients the circuit decides (%)" }));
    for (const c of [0, 25, 50, 75, 100]) {
      curve.append(
        s("line", { x1: cx(c / 100), y1: A.top, x2: cx(c / 100), y2: A.bot, class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("line", { x1: cx(c / 100), y1: B.top, x2: cx(c / 100), y2: B.bot, class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("text", { x: cx(c / 100), y: B.bot + 16, "text-anchor": "middle", class: "rx-mute rx-label", text: String(c) }));
    }
    for (const a of [92, 94, 96, 98, 100]) {
      curve.append(
        s("line", { x1: X0, y1: py(A, a / 100), x2: X1, y2: py(A, a / 100), class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("text", { x: X0 - 8, y: py(A, a / 100), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-label", text: String(a) }));
    }
    for (const a of [0, 4, 8]) {
      curve.append(
        s("line", { x1: X0, y1: py(B, a / 100), x2: X1, y2: py(B, a / 100), class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("text", { x: X0 - 8, y: py(B, a / 100), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-label", text: String(a) }));
    }
  }

  // Marks: filled circles for T = 1..9, a hollow square for forced choice,
  // a diamond for the T chosen on validation.
  function mark(o, x, y) {
    if (o === "forced") return s("rect", { x: x - 4.5, y: y - 4.5, width: 9, height: 9, rx: 1, class: "rx-surface rx-s-ink", "stroke-width": 1.6 });
    if (o === "val") return s("path", { d: `M${x} ${y - 6} l6 6 l-6 6 l-6 -6 z`, class: "rx-ink rx-pe-s-surface", "stroke-width": 1.5 });
    return s("circle", { cx: x, cy: y, r: 4, class: "rx-ink rx-pe-s-surface", "stroke-width": 1.5 });
  }

  function whisker(x, lo, hi) {
    const y0 = py(A, Math.max(lo, A.lo)), y1 = py(A, Math.min(hi, 1));
    return s("path", { d: `M${x} ${y0} V${y1} M${x - 3} ${y0} h6 M${x - 3} ${y1} h6`, class: "rx-none rx-s-ink", "stroke-width": 1 });
  }

  function drawCurve() {
    curve.replaceChildren();
    axes();
    const ts = OPS.filter((o) => typeof o === "number");
    const up = ts.map((t) => `${cx(sum[t].coverage.mean)} ${py(A, Math.min(1, sum[t].acc.mean + sum[t].acc.sd))}`);
    const down = ts.slice().reverse().map((t) => `${cx(sum[t].coverage.mean)} ${py(A, sum[t].acc.mean - sum[t].acc.sd)}`);
    curve.append(s("path", { d: `M${up.join(" L")} L${down.join(" L")} Z`, class: "rx-mute", "fill-opacity": 0.16 }));

    for (const [P, val, text] of [[A, sum.forced.acc.mean, "forced choice"], [B, sum.forced.missed, "forced choice"]]) {
      curve.append(
        s("line", { x1: X0, y1: py(P, val), x2: X1, y2: py(P, val), class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "4 3" }),
        s("text", { x: X0 + 4, y: py(P, val) - 5, class: "rx-mute rx-small", text }));
    }

    const at = (o) => cx(o === "forced" ? 1 : sum[o].coverage.mean);
    for (const P of [A, B]) curve.append(s("line", { x1: at(op), y1: P.top, x2: at(op), y2: P.bot, class: "rx-s-accent", "stroke-width": 1, "stroke-opacity": 0.5 }));
    for (const [P, get] of [[A, (o) => sum[o].acc.mean], [B, (o) => sum[o].missed]]) {
      curve.append(s("path", { d: `M${ts.map((t) => `${at(t)} ${py(P, get(t))}`).join(" L")}`, class: "rx-none rx-s-ink", "stroke-width": 1.5, "stroke-linejoin": "round" }));
    }
    curve.append(whisker(at("forced"), sum.forced.acc.mean - sum.forced.acc.sd, sum.forced.acc.mean + sum.forced.acc.sd));
    curve.append(whisker(at("val"), sum.val.acc.mean - sum.val.acc.sd, sum.val.acc.mean + sum.val.acc.sd));

    for (const o of OPS) {
      const x = at(o), ya = py(A, sum[o].acc.mean), yb = py(B, sum[o].missed);
      if (o === op) {
        for (const yy of [ya, yb]) curve.append(s("circle", { cx: x, cy: yy, r: 8.5, class: "rx-none rx-s-accent", "stroke-width": 1.6 }));
      }
      curve.append(mark(o, x, ya), mark(o, x, yb));
      if (typeof o === "number") curve.append(s("text", { x, y: ya - 12, "text-anchor": "middle", class: "rx-ink rx-small", text: String(o) }));
    }
    curve.append(s("text", { x: at("val") - 7, y: py(A, sum.val.acc.mean - sum.val.acc.sd), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: "T chosen on validation" }));

    for (const o of OPS) {
      for (const P of [A, B]) {
        const yy = P === A ? py(A, sum[o].acc.mean) : py(B, sum[o].missed);
        curve.append(s("circle", { cx: at(o), cy: yy, r: 11, class: "rx-pe-hit", onmouseenter: () => { if (op !== o) { op = o; draw(); } } }));
      }
    }
  }

  // One cell per test patient of the chosen seed, grouped by true diagnosis,
  // then ordered: decided correctly, Unknown, decided wrongly.
  function drawStrip() {
    strip.replaceChildren();
    const sd = seeds[seedIx], T = op === "val" ? sd.T : op;
    const tag = op === "val" ? `T = ${sd.T}, the T chosen on validation for this seed` : opName(op);
    strip.append(s("text", { x: 14, y: 12, class: "rx-ink rx-label", text: `Test patients of seed ${sd.seed}, ${tag}` }));
    const rank = (d, y) => (d === y ? 0 : d === null ? 1 : 2);
    let top = 24;
    for (const y of [0, 1]) {
      const rows = sd.test.filter((r) => r[2] === y).map(([s0, s1]) => ({ s0, s1, d: decide(s0, s1, T) }))
        .sort((p, q) => rank(p.d, y) - rank(q.d, y) || (p.s1 - p.s0) - (q.s1 - q.s0));
      const n = (k) => rows.filter((r) => rank(r.d, y) === k).length;
      strip.append(s("text", { x: 14, y: top + 8, class: "rx-mute rx-small",
        text: `${rows.length} ${WORD[y]}: ${n(0)} decided ${WORD[y]}, ${n(1)} Unknown, ${n(2)} decided ${WORD[1 - y]}${y === 0 ? " (missed)" : ""}` }));
      rows.forEach((r, i) => strip.append(patient(14 + (i % PER_ROW) * PITCH, top + 14 + Math.floor(i / PER_ROW) * PITCH, r, y)));
      top += 14 + Math.ceil(rows.length / PER_ROW) * PITCH + 8;
    }
    let kx = 14;
    for (const [d, text] of [[0, "M: decided malignant"], [1, "B: decided benign"], [null, "U: Unknown, delegated to a clinician"]]) {
      strip.append(patient(kx, top + 4, { d }, null), s("text", { x: kx + CELL + 5, y: top + 4 + CELL / 2, "dominant-baseline": "central", class: "rx-mute rx-small", text }));
      kx += CELL + 5 + text.length * 5.2 + 16;
    }
    const m = score(sd.test, T);
    strip.setAttribute("aria-label", `Test patients of seed ${sd.seed} at ${tag}: ${m.decided} of ${m.n} decided with ${m.errors} errors; of ${m.mal} malignant patients, ${m.missed} missed and ${m.delegated} delegated.`);
  }

  function patient(x, y, r, truth) {
    // Unknown wears the page's Unknown colour; the two classes wear the series colours.
    const [fillCls, lineCls] = r.d === null ? ["rx-u-tint", "rx-s-u"] : r.d === 0 ? ["rx-pe-c2-tint", "rx-pe-s-c2"] : ["rx-pe-c1-tint", "rx-pe-s-c1"];
    const g = s("g", {},
      s("rect", { x, y, width: CELL, height: CELL, rx: 2, class: fillCls }),
      s("rect", { x, y, width: CELL, height: CELL, rx: 2, class: `rx-none ${lineCls}`, "stroke-width": 1 }),
      s("text", { x: x + CELL / 2, y: y + CELL / 2 + 0.5, "text-anchor": "middle", "dominant-baseline": "central", "font-weight": 700, class: "rx-ink rx-small", text: r.d === null ? "U" : r.d === 0 ? "M" : "B" }));
    if (truth !== null) {
      g.append(s("title", { text: `${WORD[truth]} patient; class sums: malignant ${r.s0}, benign ${r.s1}; verdict ${r.d === null ? "Unknown" : WORD[r.d]}` }));
    }
    return g;
  }

  function drawReadout() {
    const p = sum[op], sd = seeds[seedIx], T = op === "val" ? sd.T : op, m = score(sd.test, T);
    readout.replaceChildren(
      h("div", {}, h("span", { class: "rx-dim", text: `${opName(op)} · mean over ${K} seeds: ` }),
        `coverage ${pct(p.coverage.mean)} ± ${pct(p.coverage.sd)}%, accuracy on decided ${pct(p.acc.mean)} ± ${pct(p.acc.sd)}%, malignant missed ${pct(p.missed)}%, delegated ${pct(p.delegated)}%`),
      h("div", {}, h("span", { class: "rx-dim", text: `seed ${sd.seed}${op === "val" ? ` (T = ${T})` : ""}: ` }),
        `decides ${m.decided} of ${m.n}, ${m.errors} wrong; of ${m.mal} malignant, ${m.missed} missed, ${m.delegated} delegated`));
  }

  function buildTable() {
    const head = ["Readout", "Coverage (%)", "Accuracy on decided (%)", "Malignant missed (%)", "Malignant delegated (%)"];
    tableBox.append(h("table", { class: "rx-pe-table" },
      h("caption", { class: "rx-sr", text: `WDBC operating points of the hardened circuit, test split, mean over ${K} seeds with ± SD across seeds.` }),
      h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col", text: t })))),
      h("tbody", {}, ...OPS.map((o) => h("tr", {},
        h("th", { scope: "row", text: opName(o) }),
        h("td", { text: o === "forced" ? "100" : `${pct(sum[o].coverage.mean)} ± ${pct(sum[o].coverage.sd)}` }),
        h("td", { text: `${pct(sum[o].acc.mean)} ± ${pct(sum[o].acc.sd)}` }),
        h("td", { text: pct(sum[o].missed) }),
        h("td", { text: pct(sum[o].delegated) }))))));
  }

  function draw() {
    pickOp.value = String(op);
    pickSeed.value = String(seedIx);
    drawCurve();
    drawStrip();
    drawReadout();
  }

  draw();
}
