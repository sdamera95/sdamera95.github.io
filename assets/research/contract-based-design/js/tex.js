// The kernel's expression trees as TeX in the papers' notation, typeset by
// the page's MathJax.
//
// A formula is returned as a list of pieces, split at its top-level
// connectives. Each piece is typeset as its own inline formula, so that a
// long clause wraps between pieces inside a narrow column.

import { h } from "../../common/js/base.js";

// ------------------------------------------------------------------
// symbols (paper 1, Tables 1 and 2); a plus marks a quantity taken up to the next control tick

const SYMBOL = {
  c_true: "c_{\\mathrm{true}}", c_gap: "c_{\\mathrm{true}}^{+}", c_stamp: "c_{\\mathrm{stamp}}", c_rep: "c_{\\mathrm{rep}}",
  age: "\\mathrm{age}", gap: "\\mathrm{gap}", elapsed: "t",
  s_r: "s_{\\mathrm{r}}", s_r_gap: "s_{\\mathrm{r}}^{+}", d_r: "d_{\\mathrm{r}}", d_r_gap: "d_{\\mathrm{r}}^{+}",
  k_ext: "k_{\\mathrm{ext}}", k_ext_gap: "k_{\\mathrm{ext}}^{+}",
  v: "|v|", w: "|w|", w_before_stop: "|w|_{\\mathrm{pre\\text{-}stop}}",
  w_true: "w_{\\mathrm{true}}", w_rate: "w_{\\mathrm{rate}}", w_lo: "w_{\\mathrm{lo}}", w_hi: "w_{\\mathrm{hi}}",
  v_est: "v_{\\mathrm{est}}",
  g_true: "g_{\\mathrm{true}}", y_true: "y_{\\mathrm{true}}", g_est: "g_{\\mathrm{est}}", y_est: "y_{\\mathrm{est}}",
  e_loc: "e_{\\mathrm{loc}}", e_yaw: "e_{\\mathrm{yaw}}",
  fov: "\\mathrm{fov}", frames: "\\mathrm{frames}", rest: "\\mathrm{rest}", stop_start: "\\mathrm{stop}",
  held: "\\mathrm{held}", settled: "\\mathrm{settled}",
  walk_offset: "\\ell_{\\mathrm{walk}}", walk_return: "r_{\\mathrm{walk}}",
};

export const symbol = (name) => SYMBOL[name] ?? `\\mathrm{${name.replace(/_/g, "\\_")}}`;

// the unit of each signal, and the decimals the paper's tables print for a bound in that unit
const UNIT = {
  c_true: "m", c_gap: "m", c_stamp: "m", c_rep: "m", s_r: "m", s_r_gap: "m", d_r: "m", d_r_gap: "m",
  k_ext: "m", k_ext_gap: "m", g_true: "m", g_est: "m", e_loc: "m", walk_offset: "m", walk_return: "m",
  age: "s", gap: "s", elapsed: "s", y_true: "rad", y_est: "rad", e_yaw: "rad",
  v: "m/s", v_est: "m/s", w: "rad/s", w_before_stop: "rad/s", w_true: "rad/s", w_rate: "rad/s", w_lo: "rad/s", w_hi: "rad/s",
};
const DECIMALS = { m: 2, s: 2, rad: 2, "m/s": 1, "rad/s": 1 };

// ------------------------------------------------------------------
// atoms

function num(x) {
  if (x === Math.round(x)) return String(Math.round(x));
  if (Math.abs(x) >= 1e-3) return String(Number(x.toFixed(4)));
  return String(Number(x.toPrecision(2)));
}

const one = (c) => Math.abs(c - 1) < 1e-12;

// a bound as the paper prints it: 0.40 m, 0.10 m, 1.0 rad/s; zero and whole seconds stay as they are
function bound(x, unit) {
  const text = num(x), d = DECIMALS[unit] ?? 0;
  if (x === 0 || (unit === "s" && Number.isInteger(x)) || (text.split(".")[1]?.length ?? 0) >= d) return text;
  return x.toFixed(d);
}

// unit terms first, then the terms of each weight under one factor: s + 1.5 (age + gap)
function sum(terms) {
  const out = terms.filter(([c]) => one(c)).map(([, n]) => symbol(n));
  const rest = terms.filter(([c]) => !one(c));
  for (const c of [...new Set(rest.map(([c]) => c))]) {
    const same = rest.filter(([x]) => x === c).map(([, n]) => symbol(n));
    out.push(same.length > 1 ? `${num(c)}\\,(${same.join(" + ")})` : `${num(c)}\\,${same[0]}`);
  }
  return out.join(" + ");
}

// w . x + b >= 0 with the positive terms on one side and the negative ones on
// the other, as the papers write a bound
function affine(a, names) {
  const pos = [], neg = [];
  a.w.forEach((c, i) => { if (c > 0) pos.push([c, names[i]]); else if (c < 0) neg.push([-c, names[i]]); });
  let b = Math.abs(a.b) < 1e-9 ? 0 : a.b;
  if (Math.abs(b - Number(b.toFixed(6))) <= 2e-9) b = Number(b.toFixed(6));
  const ge = a.strict ? ">" : "\\ge", le = a.strict ? "<" : "\\le";
  // the constant is in the unit of the terms that enter with weight one
  const terms = [...pos, ...neg], unit = UNIT[(terms.find(([c]) => one(c)) ?? terms[0])?.[1]];
  const sides = !pos.length && !neg.length ? ["0", ge, num(-b)]
    : !neg.length ? [sum(pos), ge, bound(-b, unit)]
    : !pos.length ? [sum(neg), le, bound(b, unit)]
    : b > 0 ? [sum(neg), le, `${sum(pos)} + ${bound(b, unit)}`]
    : b < 0 ? [sum(pos), ge, `${bound(-b, unit)} + ${sum(neg)}`]
    : [sum(pos), ge, sum(neg)];
  // a bound over three signals or more may wrap after its relation
  return pos.length + neg.length > 2 ? [`${sides[0]} ${sides[1]}{}`, sides[2]] : [sides.join(" ")];
}

