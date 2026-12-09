// The contract kernel's expression trees and assume/guarantee algebra.
//
// An expression is a plain object, so that a contract exported from the
// kernel as JSON is evaluated as it is:
//   {k: "atom", w, b, strict}        w . x + b >= 0, or > 0 when strict
//   {k: "const", v}
//   {k: "not", c}   {k: "and", t}   {k: "or", t}
//   {k: "always", c, idx}   {k: "eventually", c, idx}   sampled at the ticks idx
//   {k: "until", l, r, lo, hi}       r at a tick k in [lo, hi], l at every tick before k
// A value is one point (an array of the variables) for a parametric
// expression, or one trace (an array of ticks, each an array of the
// variables) for a sampled one. Every expression has three evaluations that
// are kept apart: the exact truth with its validity, the margin (robustness
// by min and max), and the smooth surrogate at temperature tau. Data that
// are not finite never satisfy an expression, through negation as well.
//
// A contract is {a, g, names}: an assumption, a guarantee and the ordered
// variable names both read.

// ------------------------------------------------------------------
// constructors

export const atom = (w, b, strict = false) => ({ k: "atom", w: w.map((x) => x + 0), b: b + 0, strict });
export const constant = (v) => ({ k: "const", v });
export const not = (c) => ({ k: "not", c });
export const and = (...t) => ({ k: "and", t });
export const or = (...t) => ({ k: "or", t });
export const always = (c, idx) => ({ k: "always", c, idx });
export const eventually = (c, idx) => ({ k: "eventually", c, idx });
export const until = (l, r, lo, hi) => ({ k: "until", l, r, lo, hi });
export const range = (n, from = 0) => Array.from({ length: n }, (_, i) => from + i);
export const contract = (a, g, names) => ({ a, g, names });

const temporal = (e) => e.k === "always" || e.k === "eventually" || e.k === "until";

// ------------------------------------------------------------------
// exact truth

const score = (e, row) => {
  let s = 0;
  for (let i = 0; i < e.w.length; i++) s += e.w[i] * row[i];
  return s + e.b;
};

const finiteRow = (row) => row.every(Number.isFinite);

// {valid, truth}; truth is false wherever the data are not valid
export function truth(e, v) {
  if (e.k === "atom") {
    const valid = finiteRow(v) && e.w.every(Number.isFinite) && Number.isFinite(e.b);
    const s = score(e, v);
    return { valid, truth: valid && (e.strict ? s > 0 : s >= 0) };
  }
  if (e.k === "const") return { valid: true, truth: e.v };
  if (e.k === "not") {
    const c = truth(e.c, v);
    return { valid: c.valid, truth: c.valid && !c.truth };
  }
  if (e.k === "and" || e.k === "or") {
    const parts = e.t.map((t) => truth(t, v));
    const valid = parts.every((p) => p.valid);
    const hold = e.k === "and" ? parts.every((p) => p.truth) : parts.some((p) => p.truth);
    return { valid, truth: valid && hold };
  }
  if (e.k === "always" || e.k === "eventually") {
    const parts = e.idx.map((i) => truth(e.c, v[i]));
    const valid = parts.every((p) => p.valid);
    const hold = e.k === "always" ? parts.every((p) => p.truth) : parts.some((p) => p.truth);
    return { valid, truth: valid && hold };
  }
  // until: held is true while the left side has held at every earlier tick
  const left = range(e.hi).map((i) => truth(e.l, v[i]));
  const right = range(e.hi - e.lo + 1, e.lo).map((i) => truth(e.r, v[i]));
  const valid = left.every((p) => p.valid) && right.every((p) => p.valid);
  let held = true;
  let hold = false;
  for (let k = 0; k <= e.hi; k++) {
    if (k >= e.lo && held && right[k - e.lo].truth) hold = true;
    if (k < e.hi && !left[k].truth) held = false;
  }
  return { valid, truth: valid && hold };
}

export const exact = (e, v) => {
  const r = truth(e, v);
  return r.valid && r.truth;
};

// ------------------------------------------------------------------
// margin

const nanMin = (xs) => (xs.some(Number.isNaN) ? NaN : Math.min(...xs));
const nanMax = (xs) => (xs.some(Number.isNaN) ? NaN : Math.max(...xs));

