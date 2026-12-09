// The shift of the system requirement's mission clause onto the controller's
// observables. Each declared lemma bounds a signal the controller cannot
// observe by one it does; the kernel's shift rewrites every atom that reads
// the hidden signal, and the threshold moves by the lemma's tolerances, each
// supplied by a contract. A signal with no lemma is refused.

import { h, s, load } from "../../common/js/base.js";
import { shiftConjuncts, conjuncts, reads, termValue } from "./kernel.js";
import { build } from "./study.js";
import { texParts, math, setMath, symbol } from "./tex.js";

const num = (x) => x.toFixed(2);
// short labels over the formulas; the glossary's full sentence sits in the title
const SHORT = { c_gap: "true clearance", g_true: "true distance to the dock", y_true: "true heading error",
  c_rep: "reported clearance", g_est: "distance by the pose estimate", y_est: "heading error by the estimate" };
const tnum = (x) => String(Number(x.toFixed(4)));
const GREEK = new Set(["alpha", "beta", "gamma", "delta", "epsilon", "eta", "theta", "kappa", "lambda", "mu", "nu", "rho", "sigma", "tau", "phi", "omega"]);

// a constant's symbol: the kernel's own where it has one, else its name typeset as base and subscript
function constSym(name) {
  const known = symbol(name);
  if (known !== `\\mathrm{${name.replace(/_/g, "\\_")}}`) return known;
  const [base, ...sub] = name.split("_");
  const head = GREEK.has(base) ? `\\${base}` : base;
  return sub.length ? `${head}_{\\mathrm{${sub.join("\\,")}}}` : head;
}

// split TeX pieces at their top-level sums, so that a long bound wraps inside a narrow cell
function loose(parts) {
  return parts.flatMap((p) => {
    const out = [];
    let depth = 0, from = 0;
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === "(" || c === "{") depth++;
      else if (c === ")" || c === "}") depth--;
      else if (depth === 0 && p.startsWith(" + ", i) && i > from) {
        out.push(p.slice(from, i));
        from = i + 1;
      }
    }
    out.push(p.slice(from));
    return out.map((x, k) => (k ? `{}${x}` : x));
  });
}

const boxed = (parts, hidden) => parts.map((p) => [...hidden].reduce((q, n) => q.split(symbol(n)).join(`\\boxed{${symbol(n)}}`), p));

// two trees agree atom by atom within tol
function alike(x, y, tol) {
  if (x.k !== y.k) return false;
  if (x.k === "atom") return x.strict === y.strict && Math.abs(x.b - y.b) <= tol && x.w.every((w, i) => Math.abs(w - y.w[i]) <= tol);
  if (x.k === "const") return x.v === y.v;
  if (x.k === "not") return alike(x.c, y.c, tol);
  if (x.k === "and" || x.k === "or") return x.t.length === y.t.length && x.t.every((t, i) => alike(t, y.t[i], tol));
  if (x.k === "until") return x.lo === y.lo && x.hi === y.hi && alike(x.l, y.l, tol) && alike(x.r, y.r, tol);
  return x.idx.length === y.idx.length && x.idx.every((i, j) => i === y.idx[j]) && alike(x.c, y.c, tol);
}

const atoms = (e) => (e.k === "atom" ? [e] : e.k === "until" ? [...atoms(e.l), ...atoms(e.r)] : e.t ? e.t.flatMap(atoms) : e.c ? atoms(e.c) : []);

// the lemma as its bound states it: truth on its side of the observed terms, less or plus the margin,
// signal terms that share a constant factor written under it
function lemmaParts(b) {
  const rel = b.side === "lower" ? "\\ge" : "\\le";
  const obs = b.observed.map(([n, c]) => (c === 1 ? symbol(n) : `${tnum(c)}\\,${symbol(n)}`)).join(" + ");
  const items = [], groups = new Map();
  for (const t of b.margin) {
    const k = [t.factor !== 1 ? tnum(t.factor) : "", ...t.constants.map((c) => constSym(c.name))].filter(Boolean).join("\\,");
    if (t.signal == null) items.push(k);
    else if (!k) items.push(symbol(t.signal));
    else {
      if (!groups.has(k)) { groups.set(k, []); items.push(groups.get(k)); }
      groups.get(k).push(symbol(t.signal));
    }
  }
  const text = items.map((x) => (typeof x === "string" ? x : (([k, g]) => (g.length > 1 ? `${k}\\,(${g.join(" + ")})` : `${k}\\,${g[0]}`))([...groups].find(([, g]) => g === x))));
  const sign = b.side === "lower" ? "-" : "+";
  const head = `\\boxed{${symbol(b.truth)}} ${rel}{}`;
  if (text.length === 1) return [head, `${obs} ${sign} ${text[0]}`];
  return [head, `${obs} ${sign} (${text[0]}`, ...text.slice(1, -1).map((x) => `{}+ ${x}`), `{}+ ${text[text.length - 1]})`];
}

