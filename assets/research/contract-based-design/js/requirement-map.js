// The universal property of the quotient on the warehouse robot (paper 1,
// Sections 3.1 and 4.1), at one control tick with a worker in view. The map
// is the family of requirements for the controller written on what it
// observes: a reported clearance of at least X and a turn of at most Y with a
// worker in view. Each is checked two ways, both computed from the clause
// atoms of the case study on a finite universe of valuations at the tick:
// sound, when its composition with perception and the drive refines the
// system requirement, and at least as strict as the quotient, when it refines
// the quotient. The quotient reads the true clearance and is not on the map;
// the corner of the safe region is the most permissive member of the family,
// the dispatched requirement at this moment. A moment from the universe is
// drawn on the line from the robot to the worker, after the person margin
// lemma (Section 4.3): the reported clearance, what the report's error, the
// robot's movement and the worker's closing take away, and the true clearance.

import { h, s, uid, fmt, lin, clamp, load } from "../../common/js/base.js";
import { atom, and, or, contract, compose, quotient, saturate, conjuncts, exact } from "./kernel.js";
import { texParts, setMath } from "./tex.js";

const r6 = (x) => Math.round(x * 1e6) / 1e6;
const steps = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => r6(a + i * d));

// ------------------------------------------------------------------
// the contracts at one tick, the universe and the requirements on the map

export function model(study) {
  const N = study.names, T = study.thresholds, at = (n) => N.indexOf(n);
  const clause = (table, name) => study.tables[table].find((c) => c.name === name);
  const clearance = conjuncts(clause("system_guarantee", "clearance_until_docked").hold).find((a) => a.w[at("c_gap")] !== 0);
  const system = contract(clause("environment", "approach").inner, clearance, N);
  const inView = clause("perception_assumption", "perception_turn_in_view").inner;
  const perception = contract(inView, and(clause("perception_guarantee", "freshness").inner, clause("perception_guarantee", "person_error").inner), N);
  const yawMax = clause("plant_assumption", "plant_yaw_max").inner;
  const drive = contract(yawMax, clause("plant_guarantee", "plant_tracking").inner, N);
  const siblings = compose(perception, drive);
  const q = quotient(system, siblings);

  // A worker in view and a report measured at this tick: the age, the gap
  // and the stale motion are 0. The geometry is the triangle inequality of
  // the person margin lemma at its worst case, all along one line.
  //
  // A report's error, a movement or a closing that sits on its contract's
  // bound is placed 1e-9 inside it. In binary arithmetic a report that
  // overstates by exactly 0.30 m can score 5.6e-17 past perception's bound,
  // and that moment would count as perception breaking its promise. Every
  // value shown is rounded to 0.01, where the nudge does not appear.
  const errors = [0, T.person_error_m, 0.45]; // 0.45 m: past perception's bound
  const inside = (x, bound) => (x === bound ? x - 1e-9 : x);
  const U = [];
  for (const w of steps(0, 1.4, 0.1)) for (const c of steps(0.3, 1.3, 0.02)) for (const e0 of errors)
    for (const d0 of [0, T.plant_tolerance_m]) for (const k0 of [0, T.person_tolerance_m]) {
      const v = N.map(() => 0);
      const e = inside(e0, T.person_error_m), d = inside(d0, T.plant_tolerance_m), k = inside(k0, T.person_tolerance_m);
      const stamp = r6(c - e0) + (e0 - e), truth = stamp - d - k;
      v[at("fov")] = 1;
      v[at("w")] = w;
      v[at("c_rep")] = c;
      v[at("c_stamp")] = stamp;
      v[at("d_r")] = d;
      v[at("k_ext")] = k;
      v[at("c_true")] = truth;
      v[at("c_gap")] = truth;
      U.push(v);
    }

  const unit = (n, x) => N.map((m) => (m === n ? x : 0));
  const rep = new Map(), turn = new Map();
  const clauses = (X, Y) => {
    if (!rep.has(X)) rep.set(X, atom(unit("c_rep", 1), -X));
    if (!turn.has(Y)) turn.set(Y, or(inView.t[0], atom(unit("w", -1), Y)));
    return [rep.get(X), turn.get(Y)];
  };
  // the controller's requirement: Q's assumption, the two clauses and the drive's yaw bound
  const candidate = (X, Y) => contract(q.a, and(...clauses(X, Y), yawMax), N);

  return { N, T, at, system, perception, drive, siblings, q, U, clauses, candidate, X: steps(0.4, 1.2, 0.02), Y: steps(0.4, 1.4, 0.1) };
}

