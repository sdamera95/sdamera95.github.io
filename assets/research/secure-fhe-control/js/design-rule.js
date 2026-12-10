// Algorithm 1 of the co-design paper on its recorded menu. The rule tries the
// library's configurations in the order of the control period they allow and
// returns the first whose constraints close: the specification bounds the
// refresh interval, the interval needs levels, the levels a ring dimension, the
// ring a period, and the period sets the plant's error, which must fit the
// specification again.

import { h, s, load, fmt, lin, path, reducedMotion } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

// ------------------------------------------------------------------
// the rule

// The guarantee's failure probability, co-design paper, Closed-Loop Guarantee: the key event, one refresh
// every Tmax cycles, the cycles, and the two tails of the flooding.
const failure = (r) => 1e-9 + Math.ceil(r.K / r.Tmax) * r.etaref + r.K * 1e-9 + 2e-6;

// a graph's menu as objects, in the rule's order
export function menu(data, graph) {
  return data.menus.find((m) => m.graph === graph).rows.map((row) => {
    const r = Object.fromEntries(data.cols.map((c, j) => [c, row[j]]));
    return { ...r, eta: failure(r) };
  });
}

// the constraint that refuses an entry, or null when the cycle closes
export const refusal = (r, tol, target) => (r.tol === null || r.tol > tol ? "tolerance" : r.eta > target ? "probability" : null);

// the index of the entry returned, -1 when none is feasible
export const rule = (rows, tol, target) => rows.findIndex((r) => !refusal(r, tol, target));

// ------------------------------------------------------------------
// the cycle of constraints, around the fleet's graph

const M = 16;
const ring = (k) => (i, j) => Math.min(j - i, M - j + i) <= k;
const GRAPHS = {
  ring: ring(1),
  "2-nearest ring": ring(2),
  "4-nearest ring": ring(4),
  torus: (i, j) => { // four rows of four, periodic
    const dr = (j >> 2) - (i >> 2), dc = Math.abs((j % 4) - (i % 4));
    return (dr === 0 && dc % 2 === 1) || (dc === 0 && dr % 2 === 1);
  },
  hypercube: (i, j) => Number.isInteger(Math.log2(i ^ j)),
  complete: () => true,
};

const CW = 300, CH = 280, BW = 95, BH = 42, SW = 172; // the drawing, a station, the wider specification
// centre of each station, clockwise from the specification
const AT = { spec: [150, 22], T: [251, 86], L: [251, 188], N: [150, 256], h: [49, 188], plant: [49, 86] };
const HUE = { T: "r", L: "c", N: "c", h: "p", plant: "p" };

const place = (i) => { const a = (2 * Math.PI * i) / M - Math.PI / 2; return [150 + 38 * Math.cos(a), 139 + 38 * Math.sin(a)]; };

const arrow = (d, tip, turn) => s("g", {},
  s("path", { d, class: "rx-none rx-s-ink", "stroke-width": 1.6 }),
  s("path", { d: "M-6 -4 L0 0 L-6 4", transform: `translate(${tip}) rotate(${turn})`, class: "rx-none rx-s-ink", "stroke-width": 1.6 }));

// ------------------------------------------------------------------
// the figure

const PW = 320, PH = 280, X0 = 28, X1 = 312, Y0 = 52, Y1 = 244;
const NEVER = 30; // height of the row of entries that need an infinite tolerance
const STEP_MS = 30;

