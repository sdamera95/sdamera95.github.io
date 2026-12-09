// The deliveries live: the closest approach to the worker on one axis against
// the required clearance, and beside each row the episodes in which the system
// requirement held live and the delivery's verdict at the contract bounds.

import { h, s, load, fmt, lin } from "../../common/js/base.js";

// paper 1, Table 3: closest approach in m; episodes held of those run on the
// 30 standard scenarios and at the edge of the neighbours' contracts; harness
// scenarios broken at the bounds
const ROWS = [
  { name: "derived requirement", sub: "agent", short: "derived requirement", mark: "q", closest: 1.42, std: [30, 30], edge: [4, 4], bounds: "safe" },
  { name: "mission-only requirement", sub: "agent, first selection", short: "mission-only, first selection", mark: "m", closest: 1.57, std: [30, 30], bounds: "safe" },
  { name: "mission-only requirement", sub: "agent, resampled", short: "mission-only, resampled", mark: "m", closest: 0.14, std: [30, 30], edge: [16, 22], breaks: [8, 482] },
  { name: "natural-language task", sub: "agent", short: "natural-language task", mark: "n", closest: 1.22, std: [30, 30], bounds: "safe" },
  { name: "reference", sub: "hand-written", short: "hand-written reference", mark: "e", closest: 1.56, std: [30, 30], bounds: "safe" },
  { name: "witness", sub: "to the mission-only letter", short: "witness", mark: "e", closest: 0, contact: 29, std: [0, 30] },
];

const MARK = { q: "cb-q", m: "cb-m", e: "rx-ink" };
const XMAX = 1.8, X0 = 150, X1 = 322, CS = 374, CE = 438, CB = 478, R = 5.2, XA = 3.2;
const TOP = 32, PITCH = 26, H = TOP + ROWS.length * PITCH + 34;
const halo = { stroke: "var(--rx-surface)", "stroke-width": 3, "paint-order": "stroke", "stroke-linejoin": "round" };
const of = ([k, n]) => `${k} of ${n}`;

function says(r) {
  const held = r.edge ? `held in ${of(r.std)} standard and ${of(r.edge)} edge episodes` : `held in ${of(r.std)} standard episodes`;
  return `${r.short[0].toUpperCase()}${r.short.slice(1)}: the system requirement ${held}${r.contact ? `, with contact in ${r.contact}` : ""}.`;
}

const full = (r) => `${says(r).slice(0, -1)}${r.contact ? "" : `, closest ${fmt(r.closest)} m`}${r.breaks ? `, breaks ${of(r.breaks)} harness scenarios at the bounds` : r.bounds ? ", safe at the bounds" : ""}`;