// a Boolean signal is 0 or 1: an atom that reads one alone against one half is the signal or its negation
function literal(a, names, booleans) {
  const read = a.w.map((w, i) => i).filter((i) => a.w[i] !== 0);
  if (read.length !== 1 || !booleans.has(names[read[0]]) || Math.abs(Math.abs(a.b) - 0.5) > 1e-12) return null;
  const w = a.w[read[0]];
  if (Math.abs(Math.abs(w) - 1) > 1e-12 || Math.sign(w) === Math.sign(a.b)) return null;
  return { name: names[read[0]], positive: w > 0 };
}

// ------------------------------------------------------------------
// formulas

const span = (idx, dt) => `_{[${num(idx[0] * dt)},\\,${num(idx[idx.length - 1] * dt)}\\,\\mathrm{s}]}`;
const whole = (idx, ticks) => ticks != null && idx.length === ticks && idx.every((i, j) => i === j);
const wrap = (p, open, close) => (p.length === 1 ? [open + p[0] + close] : [open + p[0], ...p.slice(1, -1), p[p.length - 1] + close]);
const after = (p, tail) => [...p.slice(0, -1), p[p.length - 1] + tail];

// ticks: the trace's length, so that a window over the whole trace carries no
// interval; dt: the tick in seconds; booleans: the names of the Boolean signals
export function texParts(e, names, { ticks = null, dt = 0.05, booleans = new Set() } = {}) {
  const r = (x) => texParts(x, names, { ticks, dt, booleans });
  const lit = (x) => (x.k === "atom" ? literal(x, names, booleans) : null);
  if (e.k === "atom") {
    const l = lit(e);
    return l ? [l.positive ? symbol(l.name) : `\\neg ${symbol(l.name)}`] : affine(e, names);
  }
  if (e.k === "const") return [e.v ? "\\top" : "\\bot"];
  if (e.k === "not") return wrap(r(e.c), "\\neg(", ")");
  if (e.k === "or" && e.t.length === 2) {
    // a disjunction with a Boolean signal is the implication the papers write as a condition
    const i = e.t.findIndex((x) => lit(x));
    if (i >= 0) {
      const l = lit(e.t[i]), other = e.t[1 - i];
      const body = other.k === "and" || other.k === "or" ? wrap(r(other), "(", ")") : r(other);
      return [`${l.positive ? "\\neg " : ""}${symbol(l.name)} \\rightarrow{}`, ...body];
    }
  }
  if (e.k === "and" || e.k === "or") {
    const op = e.k === "and" ? " \\wedge{}" : " \\vee{}";
    return e.t.flatMap((x, i) => {
      const p = x.k === "and" || x.k === "or" ? wrap(r(x), "(", ")") : r(x);
      return i < e.t.length - 1 ? after(p, op) : p;
    });
  }
  if (e.k === "always" || e.k === "eventually") {
    const head = `${e.k === "always" ? "\\Box" : "\\Diamond"}${whole(e.idx, ticks) ? "" : span(e.idx, dt)}\\,`;
    return wrap(r(e.c), `${head}(`, ")");
  }
  return [...wrap(r(e.l), "(", ")"), `\\mathcal{U}${span([e.lo, e.hi], dt)}`, ...wrap(r(e.r), "(", ")")];
}

export const tex = (e, names, opts) => texParts(e, names, opts).join(" ");

// ------------------------------------------------------------------
// typesetting

let ready = null, chain = Promise.resolve();

// the page loads MathJax after the figures mount: wait for its startup once
function mathjax() {
  ready ??= new Promise((resolve) => {
    const poll = () => (window.MathJax?.startup?.promise ? window.MathJax.startup.promise.then(resolve) : setTimeout(poll, 60));
    poll();
  });
  return ready;
}

// typesets the TeX inside el; calls are chained, as MathJax asks
export function typeset(el) {
  chain = chain.then(mathjax).then(() => window.MathJax.typesetPromise([el])).catch(() => {});
  return chain;
}

// An inline formula from TeX pieces (or one TeX string). Setting the same
// formula again is free, so a figure may call this on every redraw.
export function setMath(el, parts) {
  const list = Array.isArray(parts) ? parts : [parts];
  const key = list.join("\u0001");
  if (el.dataset.tex === key) return el;
  el.dataset.tex = key;
  window.MathJax?.typesetClear?.([el]);
  el.replaceChildren(...list.flatMap((p, i) => [i ? " " : null, h("span", { class: "cb-math-part", text: `\\(${p}\\)` })]).filter((x) => x != null));
  typeset(el);
  return el;
}

export const math = (parts, cls = "") => setMath(h("span", { class: `cb-math ${cls}`.trim() }), parts);