export async function mount(root) {
  const data = await load("menu.json", import.meta.url);
  const px = lin(20, 170, X0, X1), py = lin(45, 62, Y1, Y0), spot = (r) => [px(r.h), r.tol === null ? NEVER : py(r.tol)];
  let graph = "ring", tol = 50, target = 0.005, rows, found, result, timer = null;

  // the cycle
  const edges = s("path", { class: "rx-none rx-s-mute", "stroke-width": 0.8 });
  const closed = arrow("M49 65 V36 Q49 22 62 22", "63 22", 0);
  const open = s("g", {}, s("path", { d: "M49 65 V48", class: "rx-none rx-s-ink", "stroke-width": 1.6 }), s("path", { d: "M44 20 l10 10 m0 -10 l-10 10", class: "fc-s-x" }));
  const box = ([x, y], w, cls, more) => s("rect", { x: x - w / 2, y: y - BH / 2, width: w, height: BH, rx: 6, class: cls, "stroke-width": 1.4, ...more });
  const cycle = s("svg", { viewBox: `0 0 ${CW} ${CH}`, role: "img", style: "--rx-minw: 0" },
    edges, Array.from({ length: M }, (_, i) => place(i)).map(([cx, cy]) => s("circle", { cx, cy, r: 3.2, class: "fc-p" })),
    arrow("M236 22 Q251 22 251 36 V63", "251 64", 90), arrow("M251 107 V165", "251 166", 90), arrow("M251 209 V234 Q251 256 229 256 H200", "199 256", 180),
    arrow("M102 256 H71 Q49 256 49 234 V212", "49 211", -90), arrow("M49 167 V109", "49 108", -90), closed, open,
    box(AT.spec, SW, "rx-surface rx-s-ink", { "stroke-dasharray": "4 3" }),
    Object.keys(HUE).map((k) => box(AT[k], BW, `fc-${HUE[k]}-tint fc-s-${HUE[k]}`)));

  const value = {};
  const slot = (k) => (value[k] = h("span"));
  // the menu's scales, all typeset once and one visible at a time
  const scales = Object.fromEntries([52, 54, 56, 58, 59].map((b) => [b, math(`\\Delta=2^{${b}}`)]));
  const station = (k, ...lines) => h("div", { class: `fc-design-rule-st fc-design-rule-${k}`, style: `left: ${(100 * AT[k][0]) / CW}%; top: ${(100 * AT[k][1]) / CH}%` }, lines.map((l) => h("div", {}, l)));
  const stations = [
    station("spec", ["error ", math("\\rho_{\\mathrm{ex}}+r^\\star_{\\mathrm{pos}}"), " = ", slot("error")], ["failure ", math("\\eta"), " = ", slot("eta")]),
    station("T", [math("T"), " = ", slot("T")], ["cycles per refresh"]),
    station("L", [math("L"), " = ", slot("L")], ["levels at ", h("span", { class: "fc-design-rule-scales" }, Object.values(scales))]),
    station("N", [math("N"), " = ", slot("N")], ["ring dimension"]),
    station("h", [math("h"), " = ", slot("h")], ["control period"]),
    station("plant", [math("\\rho_{\\mathrm{ex}}"), " = ", slot("rhoex")], ["held error"])];

  // the menu
  const text = (x, y, str, more) => s("text", { x, y, class: "rx-mute rx-small", text: str, ...more });
  const marks = s("g"), returned = text(0, 0, "returned", { class: "rx-ink rx-label fc-design-rule-halo", "text-anchor": "middle" });
  const cursor = s("circle", { r: 8, class: "rx-none rx-s-ink", "stroke-width": 1.2 });
  const limit = s("g", {},
    s("line", { x1: X0, x2: X1, y1: 0, y2: 0, class: "rx-s-ink", "stroke-width": 1.5, "stroke-dasharray": "5 4" }),
    text(px(88), -5, "tolerance", { class: "rx-ink rx-label" }));
  const plot = s("svg", { viewBox: `0 0 ${PW} ${PH}`, role: "img", style: "--rx-minw: 0" },
    s("rect", { width: PW, height: PH, class: "rx-none", "pointer-events": "all" }),
    text(X0, 11, "tolerance each configuration needs, in metres", { class: "rx-ink rx-label" }),
    [45, 50, 55, 60].map((v) => [
      s("line", { x1: X0, x2: X1, y1: py(v), y2: py(v), class: "rx-s-line", "stroke-width": v > 45 ? 0.6 : 1 }),
      text(X0 - 6, py(v) + 3.5, v, { "text-anchor": "end" })]).flat(),
    text(X0 - 6, NEVER + 4, "∞", { "text-anchor": "end", class: "rx-mute rx-label" }),
    [30, 60, 90, 120, 150].map((v) => text(px(v), Y1 + 14, v, { "text-anchor": "middle" })),
    text((X0 + X1) / 2, Y1 + 30, "control period it allows, in seconds", { class: "rx-ink rx-label", "text-anchor": "middle" }),
    limit, marks, cursor, returned);

  const pick = (label, opts, v, on) => h("label", {}, label, h("select", { onchange: (e) => { on(e.target.value); solve(true); } },
    opts.map((o) => h("option", { value: o, text: o, selected: o === v }))));
  const slider = h("input", { type: "range", min: 45, max: 60, step: 1, value: tol, style: "width: 7rem" });
  slider.addEventListener("input", () => { tol = Number(slider.value); solve(false); });
  slider.addEventListener("change", () => solve(true));
  const tolText = h("output"), account = h("p", { class: "rx-account" });
  root.append(
    h("div", { class: "rx-split", style: "--rx-left: 300fr; --rx-right: 320fr" },
      h("div", { class: "fc-design-rule-cycle" }, cycle, stations), plot),
    h("div", { class: "rx-key" },
      h("span", { class: "kc", text: "cryptosystem" }), h("span", { class: "kr", text: "refresh" }), h("span", { class: "kp", text: "plant" }),
      h("span", { class: "fc-design-rule-kt", text: "error too large" }), h("span", { class: "fc-design-rule-kf", text: "fails too often" })),
    h("div", { class: "rx-controls" },
      pick("Graph", Object.keys(GRAPHS), graph, (v) => { graph = v; }),
      h("label", {}, "Tolerance", slider, tolText),
      pick(["Failure ", math("\\eta^\\ast")], ["0.003", "0.005", "0.01", "0.02"], "0.005", (v) => { target = Number(v); }),
      h("button", { class: "rx-btn", type: "button", text: "Run", "aria-label": "Run the rule again", onclick: () => solve(true) })),
    account);

  // entry i in the cycle, with the entries up to last tried
  function show(i, last) {
    const r = rows[i], no = refusal(r, tol, target), over = r.tol === null || r.tol > tol, eta = Math.min(1, r.eta);
    value.error.textContent = `${r.tol === null ? "∞" : fmt(r.tol, 1)} ${over ? ">" : "≤"} ${tol} m`;
    value.eta.textContent = `${Number(eta.toPrecision(eta < 1e-4 ? 1 : 2))} ${r.eta > target ? ">" : "≤"} ${target}`;
    value.T.textContent = r.Tmax;
    value.L.textContent = r.L;
    for (const b in scales) scales[b].style.visibility = Number(b) === r.bits ? "" : "hidden";
    value.N.textContent = r.N.toLocaleString("en-US");
    value.h.textContent = `${r.h} s`;
    value.rhoex.textContent = `${fmt(r.rhoex, 1)} m`;
    closed.style.display = no ? "none" : "";
    open.style.display = no ? "" : "none";
    const [x, y] = spot(r);
    cursor.setAttribute("cx", x);
    cursor.setAttribute("cy", y);
    marks.replaceChildren(...rows.map((e, j) => {
      const [cx, cy] = spot(e), why = refusal(e, tol, target);
      if (j > last) return s("circle", { cx, cy, r: 1.6, class: "rx-mute", opacity: 0.5 });
      return s("circle", { cx, cy, r: why ? 3.4 : 5, class: why ? `rx-none fc-s-${why === "tolerance" ? "p" : "r"}` : "rx-ink", "stroke-width": 1.4 });
    }));
  }

  // the rule's answer, or the entry that comes closest with the least tolerance that would admit one
  function answer() {
    const r = rows[result], name = `the ${graph}${graph === "complete" ? " graph" : ""}`;
    show(result, found < 0 ? rows.length : found);
    returned.style.display = found < 0 ? "none" : "";
    returned.setAttribute("x", spot(r)[0]);
    returned.setAttribute("y", spot(r)[1] + 20);
    let need = tol;
    while (rule(rows, need, target) < 0) need++;
    account.textContent = found < 0
      ? `No configuration closes the cycle: at this failure probability ${name} needs ${need} m.`
      : `For ${name} the rule returns ${r.L} levels, a refresh every ${r.Tmax > 1 ? `${r.Tmax} cycles` : "cycle"} and a period of ${r.h} s.`;
    cycle.setAttribute("aria-label", `The cycle of constraints for ${name}: ${r.Tmax} cycles per refresh, ${r.L} levels at a scale of ${r.bits} bits, ring dimension ${r.N}, control period ${r.h} s, held error ${fmt(r.rhoex, 1)} m, error and radius ${fmt(r.tol, 1)} m against a tolerance of ${tol} m. The cycle ${found < 0 ? "stays open" : "closes"}.`);
    plot.setAttribute("aria-label", `The ${rows.length} configurations of the menu by control period and by the tolerance each needs. ${account.textContent}`);
  }

  function solve(play) {
    clearInterval(timer);
    timer = null;
    rows = menu(data, graph);
    found = rule(rows, tol, target);
    result = found;
    if (found < 0) rows.forEach((r, i) => { if (r.tol !== null && r.eta <= target && (result < 0 || r.tol < rows[result].tol)) result = i; });
    tolText.textContent = `${tol} m`;
    limit.setAttribute("transform", `translate(0 ${py(tol)})`);
    let d = "";
    for (let i = 0; i < M; i++) for (let j = i + 1; j < M; j++) if (GRAPHS[graph](i, j)) d += path([place(i), place(j)]);
    edges.setAttribute("d", d);
    if (!play || reducedMotion()) return answer();
    let i = 0;
    const last = found < 0 ? rows.length : found;
    returned.style.display = "none";
    timer = setInterval(() => {
      if (i === last) { clearInterval(timer); timer = null; return answer(); }
      account.textContent = `Configuration ${i + 1} of ${rows.length}, with a period of ${rows[i].h} s.`;
      show(i, i++);
    }, STEP_MS);
  }

  // pointing at an entry puts it in the cycle
  plot.addEventListener("pointermove", (e) => {
    if (timer) return;
    const b = plot.getBoundingClientRect(), k = PW / b.width, last = found < 0 ? rows.length : found;
    const gap = rows.slice(0, last + 1).map((r) => Math.hypot(spot(r)[0] - (e.clientX - b.left) * k, spot(r)[1] - (e.clientY - b.top) * k));
    const near = Math.min(...gap);
    show(near < 14 ? gap.indexOf(near) : result, last);
  });
  plot.addEventListener("pointerleave", () => { if (!timer) answer(); });
  solve(false);
}