// the margins of a nontemporal expression at the given ticks of a trace
const perTick = (f, c, v, idx) => idx.map((i) => f(c, v[i]));

export function margin(e, v) {
  if (e.k === "atom") return finiteRow(v) && e.w.every(Number.isFinite) && Number.isFinite(e.b) ? score(e, v) : NaN;
  if (e.k === "const") return e.v ? Infinity : -Infinity;
  if (e.k === "not") return -margin(e.c, v);
  if (e.k === "and") return nanMin(e.t.map((t) => margin(t, v)));
  if (e.k === "or") return nanMax(e.t.map((t) => margin(t, v)));
  if (e.k === "always") return nanMin(perTick(margin, e.c, v, e.idx));
  if (e.k === "eventually") return nanMax(perTick(margin, e.c, v, e.idx));
  return nanMax(untilMargins(e, v));
}

// per tick k of [lo, hi]: the smaller of the right side's margin at k and the
// left side's smallest margin before k (+inf before tick 0)
function untilMargins(e, v) {
  const left = perTick(margin, e.l, v, range(e.hi));
  const right = perTick(margin, e.r, v, range(e.hi - e.lo + 1, e.lo));
  const out = [];
  let held = Infinity;
  for (let k = 0; k <= e.hi; k++) {
    if (k >= e.lo) out.push(Number.isNaN(held) || Number.isNaN(right[k - e.lo]) ? NaN : Math.min(right[k - e.lo], held));
    if (k < e.hi) held = Number.isNaN(held) || Number.isNaN(left[k]) ? NaN : Math.min(held, left[k]);
  }
  return out;
}

// ------------------------------------------------------------------
// smooth surrogate

function lse(xs) {
  if (xs.some(Number.isNaN)) return NaN;
  const m = Math.max(...xs);
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (const x of xs) s += Math.exp(x - m);
  return m + Math.log(s);
}

const softMin = (xs, tau) => -tau * lse(xs.map((x) => -x / tau));
const softMax = (xs, tau) => tau * lse(xs.map((x) => x / tau));

export function surrogate(e, v, tau) {
  if (e.k === "atom" || e.k === "const") return margin(e, v);
  if (e.k === "not") return -surrogate(e.c, v, tau);
  const s = (c, row) => surrogate(c, row, tau);
  if (e.k === "and") return softMin(e.t.map((t) => s(t, v)), tau);
  if (e.k === "or") return softMax(e.t.map((t) => s(t, v)), tau);
  if (e.k === "always") return softMin(perTick(s, e.c, v, e.idx), tau);
  if (e.k === "eventually") return softMax(perTick(s, e.c, v, e.idx), tau);
  const left = perTick(s, e.l, v, range(e.hi));
  const right = perTick(s, e.r, v, range(e.hi - e.lo + 1, e.lo));
  const vals = [];
  let held = -Infinity; // the log-sum-exp of -left / tau over the ticks before k
  for (let k = 0; k <= e.hi; k++) {
    if (k >= e.lo) vals.push(-tau * lse([-right[k - e.lo] / tau, held]));
    if (k < e.hi) held = lse([held, -left[k] / tau]);
  }
  return softMax(vals, tau);
}

// ------------------------------------------------------------------
// the tick that decides a trace-level expression, and its margin

const argBest = (xs, sign) => {
  let best = 0;
  for (let i = 1; i < xs.length; i++) {
    const a = Number.isNaN(xs[i]) ? -Infinity : sign * xs[i];
    const b = Number.isNaN(xs[best]) ? -Infinity : sign * xs[best];
    if (a > b) best = i;
  }
  return best;
};

