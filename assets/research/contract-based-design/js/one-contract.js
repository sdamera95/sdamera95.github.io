// One required clause of the dispatched requirement is one kernel object, and
// that object is the constraint in the architecture model, the line of the
// work order the language model reads, and the verdict on a live episode
// (paper 1, Section 5). The figure opens on the clause and its verdict, which
// is computed with the kernel on the recorded episode of each delivery: which
// signal set the margin, when, and by how much. The clause's three other
// forms sit behind a switch.

import { h, load } from "../../common/js/base.js";
import { render, truth, margin, exact } from "./kernel.js";
import { temporal, restricted, rows, build } from "./study.js";
import { texParts, math, setMath, symbol, typeset } from "./tex.js";

const DELIVERIES = [
  { key: "derived", label: "quotient requirement", line: "cb-s-q" },
  { key: "mission-only", label: "mission-only requirement", line: "cb-s-m" },
  { key: "natural-language", label: "natural-language task", line: "cb-s-n" },
];
// paper 1, Table 2: the short names of the dispatched requirement's clauses
const SHORT = { margin_until_docked: "margin until docked", speed: "speed", turn_in_view: "turn in view", turn_before_stop: "turn before stop", yaw_max: "yaw rate" };
const camel = (n) => n.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const num = (x) => String(Number(Math.abs(x).toFixed(4)));
const two = (x) => String(Number(Math.abs(x).toFixed(2)));

// ------------------------------------------------------------------
// what sets a clause's margin on a trace
//
// For an always, the tick of the smallest margin; for an until, the witness
// tick of its window and, where the side held before it is the smaller, the
// tick at which that side was smallest. Under that tick, an and is decided by
// its smallest term and an or by its largest. The atom found carries the
// clause's margin, which the caller checks against the kernel's margin.

function decider(e, row) {
  if (e.k === "atom") return { atom: e, others: [] };
  const ms = e.t.map((t) => margin(t, row));
  const j = ms.indexOf(e.k === "and" ? Math.min(...ms) : Math.max(...ms));
  const d = decider(e.t[j], row);
  return { atom: d.atom, others: [...d.others, ...e.t.filter((_, i) => i !== j)] };
}

function binding(e, v) {
  if (e.k === "always") {
    const ms = e.idx.map((i) => margin(e.c, v[i]));
    const j = ms.reduce((b, m, i) => (m < ms[b] ? i : b), 0);
    return { tick: e.idx[j], ...decider(e.c, v[e.idx[j]]) };
  }
  let held = Infinity, at = -1, best = -Infinity, pick = null;
  for (let k = 0; k <= e.hi; k++) {
    if (k >= e.lo) {
      const r = margin(e.r, v[k]), m = Math.min(r, held);
      if (m > best) { best = m; pick = r <= held ? [e.r, k] : [e.l, at]; }
    }
    if (k < e.hi) {
      const l = margin(e.l, v[k]);
      if (l < held) { held = l; at = k; }
    }
  }
  return { tick: pick[1], ...decider(pick[0], v[pick[1]]) };
}

// a line of text with formulas in it, typeset again when it changes
function setText(el, text) {
  if (el.dataset.text === text) return;
  el.dataset.text = text;
  window.MathJax?.typesetClear?.([el]);
  el.textContent = text;
  typeset(el);
}