// Each expression's exact truth on every valuation, once, as bits: atoms
// through the kernel, connectives combined word by word from their children.
// Every value of the universe is finite, so every atom is valid and a
// negation is the complement.
export function evaluator(U) {
  const n = U.length, words = Math.ceil(n / 32);
  const tail = n % 32 ? (1 << (n % 32)) - 1 : -1; // the bits of the last word that stand for valuations
  const memo = new WeakMap();
  const tab = (e) => {
    let t = memo.get(e);
    if (t) return t;
    if (e.k === "not") {
      t = tab(e.c).map((x) => ~x);
      t[words - 1] &= tail;
    } else if (e.k === "and" || e.k === "or") {
      const parts = e.t.map(tab);
      t = parts[0].slice();
      for (const p of parts.slice(1)) for (let i = 0; i < words; i++) t[i] = e.k === "and" ? t[i] & p[i] : t[i] | p[i];
    } else {
      t = new Uint32Array(words);
      U.forEach((v, i) => { if (exact(e, v)) t[i >> 5] |= 1 << (i & 31); });
    }
    memo.set(e, t);
    return t;
  };
  tab.size = n;
  return tab;
}

export const has = (t, i) => (t[i >> 5] >>> (i & 31)) & 1;

// the indices of the set bits, in increasing order
const indices = (bits) => {
  const out = [];
  bits.forEach((x, w) => { for (let b = 0; x; b++, x >>>= 1) if (x & 1) out.push(32 * w + b); });
  return out;
};

// finiteRefines on the truth bits: the same saturations and the same two index lists
export function refines(tab, candidate, target) {
  const c = saturate(candidate), t = saturate(target);
  const ca = tab(c.a), cg = tab(c.g), ta = tab(t.a), tg = tab(t.g);
  const assumption = indices(ta.map((x, w) => x & ~ca[w])), guarantee = indices(cg.map((x, w) => x & ~tg[w]));
  return { refines: !assumption.length && !guarantee.length, size: tab.size, assumption, guarantee };
}

// Every requirement on the map with its two verdicts and one moment, the
// first in the universe on a tie. For an unsound one, the moment is the
// counterexample of soundness with the smallest true clearance among those at
// which the worker is not kept clear, or else the first counterexample. For a
// sound one, it is the moment at which the environment, every fixed component
// and the controller keep their contracts with the smallest true clearance.
export function cells(m, tab = evaluator(m.U)) {
  const gi = m.at("c_gap");
  const out = [];
  m.X.forEach((X, i) => m.Y.forEach((Y, j) => {
    const c = m.candidate(X, Y);
    const sound = refines(tab, compose(m.siblings, c), m.system);
    const strict = refines(tab, c, m.q);
    const cell = { i, j, X, Y, sound: sound.refines, strict: strict.refines, row: -1, breach: false };
    if (!sound.refines) {
      cell.breach = sound.guarantee.length > 0;
      cell.row = cell.breach ? sound.guarantee.reduce((a, r) => (m.U[r][gi] < m.U[a][gi] ? r : a)) : sound.assumption[0];
    } else {
      const ka = tab(c.a), kg = tab(c.g);
      for (let r = 0; r < m.U.length; r++) if (has(ka, r) && has(kg, r) && (cell.row < 0 || m.U[r][gi] < m.U[cell.row][gi])) cell.row = r;
    }
    out.push(cell);
  }));
  for (const c of out) c.tight = c.sound && !out.some((d) => d !== c && d.sound && d.X <= c.X && d.Y >= c.Y);
  return out;
}