export function decidingTick(e, v) {
  if (e.k === "always" || e.k === "eventually") {
    const m = perTick(margin, e.c, v, e.idx);
    const i = argBest(m, e.k === "always" ? -1 : 1);
    return { tick: e.idx[i], margin: e.k === "always" ? nanMin(m) : nanMax(m) };
  }
  if (e.k === "until") {
    // the tick of its window at which the right side's margin is largest
    const right = perTick(margin, e.r, v, range(e.hi - e.lo + 1, e.lo));
    return { tick: e.lo + argBest(right, 1), margin: margin(e, v) };
  }
  if (e.k === "not") {
    const d = decidingTick(e.c, v);
    return { tick: d.tick, margin: -d.margin };
  }
  if (e.k === "and" || e.k === "or") {
    const parts = e.t.map((t) => decidingTick(t, v));
    const m = parts.map((p) => p.margin);
    const i = argBest(m, e.k === "and" ? -1 : 1);
    return { tick: parts[i].tick, margin: e.k === "and" ? nanMin(m) : nanMax(m) };
  }
  return { tick: 0, margin: margin(e, v) };
}

// ------------------------------------------------------------------
// structure

export function same(x, y) {
  if (x.k !== y.k) return false;
  if (x.k === "atom") return x.strict === y.strict && x.b === y.b && x.w.length === y.w.length && x.w.every((w, i) => w === y.w[i]);
  if (x.k === "const") return x.v === y.v;
  if (x.k === "not") return same(x.c, y.c);
  if (x.k === "and" || x.k === "or") return x.t.length === y.t.length && x.t.every((t, i) => same(t, y.t[i]));
  if (x.k === "until") return x.lo === y.lo && x.hi === y.hi && same(x.l, y.l) && same(x.r, y.r);
  return x.idx.length === y.idx.length && x.idx.every((i, j) => i === y.idx[j]) && same(x.c, y.c);
}

// the terms of an And, an And among them opened in turn
export const conjuncts = (e) => (e.k === "and" ? e.t.flatMap(conjuncts) : [e]);

// the signals an expression reads (nonzero weight), as indices
export function reads(e, found = new Set()) {
  if (e.k === "atom") e.w.forEach((w, i) => w !== 0 && found.add(i));
  else if (e.k === "not" || e.k === "always" || e.k === "eventually") reads(e.c, found);
  else if (e.k === "and" || e.k === "or") e.t.forEach((t) => reads(t, found));
  else if (e.k === "until") (reads(e.l, found), reads(e.r, found));
  return found;
}

// ------------------------------------------------------------------
// contracts and their algebra

export const saturate = (c) => contract(c.a, or(c.g, not(c.a)), c.names);

// (A1 and A2) or not (G1 and G2),  G1 and G2
export function compose(left, right) {
  const l = saturate(left);
  const r = saturate(right);
  return contract(or(and(l.a, r.a), not(and(l.g, r.g))), and(l.g, r.g), left.names);
}

// A1 or A2,  G1 and G2
export function conjunction(left, right) {
  const l = saturate(left);
  const r = saturate(right);
  return contract(or(l.a, r.a), and(l.g, r.g), left.names);
}

// A1 and G2,  (G1 and A2) or not (A1 and G2)
export function quotient(target, sibling) {
  const t = saturate(target);
  const s = saturate(sibling);
  const a = and(t.a, s.g);
  return contract(a, or(and(t.g, s.a), not(a)), target.names);
}

// the contract's implication on one value: not A, or G
export function holds(c, v) {
  const a = truth(c.a, v);
  const g = truth(c.g, v);
  const valid = v.flat().every(Number.isFinite) && a.valid && g.valid;
  return { valid, truth: valid && (!a.truth || g.truth) };
}

export const implicationMargin = (c, v) => {
  const a = -margin(c.a, v);
  const g = margin(c.g, v);
  return Number.isNaN(a) || Number.isNaN(g) ? NaN : Math.max(a, g);
};

// candidate refines target on a finite universe: the indices at which the
// target's assumption holds and the candidate's does not, and at which the
// candidate's guarantee holds and the target's does not
export function finiteRefines(candidate, target, universe) {
  const c = saturate(candidate);
  const t = saturate(target);
  const assumption = [];
  const guarantee = [];
  universe.forEach((v, i) => {
    if (exact(t.a, v) && !exact(c.a, v)) assumption.push(i);
    if (exact(c.g, v) && !exact(t.g, v)) guarantee.push(i);
  });
  return { refines: !assumption.length && !guarantee.length, size: universe.length, assumption, guarantee };
}