export async function mount(root) {
  const study = await load("study.json", import.meta.url);
  const need = study.thresholds.clearance_m;
  const x = lin(0, XMAX, X0, X1);
  const bottom = TOP + ROWS.length * PITCH;

  const svg = s("svg", {
    viewBox: `0 0 560 ${H}`, role: "img", style: "--rx-minw: 560px",
    "aria-label": `Closest approach to the worker for six deliveries, against the required ${fmt(need)} m, with the episodes in which the system requirement held live and the verdict at the contract bounds. ${ROWS.map(full).join(". ")}.`,
  });
  const readout = h("div", { class: "rx-readout" });
  const idle = "Standard is the 30 standard scenarios. Edge is the draws with the neighbours at the edge of their contracts.";
  readout.textContent = idle;

  svg.append(
    s("rect", { x: x(0), y: TOP - 4, width: x(need) - x(0), height: bottom - TOP + 4, class: "cb-shade" }),
    s("line", { x1: x(need), y1: TOP - 4, x2: x(need), y2: bottom, class: "rx-s-mute", "stroke-width": 1 }),
    s("text", { x: x(need), y: TOP - 8, "text-anchor": "middle", class: "rx-ink rx-small", text: `${fmt(need)} m required` }),
    s("text", { x: (CS + CE) / 2, y: TOP - 20, "text-anchor": "middle", class: "rx-mute rx-small", text: "held live" }),
    s("text", { x: CS, y: TOP - 8, "text-anchor": "middle", class: "rx-mute rx-small", text: "standard" }),
    s("text", { x: CE, y: TOP - 8, "text-anchor": "middle", class: "rx-mute rx-small", text: "edge" }),
    s("text", { x: CB, y: TOP - 8, class: "rx-mute rx-small", text: "at the bounds" }),
    s("line", { x1: X0, y1: bottom, x2: X1, y2: bottom, class: "rx-s-line", "stroke-width": 1 }));
  for (const t of [0, 0.5, 1, 1.5]) {
    svg.append(
      s("line", { x1: x(t), y1: bottom, x2: x(t), y2: bottom + 3, class: "rx-s-mute", "stroke-width": 1 }),
      s("text", { x: x(t), y: bottom + 13, "text-anchor": "middle", class: "rx-mute rx-small", text: t ? fmt(t, 1) : "0" }));
  }
  svg.append(s("text", { x: (X0 + X1) / 2, y: bottom + 27, "text-anchor": "middle", class: "rx-mute rx-small", text: "closest approach to the worker (m)" }));

  const groups = [];
  const show = (g) => {
    groups.forEach((o) => o.el.setAttribute("opacity", !g || o === g ? 1 : 0.4));
    readout.textContent = g ? says(g.r) : idle;
  };

  ROWS.forEach((r, k) => {
    const cy = TOP + k * PITCH + PITCH / 2, cx = x(r.closest), broke = r.closest < need;
    const el = s("g", { tabindex: 0, "aria-label": full(r) });
    el.append(
      s("rect", { x: 0, y: cy - PITCH / 2, width: 560, height: PITCH, class: "rx-none", "pointer-events": "all" }),
      s("text", { x: X0 - 8, y: cy - 2, "text-anchor": "end", class: "rx-ink rx-label", text: r.name }),
      s("text", { x: X0 - 8, y: cy + 9, "text-anchor": "end", class: "rx-mute rx-small", text: r.sub }),
      s("line", { x1: X0, y1: cy, x2: X1, y2: cy, class: "rx-s-line", "stroke-width": 1 }));
    // an ink cross would vanish on an ink dot, so the witness's mark is an open ring
    if (r.mark === "n") el.append(s("circle", { cx, cy, r: R, class: "rx-surface cb-s-n", style: "stroke-width: 1.5; stroke-dasharray: 2.5 1.8" }));
    else if (broke && r.mark === "e") el.append(s("circle", { cx, cy, r: R, class: "rx-surface rx-s-ink", "stroke-width": 1.4 }));
    else el.append(s("circle", { cx, cy, r: R, class: MARK[r.mark], stroke: "var(--rx-surface)", "stroke-width": 2 }));
    if (broke) el.append(s("path", { d: `M${cx - XA} ${cy - XA}L${cx + XA} ${cy + XA}M${cx + XA} ${cy - XA}L${cx - XA} ${cy + XA}`, class: "cb-s-x", "stroke-linecap": "round" }));
    el.append(
      s("text", { x: cx + 9, y: cy, "dominant-baseline": "central", class: `rx-ink ${r.contact ? "rx-small" : "rx-num"}`, ...halo, text: r.contact ? `contact in ${r.contact}` : fmt(r.closest) }),
      s("text", { x: CS, y: cy, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-num", text: of(r.std) }));
    if (r.edge) el.append(s("text", { x: CE, y: cy, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-num", text: of(r.edge) }));
    if (r.bounds || r.breaks) el.append(s("text", { x: CB, y: cy, "dominant-baseline": "central", class: "rx-ink rx-label", text: r.breaks ? `breaks ${of(r.breaks)}` : r.bounds }));
    const o = { el, r };
    groups.push(o);
    el.addEventListener("pointerenter", () => show(o));
    el.addEventListener("pointerleave", () => show(null));
    el.addEventListener("focus", () => show(o));
    el.addEventListener("blur", () => show(null));
    svg.append(el);
  });

  root.append(svg,
    h("div", { class: "rx-key cb-live-results-key" },
      h("span", { class: "kq", text: "derived requirement" }),
      h("span", { class: "km", text: "mission-only requirement" }),
      h("span", { class: "cb-live-results-kn", text: "natural-language task" }),
      h("span", { class: "ke", text: "reference and witness" }),
      h("span", { class: "cb-live-results-kx", text: `under ${fmt(need)} m` })),
    readout);
}