// ------------------------------------------------------------------
// drawing

const MW = 330, MH = 216, PL = 40, PR = 322, PT = 22, PB = 182;
const ax = lin(0.35, 1.45, PL, PR); // fastest turn allowed, rad/s
const ay = lin(0.39, 1.21, PB, PT); // reported clearance demanded, m
const SW = 560, SH = 96, SY = 44;
const sx = lin(0, 1.3, 46, 540); // metres from the robot's body along the line
const wide = (t, size = 9.5) => t.length * size * 0.52;

export async function mount(root) {
  const [study, glossary] = await Promise.all([load("study.json", import.meta.url), load("glossary.json", import.meta.url)]);
  const m = model(study), T = m.T, N = m.N, at = m.at;
  const all = cells(m);
  const cell = (i, j) => all[i * m.Y.length + j];
  const iOf = (X) => m.X.findIndex((x) => Math.abs(x - X) < 1e-9), jOf = (Y) => m.Y.findIndex((y) => Math.abs(y - Y) < 1e-9);
  const booleans = new Set(study.variables.filter((v) => v[1] === "boolean").map((v) => v[0]));
  const says = (n) => glossary.signals[n].says;
  const req = T.clearance_m, eBound = T.person_error_m, wBound = T.perception_yaw_in_view_radps;

  const corner = all.find((c) => c.tight);
  const presets = [
    { text: "the dispatched requirement", at: corner },
    { text: "the mission alone", at: cell(iOf(req), jOf(T.plant_yaw_max_radps)) },
    { text: "stricter than needed", at: cell(iOf(1.0), jOf(0.5)) },
  ];
  let cur = presets[1].at;

  const hatch = uid("cb-requirement-map-hatch");
  const map = s("svg", { viewBox: `0 0 ${MW} ${MH}`, role: "group", style: "--rx-minw: 0px" });
  const scene = s("svg", { viewBox: `0 0 ${SW} ${SH}`, role: "img" });
  const verdict = h("div", { class: "cb-requirement-map-verdict" });
  const formula = h("div", { class: "cb-math cb-requirement-map-formula" });
  const readout = h("div", { class: "rx-readout" });
  const wrap = h("div", { class: "cb-requirement-map-scene" }, scene);
  const agree = all.filter((c) => c.sound === c.strict).length;
  const buttons = presets.map((p) => h("button", { class: "rx-btn", type: "button", text: p.text, onclick: () => { cur = p.at; draw(); } }));

  root.append(
    h("div", { class: "rx-split cb-requirement-map-top" },
      map,
      h("div", {}, verdict, formula, h("div", { class: "rx-controls" }, ...buttons))),
    wrap,
    readout,
    h("div", { class: "cb-requirement-map-count", text: `Each requirement is checked two ways: safe with the fixed components, and at least as strict as the quotient. The two verdicts agree on ${agree === all.length ? `all ${all.length}` : `${agree} of ${all.length}`}.` }));

  // ------------------------------------------------------------------
  // the map, drawn once from the computed verdicts

  const cx = (c) => ax(c.Y), cy = (c) => ay(c.X);
  const half = { x: (ax(1) - ax(0.9)) / 2, y: (ay(0.4) - ay(0.42)) / 2 };
  const plane = s("g", {});
  m.Y.forEach((Y, j) => {
    let start = 0;
    for (let i = 1; i <= m.X.length; i++) {
      if (i < m.X.length && cell(i, j).sound === cell(start, j).sound) continue;
      const top = cy(cell(i - 1, j)) - half.y, bottom = cy(cell(start, j)) + half.y;
      plane.append(s("rect", { x: ax(Y) - half.x, y: top, width: 2 * half.x, height: bottom - top, class: cell(start, j).sound ? "cb-q-tint" : "cb-shade" }));
      start = i;
    }
  });
  let edge = "";
  for (const c of all) {
    const right = c.j + 1 < m.Y.length && cell(c.i, c.j + 1), up = c.i + 1 < m.X.length && cell(c.i + 1, c.j);
    if (right && right.sound !== c.sound) edge += `M${cx(c) + half.x} ${cy(c) - half.y}V${cy(c) + half.y}`;
    if (up && up.sound !== c.sound) edge += `M${cx(c) - half.x} ${cy(c) - half.y}H${cx(c) + half.x}`;
  }
  const safe = all.filter((c) => c.sound);
  const label = (x, y, text, anchor = "start", cls = "rx-ink rx-small") => s("text", { x, y, "text-anchor": anchor, class: `${cls} cb-requirement-map-halo`, text });
  const mission = presets[1].at;
  plane.append(
    s("path", { d: edge, class: "rx-none cb-s-q", "stroke-width": 1.6 }),
    s("rect", { x: PL, y: PT, width: PR - PL, height: PB - PT, class: "rx-none rx-s-line", "stroke-width": 1 }),
    s("line", { x1: ax(T.plant_yaw_max_radps), y1: PT, x2: ax(T.plant_yaw_max_radps), y2: PB, class: "rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "3 3" }),
    s("circle", { cx: cx(mission), cy: cy(mission), r: 4.5, class: "cb-m" }),
    s("circle", { cx: cx(corner), cy: cy(corner), r: 4.5, class: "cb-q" }));

  // fixed labels on the plane, kept as boxes so that the handle's label can avoid them
  const fixed = [];
  const tag = (x, y, lines, anchor = "start", cls = "rx-ink rx-small", size = 9.5) => {
    const w = Math.max(...lines.map((l) => wide(l, size)));
    const x0 = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
    fixed.push({ x0: x0 - 2, x1: x0 + w + 2, y0: y - size, y1: y + 11 * (lines.length - 1) + 3 });
    lines.forEach((l, k) => plane.append(label(x, y + 11 * k, l, anchor, cls)));
  };
  const topLeft = safe.reduce((a, c) => (c.X > a.X || (c.X === a.X && c.Y < a.Y) ? c : a), safe[0]);
  if (topLeft) {
    tag(cx(topLeft) - half.x + 6, cy(topLeft) - half.y + 14, ["safe"], "start", "rx-ink rx-label", 11);
    tag(cx(topLeft) - half.x + 6, cy(topLeft) - half.y + 26, ["refines the quotient"], "start", "rx-mute rx-small");
  }
  tag(ax(T.plant_yaw_max_radps) + 4, PT + 12, ["the drive's limit"], "start", "rx-mute rx-small");
  tag(ax(1.25), ay(0.97), ["not safe"], "middle", "rx-ink rx-label", 11);
  tag(cx(mission) + 9, cy(mission) - 6, ["the mission alone"]);
  // under the corner, from the left edge of the plane, so that the cells just past it stay clear
  tag(PL + 5, cy(corner) + 13, ["the dispatched requirement:", "the most permissive", "safe requirement on the report"]);

  const axes = s("g", {});
  for (const v of [0.4, 0.6, 0.8, 1.0, 1.2]) axes.append(s("text", { x: PL - 5, y: ay(v) + 3, "text-anchor": "end", class: "rx-mute rx-small", text: fmt(v, 1) }));
  for (const v of [0.4, 0.6, 0.8, 1.0, 1.2, 1.4]) axes.append(s("text", { x: ax(v), y: PB + 12, "text-anchor": "middle", class: "rx-mute rx-small", text: fmt(v, 1) }));
  axes.append(
    s("text", { x: 2, y: 12, class: "rx-mute rx-small", text: "reported clearance the requirement demands (m)" }),
    s("text", { x: PR, y: PB + 28, "text-anchor": "end", class: "rx-mute rx-small", text: "fastest turn the requirement allows with a worker in view (rad/s)" }));

  // the reader picks a requirement by dragging anywhere on the plane
  const plot = s("rect", { x: PL, y: PT, width: PR - PL, height: PB - PT, class: "cb-requirement-map-plot" });
  const handle = s("g", { class: "cb-requirement-map-handle", tabindex: 0, role: "button" });
  map.append(plane, axes, plot, handle);

  const toPlane = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(map.getScreenCTM().inverse());
    const Y = lin(PL, PR, 0.35, 1.45)(p.x), X = lin(PB, PT, 0.39, 1.21)(p.y);
    return cell(clamp(Math.round((X - m.X[0]) / 0.02), 0, m.X.length - 1), clamp(Math.round((Y - m.Y[0]) / 0.1), 0, m.Y.length - 1));
  };
  const follow = (e) => { const c = toPlane(e); if (c !== cur) { cur = c; draw(); } };
  for (const el of [plot, handle]) {
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); handle.focus({ preventScroll: true }); follow(e); });
    el.addEventListener("pointermove", (e) => { if (el.hasPointerCapture(e.pointerId)) follow(e); });
  }
  handle.addEventListener("keydown", (e) => {
    const di = { ArrowUp: 1, ArrowDown: -1 }[e.key] ?? 0, dj = { ArrowRight: 1, ArrowLeft: -1 }[e.key] ?? 0;
    if (!di && !dj) return;
    e.preventDefault();
    const step = e.shiftKey ? 5 : 1;
    cur = cell(clamp(cur.i + di * step, 0, m.X.length - 1), clamp(cur.j + dj, 0, m.Y.length - 1));
    draw();
  });

  // the handle's label goes to the side where it overlaps the fixed labels least and stays on the plane
  function drawHandle() {
    const x = cx(cur), y = cy(cur);
    const name = "the controller's requirement", nums = `${fmt(cur.X)} m, ${fmt(cur.Y, 1)} rad/s`, w = wide(name);
    const spots = [[-12, -15, "end"], [12, -15, "start"], [-12, 21, "end"], [12, 21, "start"]];
    const box = ([dx, dy, a]) => ({ x0: a === "end" ? x + dx - w : x + dx, x1: a === "end" ? x + dx : x + dx + w, y0: y + dy - 9, y1: y + dy + 14 });
    const over = (b, f) => Math.max(0, Math.min(b.x1, f.x1) - Math.max(b.x0, f.x0)) * Math.max(0, Math.min(b.y1, f.y1) - Math.max(b.y0, f.y0));
    const cost = (sp) => {
      const b = box(sp);
      const out = Math.max(0, PL + 2 - b.x0) + Math.max(0, b.x1 - PR + 2) + Math.max(0, PT - b.y0) + Math.max(0, b.y1 - PB - 2);
      return 1e4 * out + fixed.reduce((a, f) => a + over(b, f), 0);
    };
    const [dx, dy, a] = spots.reduce((best, sp) => (cost(sp) < cost(best) ? sp : best));
    handle.replaceChildren(
      s("rect", { x: x - half.x, y: y - half.y, width: 2 * half.x, height: 2 * half.y, class: "rx-none rx-s-ink", "stroke-width": 1 }),
      s("circle", { cx: x, cy: y, r: 8, class: "rx-none rx-s-ink cb-requirement-map-ring", "stroke-width": 1.6 }),
      s("circle", { cx: x, cy: y, r: 12, class: "cb-requirement-map-hit" }),
      label(x + dx, y + dy, name, a),
      label(x + dx, y + dy + 11, nums, a, "rx-mute rx-small"));
    handle.setAttribute("aria-label", `The controller's requirement: a reported clearance of at least ${fmt(cur.X)} m, and at most ${fmt(cur.Y, 1)} rad/s with a worker in view. Arrow keys move it.`);
  }

  // ------------------------------------------------------------------
  // one moment on the line from the robot to the worker

  function drawScene(r) {
    const v = m.U[r];
    const w = v[at("w")], c = v[at("c_rep")], d = v[at("d_r")], k = v[at("k_ext")], truth = v[at("c_gap")];
    const e = r6(c - v[at("c_stamp")]);
    const inside = !exact(m.system.g, v), contact = truth <= 0, near = Math.abs(truth - req) < 1e-6;
    const rel = inside ? `${fmt(req - truth)} m inside the required ${fmt(req)} m` : near ? `at the required ${fmt(req)} m` : `${fmt(truth - req)} m outside the required ${fmt(req)} m`;
    const text = contact ? `contact with the worker, inside the required ${fmt(req)} m` : `the worker is ${fmt(truth)} m away, ${rel}`;
    const tw = Math.max(truth, 0); // at contact the worker is drawn at the robot's body
    const tx = clamp(sx(tw), sx(0) + 14 + wide(text, 11) / 2, SW - 4 - wide(text, 11) / 2); // clear of the turn arrow

    // what the report's error, the robot's movement and the worker's closing take away, outward from the worker
    const parts = [
      { name: "worker's closing", v: k, cls: "cb-a-tint cb-s-a", tip: says("k_ext") },
      { name: "robot's movement", v: d, cls: "cb-g-tint cb-s-g", tip: says("d_r") },
      { name: "report's error", v: e, cls: "cb-g-tint cb-s-g", tip: glossary.clauses.person_error },
    ];
    let a0 = truth;
    for (const p of parts) { p.a = a0; p.b = r6(a0 + p.v); a0 = p.b; }
    const marks = [...parts.map((p) => ({ name: p.name, val: `${fmt(p.v)} m`, at: (sx(Math.max(p.a, 0)) + sx(Math.max(p.b, 0))) / 2, y: SY + 13 })), { name: "the report", val: `${fmt(c)} m`, at: sx(c), y: SY + 5 }];
    const span = marks.map((g) => Math.max(wide(g.name), wide(g.val)) + 12);
    const pos = marks.map((g) => g.at);
    pos[0] = Math.max(pos[0], 50 + span[0] / 2);
    for (let i = 1; i < pos.length; i++) pos[i] = Math.max(pos[i], pos[i - 1] + (span[i - 1] + span[i]) / 2);
    pos[pos.length - 1] = Math.min(pos[pos.length - 1], SW - 2 - span[pos.length - 1] / 2);
    for (let i = pos.length - 2; i >= 0; i--) pos[i] = Math.min(pos[i], pos[i + 1] - (span[i] + span[i + 1]) / 2);

    scene.replaceChildren(
      s("defs", {}, s("pattern", { id: hatch, width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
        s("line", { x1: 0, y1: 0, x2: 0, y2: 5, class: "rx-s-ink", "stroke-width": 1.2 }))),
      s("circle", { cx: sx(0) - 12, cy: SY, r: 12, class: "cb-shade rx-s-ink", "stroke-width": 1 }, s("title", { text: "the robot" })),
      s("text", { x: sx(0) - 12, y: SY + 26, "text-anchor": "middle", class: "rx-mute rx-small", text: "robot" }),
      // a turn of the robot, drawn when the controller commands one
      w > 0 ? s("path", { d: `M${sx(0) - 24} 30A17 17 0 0 1 ${sx(0)} 30m-5 -1.5l5 1.5l-1 -5`, class: "rx-none rx-s-ink", "stroke-width": 1.1 }) : null,
      inside ? s("rect", { x: sx(tw), y: SY - 6, width: sx(req) - sx(tw), height: 12, fill: `url(#${hatch})` }) : null,
      inside ? s("rect", { x: sx(tw), y: SY - 6, width: sx(req) - sx(tw), height: 12, class: "cb-s-x" }) : null,
      s("line", { x1: sx(0), y1: SY, x2: sx(tw), y2: SY, class: "rx-s-ink", "stroke-width": 1.6 }),
      s("line", { x1: sx(tw), y1: SY, x2: sx(c), y2: SY, class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "2 2" }),
      s("line", { x1: sx(req), y1: SY - 12, x2: sx(req), y2: SY + 6, class: "rx-s-ink", "stroke-width": 1.2, "stroke-dasharray": "3 2" }),
      ...parts.filter((p) => p.v > 0 && p.b > 0).map((p) => s("rect", { x: sx(Math.max(p.a, 0)), y: SY + 5, width: sx(p.b) - sx(Math.max(p.a, 0)), height: 8, class: p.cls, "stroke-width": 1 }, s("title", { text: p.tip }))),
      s("circle", { cx: sx(c), cy: SY, r: 3.5, class: "rx-surface rx-s-ink", "stroke-width": 1.2 }, s("title", { text: says("c_rep") })),
      s("circle", { cx: sx(tw), cy: SY, r: 3, class: "rx-ink" }, s("title", { text: says("c_true") })),
      s("line", { x1: sx(tw), y1: 27, x2: sx(tw), y2: SY - 6, class: "rx-s-mute", "stroke-width": 0.8 }),
      s("text", { x: tx, y: 21, "text-anchor": "middle", class: "rx-ink rx-label", text }));
    marks.forEach((g, i) => scene.append(
      s("line", { x1: pos[i], y1: SY + 30, x2: g.at, y2: g.y, class: "rx-s-mute", "stroke-width": 0.8 }),
      s("text", { x: pos[i], y: SY + 40, "text-anchor": "middle", class: "rx-ink rx-small", text: g.name }),
      s("text", { x: pos[i], y: SY + 51, "text-anchor": "middle", class: "rx-mute rx-small", text: g.val })));

    scene.setAttribute("aria-label", `One moment at the tick: the controller turns at ${fmt(w, 1)} rad/s with a worker in view; ${says("c_rep")}, ${fmt(c)} m; the report's error ${fmt(e)} m; ${says("d_r")}, ${fmt(d)} m; ${says("k_ext")}, ${fmt(k)} m; ${says("c_true")}, ${contact ? "none: the robot is in contact with the worker" : `${fmt(truth)} m`}, against the required ${fmt(req)} m.`);
    readout.textContent = w > wBound
      ? `At ${fmt(w, 1)} rad/s perception's promise is off: its report can be wrong by over ${fmt(eBound)} m.`
      : `${w > 0 ? `At ${fmt(w, 1)} rad/s` : "Not turning,"} perception keeps its promise: its report is off by at most ${fmt(eBound)} m.`;
    // where the line scrolls on a phone, the report and the worker stay in sight
    wrap.scrollLeft = Math.max(0, ((sx(c) + 60) / SW) * scene.clientWidth - wrap.clientWidth);
    return { w, truth, contact };
  }

  function draw() {
    drawHandle();
    const { w, truth, contact } = drawScene(cur.row);
    verdict.textContent = cur.tight ? "Safe, and no requirement on the report is more permissive."
      : cur.sound ? "Safe, and stricter than needed: it refuses designs the dispatched requirement admits."
      : cur.breach ? `Not safe: there is a moment at which every component keeps its contract and ${contact ? "the robot is in contact with the worker" : `the worker is ${fmt(truth)} m away`}.`
      : `Not safe: it allows ${fmt(w, 1)} rad/s with a worker in view, where perception's promise is off.`;
    setMath(formula, texParts(and(...m.clauses(cur.X, cur.Y)), N, { booleans }));
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(presets[k].at === cur)));
    map.setAttribute("aria-label", `Requirements for the controller by the reported clearance they demand, ${fmt(m.X[0])} to ${fmt(m.X[m.X.length - 1])} m, and the fastest turn they allow with a worker in view, ${fmt(m.Y[0], 1)} to ${fmt(m.Y[m.Y.length - 1], 1)} rad/s. ${safe.length} of ${all.length} are safe, each exactly when it refines the quotient; the dispatched requirement, the most permissive safe requirement on the report, sits at the corner of the safe ones, ${fmt(corner.X)} m and ${fmt(corner.Y, 1)} rad/s. The controller's requirement is at ${fmt(cur.X)} m and ${fmt(cur.Y, 1)} rad/s: ${cur.sound ? "safe" : "not safe"}.`);
  }

  draw();
}