export async function mount(root) {
  const [study, sysml, live, gloss] = await Promise.all(["study.json", "sysml.json", "deliveries.json", "glossary.json"].map((f) => load(f, import.meta.url)));
  const names = study.names;
  const period = study.period_s;
  const clauses = study.tables.dispatched_guarantee;
  const until = clauses.find((c) => c.operator === "until");
  const horizon = Math.round(until.within_s / period) + 1; // the deadline's last tick, inclusive
  const booleans = new Set(study.variables.filter((v) => v[1] === "boolean").map((v) => v[0]));
  const opts = { ticks: horizon, dt: period, booleans };
  const tree = (c) => temporal(c, horizon, period);
  const constraints = Object.fromEntries(sysml.definitions.DispatchedControllerRequirement.filter((c) => c.kind === "require").map((c) => [c.name, c]));
  const runs = Object.fromEntries(live.runs.map((run) => {
    const trace = rows(run.values, live.names);
    const sys = build(study, trace.length, run.last).system;
    const v = restricted(trace, sys.a, sys.g);
    return [run.key, { run, trace, assumed: exact(sys.a, v), kept: exact(sys.g, v) }];
  }));

  let pick = clauses[0].name, delivery = DELIVERIES[0].key;

  // a clause's formula goes under its name in the picker where it fits on one line there
  const buttons = clauses.map((c) => {
    const keeps = study.preservation[c.name];
    return h("button", { class: "rx-btn cb-one-contract-clause", type: "button", "data-name": c.name, title: cap(gloss.clauses[c.name]), onclick: () => { pick = c.name; draw(); } },
      h("span", { class: "cb-one-contract-name" }, SHORT[c.name],
        keeps ? h("span", { class: "cb-one-contract-keeps" }, h("span", { class: "cb-one-contract-swatch" }), gloss.components[keeps]) : null),
      c.operator === "until" ? null : math(texParts(tree(c), names, opts), "cb-one-contract-mini"));
  });
  const first = clauses.findIndex((c) => study.preservation[c.name]);
  const list = h("div", { class: "rx-controls cb-one-contract-list", role: "group", "aria-label": "Clause of the dispatched requirement" },
    buttons.slice(0, first), h("div", { class: "cb-one-contract-group", text: "preservation obligations" }), buttons.slice(first));

  const select = h("select", { "aria-label": "Delivery", onchange: () => { delivery = select.value; draw(); } },
    DELIVERIES.map((d) => h("option", { value: d.key, text: d.label })));
  const swatch = h("span", { class: "cb-one-contract-line", role: "img" });

  const headName = h("span", { class: "cb-one-contract-headname" });
  const headMath = h("span", { class: "cb-math cb-one-contract-big" });
  const sysText = h("pre", { class: "cb-formula cb-one-contract-pre" });
  const treeBox = h("div", { class: "cb-one-contract-tree" });
  const workLine = h("div", { class: "cb-formula cb-one-contract-small" });
  const readout = h("div", { class: "rx-readout cb-one-contract-says" });

  // the clause as the model, the kernel and the work order hold it: closed until asked for
  let open = false;
  const panel = (title, ...kids) => h("div", { class: "cb-one-contract-panel" }, h("div", { class: "cb-one-contract-head", text: title }), ...kids);
  const forms = h("div", { class: "cb-one-contract-panels", id: "cb-one-contract-forms", hidden: "" },
    panel("The architecture model stores it (SysML v2)", sysText),
    panel("The kernel holds it (expression tree)", treeBox),
    panel("The language model reads it (work order)", workLine));
  const toggle = h("button", { class: "rx-btn cb-one-contract-toggle", type: "button", "aria-controls": "cb-one-contract-forms", onclick: () => { open = !open; draw(); } });

  root.append(
    h("div", { class: "cb-one-contract-lede", text: "One clause of the dispatched requirement and its verdict on a recorded delivery." }),
    h("div", { class: "cb-one-contract-grid" },
      list,
      h("div", { class: "cb-one-contract-main" },
        h("div", { class: "cb-one-contract-headline" }, headName, headMath),
        h("div", { class: "cb-one-contract-panel cb-one-contract-live" },
          h("div", { class: "rx-controls cb-one-contract-pick" },
            h("span", { class: "cb-one-contract-head", text: "Verdict on a live episode of the" }), select, swatch),
          readout),
        toggle,
        forms)));

  // ------------------------------------------------------------------
  // the expression tree, children indented under their parent, atoms typeset

  function node(e, edge) {
    const label = edge ? h("span", { class: "cb-one-contract-edge", text: edge }) : null;
    if (e.k === "atom" || e.k === "const") return h("li", {}, label, math(texParts(e, names, opts)));
    const op = e.k === "always" ? "\\Box" : e.k === "eventually" ? "\\Diamond" : e.k === "until" ? `\\mathcal{U}_{[${num(e.lo * period)},\\,${num(e.hi * period)}\\,\\mathrm{s}]}`
      : e.k === "and" ? "\\wedge" : e.k === "or" ? "\\vee" : "\\neg";
    const kids = e.k === "until" ? [node(e.l, "left"), node(e.r, "right")] : e.k === "and" || e.k === "or" ? e.t.map((t) => node(t)) : [node(e.c)];
    return h("li", {}, label, math(op), h("ul", {}, kids));
  }

  // ------------------------------------------------------------------
  // the verdict on the recorded episode, in one sentence

  const unit = (n) => (gloss.signals[n].unit ? `\\,\\mathrm{${gloss.signals[n].unit}}` : "");
  // a distance to the centimetre, as the paper prints one
  const val = (x, n) => (gloss.signals[n].unit === "m" ? Math.abs(x).toFixed(2) : two(x));
  const plain = (n) => (gloss.signals[n].unit ? ` ${gloss.signals[n].unit}` : "");

  function atomSays(a, row) {
    const m = margin(a, row);
    const read = a.w.flatMap((w, i) => (w === 0 ? [] : [i]));
    if (read.length === 1) {
      const i = read[0], n = names[i], value = `\\(${symbol(n)} = ${val(row[i], n)}${unit(n)}\\)`;
      if (m === 0) return `${value}, at its limit`;
      return `${value}, ${val(m, n)}${plain(n)} ${(a.w[i] < 0) === (m > 0) ? "under" : "over"} its limit`;
    }
    const i = read.find((k) => a.w[k] === 1), n = names[i], need = row[i] - m;
    const value = `\\(${symbol(n)} = ${val(row[i], n)}${unit(n)}\\)`;
    return m >= 0 ? `${value} against ${val(need, n)}${plain(n)} needed` : `${value}, ${val(m, n)}${plain(n)} short of ${val(need, n)}${plain(n)}`;
  }

  // a Boolean signal that was true beside the deciding atom
  function context(others, row) {
    const on = others.flatMap((o) => {
      if (o.k !== "atom") return [];
      const read = o.w.flatMap((w, i) => (w === 0 ? [] : [i]));
      return read.length === 1 && booleans.has(names[read[0]]) && row[read[0]] === 1 ? [`\\(${symbol(names[read[0]])}\\)`] : [];
    });
    return on.length ? ` with ${on.join(" and ")}` : "";
  }

  function verdict(clause) {
    const { run, trace, assumed, kept } = runs[delivery];
    // the until window ends at the episode's own deadline tick
    const e = temporal(clause, trace.length, live.period_s, run.last);
    const v = restricted(trace, e);
    const t = truth(e, v), m = margin(e, v), b = binding(e, v);
    const row = v[b.tick], at = String(Number(run.t[b.tick].toFixed(2)));
    const found = Math.abs(margin(b.atom, row) - m) < 1e-9;
    if (t.valid && t.truth) return found ? `Kept; tightest at ${at} s${context(b.others, row)}: ${atomSays(b.atom, row)}.` : "Kept.";
    const sys = !assumed ? "the environment broke the system requirement's assumption" : kept ? "the system requirement held" : "the system requirement was broken";
    return found ? `Broken at ${at} s${context(b.others, row)}: ${atomSays(b.atom, row)}; ${sys}.` : `Broken; ${sys}.`;
  }

  function draw() {
    const clause = clauses.find((c) => c.name === pick);
    const con = constraints[camel(pick)];
    const e = tree(clause);
    const D = DELIVERIES.find((d) => d.key === delivery);

    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.name === pick)));
    headName.textContent = SHORT[pick];
    headName.title = cap(gloss.clauses[pick]);
    setMath(headMath, texParts(e, names, opts));
    toggle.textContent = open ? "Hide its three forms" : "Show it in the model, the kernel and the work order";
    toggle.setAttribute("aria-expanded", String(open));
    forms.hidden = !open;
    // the forms are filled while open, so that their formulas are typeset in view
    if (open) {
      sysText.textContent = `require constraint ${con.name} {\n${con.sysml.split("\n").map((l) => `    ${l}`).join("\n")}\n}`;
      if (treeBox.dataset.name !== pick) {
        treeBox.dataset.name = pick;
        window.MathJax?.typesetClear?.([treeBox]);
        treeBox.replaceChildren(h("ul", {}, node(e)));
      }
      treeBox.setAttribute("aria-label", `The clause as the kernel's expression tree: ${render(e, names, opts)}`);
      workLine.textContent = render(e, names, opts);
    }
    swatch.className = `cb-one-contract-line cb-one-contract-${D.key}`;
    swatch.setAttribute("aria-label", `line of the ${D.label}`);
    setText(readout, verdict(clause));
  }

  draw();
}