// the pair of a saturated contract: for a guarantee Or(X, Not(assumption)), (assumption, X)
export function desaturate(c) {
  const g = c.g;
  if (!(g.k === "or" && g.t.length === 2 && g.t[1].k === "not" && same(g.t[1].c, c.a))) {
    throw new Error("desaturation requires a guarantee Or(X, Not(assumption))");
  }
  return contract(c.a, g.t[0], c.names);
}

const isConst = (e, v) =>
  e.k === "const" ? e.v === v : e.k === "always" || e.k === "eventually" ? e.c.k === "const" && e.c.v === v : e.k === "not" && isConst(e.c, !v);
const among = (e, held) => held.some((h) => same(e, h));
const opened = (e, k) => (e.k === k ? e.t : [e]);
const joined = (k, t) => (t.length === 1 ? t[0] : { k, t });

function absorbed(e) {
  if (e.k === "not") return not(absorbed(e.c));
  if (e.k === "and") {
    const t = e.t.flatMap((x) => opened(absorbed(x), "and"));
    const kept = t.filter((x) => !isConst(x, true));
    return joined("and", kept.length ? kept : t.slice(0, 1));
  }
  if (e.k === "or") {
    let t = e.t.flatMap((x) => opened(absorbed(x), "or"));
    const kept = t.filter((x) => !isConst(x, false));
    t = kept.length ? kept : t.slice(0, 1);
    // Not(A) is absorbed when A is an Or holding Not(G) and G is another disjunct
    const gone = (x) => x.k === "not" && x.c.k === "or" && x.c.t.some((d) => d.k === "not" && among(d.c, t.filter((g) => g !== x)));
    return joined("or", t.filter((x) => !gone(x)));
  }
  return e;
}

// both trees rewritten by identities exact on every trace of finite values
export const absorb = (c) => contract(absorbed(c.a), absorbed(c.g), c.names);

function restricted(e, held) {
  if (e.k === "not") return not(restricted(e.c, held));
  if (e.k === "and") {
    const t = e.t.flatMap((x) => opened(restricted(x, held), "and"));
    const kept = t.filter((x) => !(isConst(x, true) || among(x, held)));
    return joined("and", kept.length ? kept : t.slice(0, 1));
  }
  if (e.k === "or") {
    const impliedFalse = (x) => x.k === "not" && conjuncts(x.c).every((c) => among(c, held));
    const t = e.t.filter((x) => !impliedFalse(x)).flatMap((x) => opened(restricted(x, held), "or")).filter((x) => !impliedFalse(x));
    if (!t.length) throw new Error("restriction would leave a disjunction false wherever the assumption holds");
    return joined("or", t);
  }
  return e;
}

// the guarantee restricted to the contract's own assumption
export const restrict = (c) => contract(c.a, restricted(c.g, conjuncts(c.a)), c.names);

// ------------------------------------------------------------------
// the shift of a guarantee onto observed signals
//
// A bound is one declared lemma for a signal the delegate cannot observe:
//   {name, truth, side: "lower" | "upper", observed: [[signal, coefficient]],
//    margin: [{constants: [{name, value, source}], factor, signal}], guard}
// lower: truth >= sum of the observed terms - margin; upper: <= ... + margin.

export const termValue = (t) => (t.factor ?? 1) * t.constants.reduce((p, c) => p * c.value, 1);
export const constantMargin = (b) => b.margin.filter((t) => t.signal == null).reduce((s, t) => s + termValue(t), 0);
export function signalMargin(b) {
  const out = {};
  for (const t of b.margin) if (t.signal != null) out[t.signal] = (out[t.signal] ?? 0) + termValue(t);
  return out;
}

// the lemma as an atom: its margin on a trace is the lemma's slack at each tick
export function lemma(bound, names) {
  const s = bound.side === "lower" ? 1 : -1;
  const w = names.map(() => 0);
  w[names.indexOf(bound.truth)] += s;
  for (const [n, c] of bound.observed) w[names.indexOf(n)] -= s * c;
  for (const [n, c] of Object.entries(signalMargin(bound))) w[names.indexOf(n)] += c;
  return atom(w, constantMargin(bound));
}