// where a constant comes from, in two or three words
function supplier(source) {
  const who = source.split(": ")[0];
  const cut = who.lastIndexOf(" ");
  return who.slice(cut + 1) === "assumes" ? { role: "a", text: `${who.slice(0, cut)} assumption` } : { role: "g", text: who.slice(0, cut) };
}

export async function mount(root) {
  const [study, data, words] = await Promise.all(["study.json", "shift.json", "glossary.json"].map((f) => load(f, import.meta.url)));
  const names = study.names;
  const table = study.tables.system_guarantee;
  const j = table.findIndex((c) => c.operator === "until");
  const horizon = Math.round(table[j].within_s / study.period_s) + 1; // the deadline's last tick, inclusive
  const C = build(study, horizon);
  const opts = { ticks: horizon, dt: study.period_s, booleans: new Set(study.variables.filter((v) => v[1] === "boolean").map((v) => v[0])) };
  const observed = new Set(data.observed);
  const mission = conjuncts(C.system.g)[j];
  const dispatched = conjuncts(C.dispatched.g)[study.tables.dispatched_guarantee.findIndex((c) => c.name === "margin_until_docked")];
  const hidden = new Set([...reads(mission)].map((i) => names[i]).filter((n) => !observed.has(n)));
  const say = (n) => words.signals[n].says;
  const label = (n) => h("div", { class: "cb-shift-observables-lab", text: SHORT[n] ?? say(n) });
  const unit = (n) => words.signals[n].unit;

  const on = data.bounds.map(() => true);
  const rows = data.bounds.map((b, i) => {
    const t = names.indexOf(b.truth);
    const a = atoms(mission).find((x) => x.w[t] !== 0);
    const terms = b.margin.filter((m) => m.signal == null).map((m) => ({ value: termValue(m), sym: m.constants.map((c) => constSym(c.name)).join("\\,"), ...supplier(m.constants[0].source) }));
    const box = h("input", { type: "checkbox", checked: true, "aria-label": `Declare the lemma for the ${say(b.truth)}`, onchange: () => { on[i] = box.checked; draw(); } });
    const left = h("div", { class: "cb-shift-observables-cell cb-shift-observables-first", title: say(b.truth) },
      label(b.truth), math(boxed(loose(texParts(a, names, opts)), hidden)));
    const lemma = h("div", { class: "cb-shift-observables-lemma" }, h("div", { class: "rx-controls" }, h("label", {}, box, "the lemma")),
      math(lemmaParts(b)));
    const consts = h("div", { class: "cb-shift-observables-consts" }, terms.map((m) =>
      h("span", {}, h("span", { class: `cb-shift-observables-sw k${m.role}` }), math(`${m.sym} = ${num(m.value)}\\,\\mathrm{${unit(b.truth)}}`), ` ${m.text}`)));
    const bar = h("div", {});
    const mid = h("div", { class: "cb-shift-observables-cell" }, lemma, bar, consts);
    const outMath = h("span", { class: "cb-math" });
    const none = h("div", { class: "cb-shift-observables-lab", text: "not dispatched" });
    const right = h("div", { class: "cb-shift-observables-cell cb-shift-observables-out", title: say(b.observed[0][0]) }, label(b.observed[0][0]), outMath, none);
    const refusal = h("div", { class: "cb-shift-observables-refusal" }, cross(), " No lemma: the kernel refuses.");
    return { b, t, a, lower: a.w[t] > 0, terms, left, mid, right, bar, consts, refusal, outMath, none, i };
  });

  const before = math(boxed(loose(texParts(mission, names, opts)), hidden));
  const after = h("span", { class: "cb-math" });
  const readout = h("div", { class: "rx-readout" });
  const head = (text) => h("div", { class: "cb-shift-observables-col", text });

  root.append(
    h("div", { class: "cb-shift-observables-what", text: "The mission clause, moved onto the signals the controller observes, one lemma per signal." }),
    h("div", { class: "cb-shift-observables-rows" },
      head("System requirement"),
      h("div", { class: "cb-shift-observables-col cb-shift-observables-key" }, h("span", { class: "cb-shift-observables-head", text: "Lemma" }),
        h("span", {}, math("\\boxed{\\phantom{c}}"), " unobserved by controller")),
      head("Dispatched requirement"),
      rows.flatMap((r) => [r.left, r.mid, r.right])),
    h("div", { class: "cb-shift-observables-clauses" },
      h("div", { class: "cb-shift-observables-col", text: "as stated" }),
      h("div", {}, before),
      h("div", { class: "cb-shift-observables-col", text: "dispatched" }),
      h("div", {}, after)),
    readout);

  // the tolerances on a scale in the row's unit, from zero: the mission's
  // threshold, the segments that move it, and the region left to the controller
  function scale(r, to) {
    const W = 300, x0 = 4, x1 = 296;
    const from = -r.a.b / r.a.w[r.t];
    const end = r.terms.reduce((v, m) => (r.lower ? v + m.value : v - m.value), from);
    const top = Math.max(from, end, to ?? from) * 1.18;
    const x = (v) => x0 + (v / top) * (x1 - x0);
    const svg = s("svg", { viewBox: `0 0 ${W} 25`, role: "img", style: "--rx-minw: 0",
      "aria-label": `Tolerances in ${unit(r.b.truth)} from ${num(from)}: ${r.terms.map((m) => `${num(m.value)}, ${m.text}`).join("; ")}${to == null ? "" : `, to ${num(to)}`}.` });
    svg.append(s("rect", { x: x0, y: 2, width: x1 - x0, height: 11, class: "cb-shade" }));
    if (to != null) svg.append(r.lower
      ? s("rect", { x: x(to), y: 2, width: x1 - x(to), height: 11, class: "cb-q-tint" })
      : s("rect", { x: x0, y: 2, width: x(to) - x0, height: 11, class: "cb-q-tint" }));
    let at = from;
    for (const m of r.terms) {
      const next = r.lower ? at + m.value : at - m.value;
      const p = Math.min(at, next), q = Math.max(at, next);
      svg.append(s("rect", { x: x(p), y: 2, width: x(q) - x(p), height: 11, class: `cb-${m.role}-tint cb-s-${m.role}`, "stroke-width": 1 }));
      at = next;
    }
    const tick = (v, cls) => [s("line", { x1: x(v), y1: 0, x2: x(v), y2: 15, class: cls, "stroke-width": 1.5 }),
      s("text", { x: x(v), y: 24, "text-anchor": "middle", class: "rx-mute rx-small", text: num(v) })];
    svg.append(...tick(from, "rx-s-ink"), s("text", { x: x0, y: 24, class: "rx-mute rx-small", text: "0" }));
    if (to != null) svg.append(...tick(to, "cb-s-q"));
    return svg;
  }

  function draw() {
    const part = shiftConjuncts(C.system, data.bounds.filter((_, i) => on[i]), data.observed)[j];
    const shifted = part.expr ? atoms(part.expr) : null;

    for (const r of rows) {
      const next = shifted ? shifted[atoms(mission).indexOf(r.a)] : null;
      const to = next ? -next.b / next.w[names.indexOf(r.b.observed[0][0])] : null;
      r.mid.classList.toggle("cb-shift-observables-wide", !on[r.i]);
      r.right.hidden = !on[r.i];
      r.bar.replaceChildren(on[r.i] ? scale(r, to) : r.refusal);
      r.consts.hidden = !on[r.i];
      r.right.classList.toggle("cb-shift-observables-none", !next);
      if (next) setMath(r.outMath, loose(texParts(next, names, opts)));
      r.outMath.hidden = !next;
      r.none.hidden = !!next;
    }

    if (part.expr) setMath(after, loose(texParts(part.expr, names, opts)));
    else setMath(after, `\\text{refused: no lemma for }${part.missing.map(([, n]) => symbol(n)).join(",\\ ")}`);

    readout.textContent = !part.expr ? "The kernel refuses to dispatch the mission clause."
      : alike(part.expr, dispatched, 1e-12) ? "The shifted clause is the dispatched requirement." : "The shifted clause differs from the dispatched requirement.";
  }

  draw();
}

function cross() {
  return s("svg", { class: "cb-shift-observables-x", viewBox: "0 0 10 10", width: 10, height: 10, role: "img", "aria-label": "refused" },
    s("path", { d: "M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5", class: "cb-s-x" }));
}
