// What the Unknown verdict buys on WDBC. Every number is computed here from
// the hardened circuit's output class sums of each test and validation patient
// (data/wdbc-abstention.json, built from the trit files of the public
// repository), with the readout rule of the paper, Appendix C.3,
// sections/7-dt-lgn_appendix.tex:753-759. The means and SDs reproduce Table 14
// (sections/7-dt-lgn_appendix.tex:764-789) exactly.

import { h, s, fmt } from "./core.js";
import { math, setMath } from "../../common/js/math.js";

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

const X0 = 62, X1 = 568;
const cx = (c) => X0 + c * (X1 - X0);
const A = { top: 24, bot: 112, lo: 0.92, hi: 1.01 };
const B = { top: 136, bot: 172, lo: 0, hi: 0.09 };
const py = (P, v) => P.bot - ((v - P.lo) / (P.hi - P.lo)) * (P.bot - P.top);

const PITCH = 13.3, CELL = 11.6, PER_ROW = 43;
// where the three counts of a row label start: decided correctly, Unknown, decided wrongly
const COLS = [84, 208, 408], KEY = 10;

const dataUrl = () => new URL("../data/wdbc-abstention.json", import.meta.url);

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

  root.classList.add("rx-pe");
  const curve = s("svg", { viewBox: "0 0 600 208", role: "img" });
  const strip = s("svg", { viewBox: "0 0 600 73", role: "img" });
  // On a phone each drawing scrolls in its own box, so the lines of text stay in place.
  const curveBox = h("div", { class: "rx-pe-scroll" }, curve);
  // Built on first use: the theme restyles every <table> present at DOMContentLoaded.
  const tableBox = h("div", { class: "rx-pe-tablewrap", style: "display: none" });

  // The sentence and the strip's label each hold one formula between two runs
  // of text. The spans are made once and updated, so a redraw on hover does
  // not typeset the same formula again.
  const line = (cls) => {
    const l = { pre: h("span", {}), T: h("span", { class: "rx-math" }), post: h("span", {}) };
    l.el = h("p", { class: cls, "aria-live": "polite" }, l.pre, l.T, l.post);
    return l;
  };
  const account = line("rx-account"), label = line("rx-pe-head");
  account.el.append(h("span", { class: "rx-dim", text: `mean over ${K} seeds` }), ".");

  const pickOp = h("select", { "aria-label": "Readout", onchange: () => { op = OPS.find((o) => String(o) === pickOp.value); draw(); } },
    ...OPS.map((o) => h("option", { value: String(o), text: opName(o) })));
  const pickSeed = h("select", { "aria-label": "Seed for the patient cells", onchange: () => { seedIx = Number(pickSeed.value); draw(); } },
    ...seeds.map((r, i) => h("option", { value: i, text: `seed ${r.seed}` })));
  const toggle = h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", onclick: () => {
    table = !table;
    if (!tableBox.firstChild) buildTable();
    curveBox.style.display = table ? "none" : "";
    tableBox.style.display = table ? "" : "none";
    toggle.setAttribute("aria-pressed", String(table));
    toggle.textContent = table ? "Show as chart" : "Show as table";
  } }, "Show as table");

  root.append(
    h("p", { class: "rx-lede" }, "Numbered points are margins ", math("T"), "; coverage is the share of patients the circuit decides."),
    curveBox, tableBox, label.el, h("div", { class: "rx-pe-scroll" }, strip),
    h("div", { class: "rx-controls" }, h("label", {}, "Readout", pickOp), h("label", {}, "Patients of", pickSeed), toggle),
    account.el);

  curve.setAttribute("aria-label", `WDBC, mean over ${K} seeds. Accuracy on decided patients against coverage as the margin T goes from 1 to 9: from ${pct(sum[1].acc.mean)}% at ${pct(sum[1].coverage.mean)}% coverage to ${pct(sum[9].acc.mean)}% at ${pct(sum[9].coverage.mean)}%. Forced choice: ${pct(sum.forced.acc.mean)}% at full coverage, missing ${pct(sum.forced.missed)}% of malignant patients. T chosen on validation: ${pct(sum.val.acc.mean)}% at ${pct(sum.val.coverage.mean)}% coverage, missing ${pct(sum.val.missed)}%.`);

  function axes() {
    curve.append(
      s("text", { x: X0 - 34, y: A.top - 14, class: "rx-mute rx-label", text: "accuracy on decided patients (%)" }),
      s("text", { x: X0 - 34, y: B.top - 8, class: "rx-mute rx-label", text: "malignant patients missed (% of malignant)" }),
      s("text", { x: (X0 + X1) / 2, y: B.bot + 31, "text-anchor": "middle", class: "rx-mute rx-label", text: "coverage (%)" }));
    for (const c of [0, 25, 50, 75, 100]) {
      curve.append(
        s("line", { x1: cx(c / 100), y1: A.top, x2: cx(c / 100), y2: A.bot, class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("line", { x1: cx(c / 100), y1: B.top, x2: cx(c / 100), y2: B.bot, class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("text", { x: cx(c / 100), y: B.bot + 18, "text-anchor": "middle", class: "rx-mute rx-label", text: String(c) }));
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

    // The label sits above the line in the upper panel and below it in the lower one,
    // where the panel's title is too close above.
    for (const [P, val, dy] of [[A, sum.forced.acc.mean, -5], [B, sum.forced.missed, 10.5]]) {
      curve.append(
        s("line", { x1: X0, y1: py(P, val), x2: X1, y2: py(P, val), class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "4 3" }),
        s("text", { x: X0 + 4, y: py(P, val) + dy, class: "rx-mute rx-small", text: "forced choice" }));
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
        for (const yy of [ya, yb]) curve.append(s("circle", { cx: x, cy: yy, r: 7.5, class: "rx-none rx-s-accent", "stroke-width": 1.6 }));
      }
      curve.append(mark(o, x, ya), mark(o, x, yb));
      if (typeof o === "number") curve.append(s("text", { x, y: ya - 12, "text-anchor": "middle", class: "rx-ink rx-small", text: String(o) }));
    }
    curve.append(s("text", { x: at("val") - 7, y: py(A, sum.val.acc.mean - sum.val.acc.sd), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small" },
      s("tspan", { "font-style": "italic", text: "T" }), " chosen on validation"));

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
    const sd = seeds[seedIx], T = op === "val" ? sd.T : op, m = score(sd.test, T);
    // The label gives the counts over all patients; each row label gives its own.
    label.pre.textContent = `Test patients of seed ${sd.seed} ${op === "forced" ? "under forced choice" : "at "}`;
    label.T.hidden = op === "forced";
    if (op !== "forced") setMath(label.T, `T = ${T}`);
    label.post.textContent = `${op === "val" ? ", chosen on validation" : ""}: ${m.decided} of ${m.n} decided, ${m.errors} wrong.`;
    const rank = (d, y) => (d === y ? 0 : d === null ? 1 : 2);
    let top = 0;
    for (const y of [0, 1]) {
      const rows = sd.test.filter((r) => r[2] === y).map(([s0, s1]) => ({ s0, s1, d: decide(s0, s1, T) }))
        .sort((p, q) => rank(p.d, y) - rank(q.d, y) || (p.s1 - p.s0) - (q.s1 - q.s0));
      const n = (k) => rows.filter((r) => rank(r.d, y) === k).length;
      // Each count stands beside a cell of its kind, so the row label is also the key.
      const counts = [[y, `${n(0)} decided ${WORD[y]}`], [null, `${n(1)} Unknown, delegated to a clinician`], [1 - y, `${n(2)} decided ${WORD[1 - y]}${y === 0 ? " (missed)" : ""}`]];
      strip.append(s("text", { x: 14, y: top + KEY / 2, "dominant-baseline": "central", class: "rx-ink rx-small", text: `${rows.length} ${WORD[y]}:` }));
      counts.forEach(([d, text], k) => strip.append(
        patient(COLS[k], top, { d }, null, KEY),
        s("text", { x: COLS[k] + KEY + 4, y: top + KEY / 2, "dominant-baseline": "central", class: "rx-mute rx-small", text })));
      rows.forEach((r, i) => strip.append(patient(14 + (i % PER_ROW) * PITCH, top + 14 + Math.floor(i / PER_ROW) * PITCH, r, y)));
      top += 14 + Math.ceil(rows.length / PER_ROW) * PITCH + 5;
    }
    const tag = op === "val" ? `T = ${sd.T}, the T chosen on validation for this seed` : opName(op);
    strip.setAttribute("aria-label", `Test patients of seed ${sd.seed} at ${tag}: ${m.decided} of ${m.n} decided with ${m.errors} errors; of ${m.mal} malignant patients, ${m.missed} missed and ${m.delegated} delegated.`);
  }

  function patient(x, y, r, truth, size = CELL) {
    // Unknown wears the page's Unknown colour; the two classes wear the series colours.
    const [fillCls, lineCls] = r.d === null ? ["rx-u-tint", "rx-s-u"] : r.d === 0 ? ["rx-pe-c2-tint", "rx-pe-s-c2"] : ["rx-pe-c1-tint", "rx-pe-s-c1"];
    const g = s("g", {},
      s("rect", { x, y, width: size, height: size, rx: 2, class: fillCls }),
      s("rect", { x, y, width: size, height: size, rx: 2, class: `rx-none ${lineCls}`, "stroke-width": 1 }),
      s("text", { x: x + size / 2, y: y + size / 2 + 0.5, "text-anchor": "middle", "dominant-baseline": "central", "font-weight": 700, class: "rx-ink rx-small", text: r.d === null ? "U" : r.d === 0 ? "M" : "B" }));
    if (truth !== null) {
      g.append(s("title", { text: `${WORD[truth]} patient; class sums: malignant ${r.s0}, benign ${r.s1}; verdict ${r.d === null ? "Unknown" : WORD[r.d]}` }));
    }
    return g;
  }

  function drawAccount() {
    const p = sum[op];
    account.pre.textContent = op === "forced" ? "Under forced choice" : op === "val" ? "With " : "At ";
    account.T.hidden = op === "forced";
    if (op !== "forced") setMath(account.T, op === "val" ? "T" : `T = ${op}`);
    account.post.textContent = `${op === "val" ? " chosen on validation" : ""}, coverage is ${pct(p.coverage.mean)} ± ${pct(p.coverage.sd)}% and accuracy on decided patients is ${pct(p.acc.mean)} ± ${pct(p.acc.sd)}%; ${pct(p.missed)}% of malignant patients are missed and ${pct(p.delegated)}% delegated, `;
  }

  function buildTable() {
    // The unit is tied to the word before it, so a column name that wraps keeps them on one line.
    const head = ["Readout", "Coverage\u00a0(%)", "Accuracy on decided\u00a0(%)", "Malignant missed\u00a0(%)", "Malignant delegated\u00a0(%)"];
    const name = (o) => (o === "forced" ? [opName(o)] : o === "val" ? [math("T"), " chosen on validation"] : [math(`T = ${o}`)]);
    tableBox.append(h("table", { class: "rx-pe-table" },
      h("caption", { class: "rx-sr", text: `WDBC operating points of the hardened circuit, test split, mean over ${K} seeds with ± SD across seeds.` }),
      h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col", text: t })))),
      h("tbody", {}, ...OPS.map((o) => h("tr", {},
        h("th", { scope: "row" }, ...name(o)),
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
    drawAccount();
  }

  draw();
}