function shiftAtom(a, mode, ctx, path) {
  const { names, observed, by } = ctx;
  const hidden = a.w.map((w, i) => i).filter((i) => a.w[i] !== 0 && !observed.has(names[i]));
  if (!hidden.length) return a;
  const choices = [];
  for (const i of hidden) {
    const side = (a.w[i] > 0) === (mode === "strengthen") ? "lower" : "upper";
    const alts = by.get(`${names[i]}|${side}`) ?? [];
    if (!alts.length) {
      ctx.missing.push([path, names[i], side]);
      return null;
    }
    choices.push(alts.map((b) => [i, b]));
  }
  const sign = mode === "strengthen" ? -1 : 1;
  const combos = choices.reduce((acc, alts) => acc.flatMap((c) => alts.map((x) => [...c, x])), [[]]);
  const out = combos.map((combo) => {
    const w = [...a.w];
    let b = a.b;
    const guards = [];
    for (const [i, bound] of combo) {
      const wi = a.w[i];
      w[i] = 0;
      for (const [n, c] of bound.observed) w[names.indexOf(n)] += wi * c;
      b += sign * Math.abs(wi) * constantMargin(bound);
      for (const [n, c] of Object.entries(signalMargin(bound))) w[names.indexOf(n)] += sign * Math.abs(wi) * c;
      if (bound.guard) guards.push(bound.guard);
      ctx.used.set(bound.name, bound);
    }
    const next = atom(w, b, a.strict);
    if (!guards.length) return next;
    return mode === "strengthen" ? and(...guards, next) : or(...guards.map(not), next);
  });
  if (out.length === 1) return out[0];
  return mode === "strengthen" ? or(...out) : and(...out);
}

function walk(e, mode, ctx, path) {
  if (e.k === "atom") return shiftAtom(e, mode, ctx, path);
  if (e.k === "const") return e;
  if (e.k === "not") {
    const c = walk(e.c, mode === "strengthen" ? "weaken" : "strengthen", ctx, `${path}.child`);
    return c && not(c);
  }
  if (e.k === "and" || e.k === "or") {
    const kids = e.t.map((t, j) => walk(t, mode, ctx, `${path}.terms[${j}]`));
    const droppable = (e.k === "or" && mode === "strengthen") || (e.k === "and" && mode === "weaken");
    if (droppable) {
      kids.forEach((k, j) => k || ctx.dropped.push(`${path}.terms[${j}]`));
      const kept = kids.filter(Boolean);
      return kept.length ? joined(e.k, kept) : null;
    }
    return kids.every(Boolean) ? { k: e.k, t: kids } : null;
  }
  if (e.k === "always" || e.k === "eventually") {
    const c = walk(e.c, mode, ctx, `${path}.child`);
    return c && { k: e.k, c, idx: e.idx };
  }
  const l = walk(e.l, mode, ctx, `${path}.left`);
  const r = walk(e.r, mode, ctx, `${path}.right`);
  return l && r && until(l, r, e.lo, e.hi);
}

const context = (names, bounds, observed) => {
  const by = new Map();
  for (const b of bounds) by.set(`${b.truth}|${b.side}`, [...(by.get(`${b.truth}|${b.side}`) ?? []), b]);
  return { names, by, observed: new Set(observed), used: new Map(), dropped: [], missing: [] };
};

export const strengthen = (e, names, bounds, observed) => walk(e, "strengthen", context(names, bounds, observed), "expr");
export const weaken = (e, names, bounds, observed) => walk(e, "weaken", context(names, bounds, observed), "expr");

// per conjunct of the guarantee: the shifted expression (null when it has no
// observed path), the signals with no bound in the needed direction, the
// dropped children and the bounds used
export const shiftConjuncts = (c, bounds, observed) =>
  conjuncts(c.g).map((x, j) => {
    const ctx = context(c.names, bounds, observed);
    const expr = walk(x, "strengthen", ctx, `guarantee[${j}]`);
    return { expr, missing: ctx.missing, dropped: ctx.dropped, used: [...ctx.used.values()] };
  });

