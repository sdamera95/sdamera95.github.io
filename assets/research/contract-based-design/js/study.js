// The contracts of the warehouse-robot case study, built with the kernel from
// their clause tables (paper 1, Table 2): the system requirement, the three
// fixed components, their composition, the quotient for the controller slot,
// the requirement dispatched on the controller's observables and the
// mission-only requirement.
//
// A clause is {name, operator, within_s, inner, hold}: an
// always or eventually of `inner` over every tick, or `hold` until `inner`
// within `within_s` seconds of the start.

import { always, eventually, until, and, contract, compose, quotient, range, reads } from "./kernel.js";

// the kernel expression of a clause on traces of `horizon` ticks; an until's
// window ends at its deadline at the sampling period, or at the tick `last`
// when a recorded episode gives the deadline by its own clock
export function temporal(clause, horizon, period, last = null) {
  if (clause.operator === "always") return always(clause.inner, range(horizon));
  if (clause.operator === "eventually") return eventually(clause.inner, range(horizon));
  const end = last == null ? Math.floor(clause.within_s / period + 1e-9) : last;
  return until(clause.hold, clause.inner, 0, Math.min(horizon - 1, end));
}

export function conjoin(clauses, horizon, period, last = null) {
  const terms = clauses.map((c) => temporal(c, horizon, period, last));
  return terms.length === 1 ? terms[0] : and(...terms);
}

// a trace with the signals no given expression reads set to 0 where they are
// not finite, so that a signal a formula does not read cannot make it invalid
export function restricted(trace, ...exprs) {
  const used = new Set();
  for (const e of exprs) reads(e, used);
  return trace.map((row) => row.map((x, i) => (used.has(i) || Number.isFinite(x) ? x : 0)));
}

// a recorded episode's signals, stored by name, as a trace of rows in the signature's order
export const rows = (values, names) => values[names[0]].map((_, k) => names.map((n) => values[n][k] ?? NaN));

export function build(study, horizon, last = null) {
  const T = study.tables;
  const make = (a, g) => contract(conjoin(T[a], horizon, study.period_s, last), conjoin(T[g], horizon, study.period_s, last), study.names);
  const system = make("environment", "system_guarantee");
  const fixed = Object.fromEntries(study.siblings.map((s) => [s, make(`${s}_assumption`, `${s}_guarantee`)]));
  const siblings = study.siblings.map((s) => fixed[s]).reduce(compose);
  const q = quotient(system, siblings);
  return {
    system,
    ...fixed,
    siblings,
    quotient: q,
    dispatched: contract(q.a, conjoin(T.dispatched_guarantee, horizon, study.period_s, last), study.names),
    mission_only: make("mission_only_assumption", "mission_only_guarantee"),
  };
}