// the contract with its guarantee shifted onto the observed signals; refuses
// when a conjunct has no observed path
export function shift(c, bounds, observed) {
  const parts = shiftConjuncts(c, bounds, observed);
  const bad = parts.flatMap((p, j) => (p.expr ? [] : [[j, p.missing]]));
  if (bad.length) {
    const error = new Error("no observable path");
    error.unreachable = bad;
    throw error;
  }
  return contract(c.a, joined("and", parts.map((p) => p.expr)), c.names);
}

// ------------------------------------------------------------------
// rendering as text over the signals' names

function num(x) {
  if (x === Math.round(x)) return String(Math.round(x));
  if (Math.abs(x) >= 1e-3) return String(Number(x.toFixed(4)));
  return String(Number(x.toPrecision(2)));
}

function affineText(a, names) {
  let terms = a.w.map((c, i) => [c, names[i]]).filter(([c]) => c !== 0);
  if (!terms.length) return `0 ${a.strict ? ">" : ">="} ${num(-a.b)}`;
  const unit = terms.findIndex(([c]) => Math.abs(Math.abs(c) - 1) < 1e-12);
  if (unit > 0) terms = [terms[unit], ...terms.slice(0, unit), ...terms.slice(unit + 1)];
  let b = a.b;
  let op = a.strict ? ">" : ">=";
  if (terms[0][0] < 0) {
    terms = terms.map(([c, n]) => [-c, n]);
    b = -b;
    op = a.strict ? "<" : "<=";
  }
  let rhs = -b;
  if (Math.abs(rhs) < 1e-6) rhs = 0;
  else if (Math.abs(rhs - Number(rhs.toFixed(6))) <= 2e-9) rhs = Number(rhs.toFixed(6));
  const text = terms
    .map(([c, n], i) => {
      const mag = Math.abs(Math.abs(c) - 1) < 1e-12 ? "" : `${num(Math.abs(c))} * `;
      const lead = i === 0 ? (c < 0 ? "- " : "") : c < 0 ? " - " : " + ";
      return lead + mag + n;
    })
    .join("");
  return `${text} ${op} ${num(rhs)}`;
}

const span = (idx, dt) => (idx[0] === 0 ? `[0, ${num(idx[idx.length - 1] * dt)} s]` : `[${num(idx[0] * dt)}, ${num(idx[idx.length - 1] * dt)} s]`);
const whole = (idx, ticks) => ticks != null && idx.length === ticks && idx.every((i, j) => i === j);

// a Boolean signal is 0 or 1: an atom that reads one alone against one half is written as the signal or its negation
function booleanText(a, names, booleans) {
  const read = a.w.map((w, i) => i).filter((i) => a.w[i] !== 0);
  if (read.length !== 1 || !booleans.has(names[read[0]]) || Math.abs(Math.abs(a.b) - 0.5) > 1e-12) return null;
  const w = a.w[read[0]];
  if (Math.abs(Math.abs(w) - 1) > 1e-12 || Math.sign(w) === Math.sign(a.b)) return null;
  return w > 0 ? names[read[0]] : `not ${names[read[0]]}`;
}

// ticks: the trace's length, so that a window over the whole trace is written bare; dt: the tick in seconds;
// booleans: the names of the Boolean signals
export function render(e, names, { ticks = null, dt = 0.05, booleans = new Set() } = {}) {
  const r = (x) => render(x, names, { ticks, dt, booleans });
  if (e.k === "atom") return booleanText(e, names, booleans) ?? affineText(e, names);
  if (e.k === "const") return e.v ? "true" : "false";
  if (e.k === "not") return `not (${r(e.c)})`;
  if (e.k === "and" || e.k === "or") return e.t.map((x) => (x.k === "and" || x.k === "or" ? `(${r(x)})` : r(x))).join(e.k === "and" ? " and " : " or ");
  if (e.k === "always" || e.k === "eventually") return `${e.k}${whole(e.idx, ticks) ? "" : span(e.idx, dt)} (${r(e.c)})`;
  return `(${r(e.l)}) until${span([e.lo, e.hi], dt)} (${r(e.r)})`;
}

export const kind = (e) =>
  temporal(e) ? "sampled" : e.k === "not" ? kind(e.c) : e.k === "and" || e.k === "or" ? (e.t.some((t) => kind(t) === "sampled") ? "sampled" : "parametric") : "parametric";
