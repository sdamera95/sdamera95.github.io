// Specification S06 of the R-DTLGN paper (CDC 2026), replayed from the saved
// experiment: per-step verdicts on test trajectory 20 (top) and the
// progressive-dropout aggregates over the test set (bottom), as in Fig. 3.
// The hardened circuits themselves were not saved, so nothing here is re-run:
// every verdict and rate is read from the exported arrays.
//
// data/dropout-replay.json is exported by script from
// manuscripts/dp-dtlgn/R-DTLGN/notebooks/data/ and checked back against it:
//   prototype_s08_results.npz, row 20 of test_gt (the CtQ label),
//     ctq_nm03_hard_rec, qtc_nm03_hard_rec, rnn_verd: the arrays that
//     R-DTLGN/notebooks/cdc-rdtlgn/final/09_final_viz.ipynb cell 4 plots
//   prototype_s08_dropout.npz: drop_labels and {ctq,qtc,rnn}_{pres,abst}
//   pointmaze_finals_dataset.npz, row 632 (test row 20): predicates, 3 decimals
// Package spec S08 is S06 of the paper (CR/sections/4-results.tex:110;
// R-DTLGN/r_dtlgn/applications/stl/operators.py:48-71).
// How the rates were measured (05_prototype_s15.ipynb cell 10): a dropped
// predicate is set to 0 at every step; preservation is the share of steps with
// (full verdict) x (dropped verdict) >= 0; abstention is the share with verdict
// 0; at 0 dropped, preservation is set to 1 without being measured.
// Inputs are rounded at +-1/3 (d.threshold, saved as TERNARY_THRESH in the
// results file; R-DTLGN/r_dtlgn/core/constants.py:7), as the monitors read them.

import { h, s, cell, word, fmt } from "./core.js";

const DATA = new URL("../data/dropout-replay.json", import.meta.url);

const NAMES = {
  at_goal: ["at goal", "g"],
  safe: ["safe", "s"],
  moving: ["moving", "m"],
  heading: ["heading", "h"],
  progress: ["approach rate", "p"],
};

const MONITORS = [
  ["ctq", "CtQ circuit"],
  ["qtc", "QtC circuit"],
  ["rnn", "RNN"],
];
const DODGE = { ctq: -8, qtc: 0, rnn: 8 }; // keeps coinciding markers visible

function marker(m, x, y, { hollow = false } = {}) {
  const look = hollow
    ? { class: `rx-surface rx-s-${m}`, "stroke-width": 1.5 }
    : { class: `rx-${m}`, stroke: "var(--rx-surface)", "stroke-width": 4, "paint-order": "stroke" };
  if (m === "ctq") return s("circle", { cx: x, cy: y, r: 4.5, ...look });
  if (m === "qtc") return s("rect", { x: x - 4.25, y: y - 4.25, width: 8.5, height: 8.5, ...look });
  return s("path", { d: `M${x} ${y - 5.5} L${x + 5.2} ${y + 3.6} L${x - 5.2} ${y + 3.6} Z`, ...look });
}

const pct = (v) => `${fmt(v * 100, 1)}%`;

function predLabel(x, y, key) {
  const [name, sub] = NAMES[key];
  return s("text", { x, y, "dominant-baseline": "central", class: "rx-ink rx-label" },
    `${name} `, s("tspan", { class: "rx-mute", text: "μ" }), s("tspan", { class: "rx-mute rx-small", dy: 3, text: sub }));
}

export function mount(root) {
  fetch(DATA)
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${DATA}`);
      return r.json();
    })
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, d) {
  const order = d.dropout.order;
  const tern = (x) => (x > d.threshold ? 1 : x < -d.threshold ? -1 : 0);

  // ------------------------------------------------------------------
  // top: trajectory 20, all five predicates present

  const X0 = 118, P = 18, SZ = 16;
  const cx = (t) => X0 + t * P;
  const trace = s("svg", { viewBox: "0 0 560 213", role: "img" });
  trace.append(
    s("text", { x: 0, y: 11, class: "rx-ink rx-head", text: `S06, test trajectory ${d.trajectory}, all five predicates present` }),
    s("text", { x: 0, y: 27, class: "rx-mute rx-small", text: "inputs, rounded at ±1/3" }),
    s("text", { x: cx(19) + SZ + 8, y: 27, class: "rx-mute rx-small", text: "step" })
  );
  for (let t = 0; t < 20; t++) {
    trace.append(s("text", { x: cx(t) + SZ / 2, y: 27, "text-anchor": "middle", class: "rx-mute rx-small", text: t }));
  }
  order.forEach((key, i) => {
    const y = 32 + i * P;
    trace.append(predLabel(0, y + SZ / 2, key));
    d.predicates[key].forEach((x, t) => {
      const v = tern(x);
      trace.append(s("g", {}, cell(cx(t), y, SZ, v), s("title", { text: `${NAMES[key][0]}, step ${t}: ${fmt(x, 2)}, rounded to ${word(v)}` })));
    });
  });

  const counts = {};
  trace.append(
    s("text", { x: 0, y: 135, class: "rx-mute rx-small", text: "verdicts" }),
    s("text", { x: 558, y: 135, "text-anchor": "end", class: "rx-mute rx-small", text: "equal to label" })
  );
  const row = (y, name, vals, m) => {
    if (m) trace.append(marker(m, 5, y + SZ / 2), s("text", { x: 15, y: y + SZ / 2, "dominant-baseline": "central", class: "rx-ink rx-label", text: name }));
    else trace.append(s("text", { x: 0, y: y + SZ / 2, "dominant-baseline": "central", class: "rx-ink rx-label", text: name }));
    vals.forEach((v, t) => trace.append(s("g", {}, cell(cx(t), y, SZ, v), s("title", { text: `${name}, step ${t}: ${word(v)}` }))));
    if (m) {
      counts[m] = vals.filter((v, t) => v === d.label[t]).length;
      trace.append(s("text", { x: 558, y: y + SZ / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-num", text: `${counts[m]} / 20` }));
    }
  };
  row(140, "label (CtQ)", d.label, null);
  MONITORS.forEach(([m, name], i) => row(159 + i * P, name, d[m], m));
  trace.setAttribute("aria-label", `Test trajectory ${d.trajectory} of specification S06 over 20 steps: the five predicate inputs, the label, and the verdicts of the three monitors with all predicates present. `
    + MONITORS.map(([m, name]) => `${name} equals the label at ${counts[m]} of 20 steps`).join(", ") + ".");

  // ------------------------------------------------------------------
  // bottom: progressive dropout, test-set aggregate, one panel per rate.
  // The panels sit side by side, or one above the other on a stage too
  // narrow to keep two of them readable.

  const PH = 64;
  const WIDE = { w: 560, h: 143, left: [50, 336], top: [47, 47], step: 40, key: [357, 80, 14] };
  const TALL = { w: 330, h: 292, left: [50, 50], top: [69, 182], step: 52, key: [6, 100, 36] };
  const drop = s("svg", { role: "img" });
  let g = null, bands, ticks;
  const xs = (panel, i) => g.left[panel] + i * g.step;
  const ys = (panel, v) => g.top[panel] + (1 - v) * PH;

  const pick = (e) => {
    const r = drop.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * g.w;
    const panel = x < (xs(0, 5) + g.left[1]) / 2 ? 0 : 1;
    set(Math.max(0, Math.min(5, Math.round((x - g.left[panel]) / g.step))));
  };

  function plots(geometry) {
    g = geometry;
    bands = g.top.map((top) => s("rect", { y: top - 8, width: 34, height: PH + 28, rx: 4, class: "rx-blank" }));
    ticks = [];
    drop.setAttribute("viewBox", `0 0 ${g.w} ${g.h}`);
    drop.classList.toggle("rx-stacked", g === TALL);
    drop.replaceChildren(
      s("text", { x: 0, y: 18, class: "rx-ink rx-head", text: `Progressive dropout, all ${d.dropout.trajectories} test trajectories (${d.dropout.steps.toLocaleString("en-US")} steps)` }),
      ...bands
    );
    MONITORS.forEach(([m, name], i) => {
      const [x0, dx, y] = g.key, x = x0 + i * dx;
      drop.append(marker(m, x, y), s("text", { x: x + 10, y, "dominant-baseline": "central", class: "rx-ink rx-label", text: name }));
    });
    ["verdict preservation", "abstention: verdict Unknown"].forEach((title, panel) => {
      drop.append(s("text", { x: g.left[panel] - 18, y: g.top[panel] - 12, class: "rx-ink rx-label", text: title }));
      for (const v of [0, 0.5, 1]) {
        drop.append(
          s("line", { x1: g.left[panel] - 18, y1: ys(panel, v), x2: xs(panel, 5) + 18, y2: ys(panel, v), class: "rx-s-line", "stroke-width": 1 }),
          s("text", { x: g.left[panel] - 23, y: ys(panel, v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: `${v * 100}%` })
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = s("text", { x: xs(panel, i), y: g.top[panel] + PH + 15, "text-anchor": "middle", class: "rx-label", text: i });
        ticks.push([a, i]);
        drop.append(a);
      }
    });
    // the axis title is one line under two panels and breaks in two under one
    const axis = ["predicates replaced by Unknown, in the order", order.map((key) => NAMES[key][0]).join(", ")];
    (g === TALL ? axis : [axis.join(" ")]).forEach((text, j) =>
      drop.append(s("text", { x: g.w / 2, y: g.top[1] + PH + 29 + 12 * j, "text-anchor": "middle", class: "rx-mute rx-small", text })));

    for (const [m] of [MONITORS[2], MONITORS[0], MONITORS[1]]) {
      ["pres", "abst"].forEach((key, panel) => {
        const pts = d.dropout[m][key].map((v, i) => `${xs(panel, i) + DODGE[m]},${ys(panel, v)}`).join(" ");
        drop.append(s("polyline", { points: pts, class: `rx-none rx-s-${m}`, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      });
    }
    for (const [m] of [MONITORS[2], MONITORS[0], MONITORS[1]]) {
      ["pres", "abst"].forEach((key, panel) => {
        d.dropout[m][key].forEach((v, i) => drop.append(marker(m, xs(panel, i) + DODGE[m], ys(panel, v), { hollow: panel === 0 && i === 0 })));
      });
    }
    drop.append(s("text", { x: xs(0, 0) - 12, y: ys(0, 1) + 17, class: "rx-mute rx-small", text: "100% by definition" }));

    const hit = s("rect", { x: g.left[0] - 20, y: g.top[0] - 8, width: xs(1, 5) + 40 - g.left[0], height: g.top[1] - g.top[0] + PH + 28, class: "rx-none", "pointer-events": "all" });
    hit.addEventListener("pointermove", pick);
    hit.addEventListener("click", pick);
    drop.append(hit);
  }

  // ------------------------------------------------------------------
  // controls, the sentence, the values as a table

  const dropped = (n) => (n ? order.slice(0, n).map((key) => NAMES[key][0]).join(", ") : "none");
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0]);
  const slider = h("input", { type: "range", min: 0, max: 5, step: 1, value: 0, oninput: () => set(Number(slider.value)) });
  const account = h("p", { class: "rx-account", "aria-live": "polite" });

  const short = { ctq: "CtQ", qtc: "QtC", rnn: "RNN" };
  const table = h("table", { class: "rx-table" },
    h("thead", {},
      h("tr", {}, h("th", { class: "rx-l", scope: "col", rowspan: 2, text: "predicates dropped" }),
        h("th", { scope: "colgroup", colspan: 3, text: "preservation" }),
        h("th", { scope: "colgroup", colspan: 3, text: "abstention" })),
      h("tr", {}, ...["pres", "abst"].flatMap((key) => MONITORS.map(([m]) => h("th", { scope: "col", "aria-label": `${key === "pres" ? "preservation" : "abstention"}, ${short[m]}`, text: short[m] }))))),
    h("tbody", {}, ...order.concat([null]).map((_, i) => h("tr", {},
      h("th", { class: "rx-l", scope: "row", text: i ? `${i}: + ${NAMES[order[i - 1]][0]}` : "0: none" }),
      ...(i ? MONITORS.map(([m]) => h("td", { class: "rx-n", text: pct(d.dropout[m].pres[i]) })) : [h("td", { colspan: 3, text: "100% by definition" })]),
      ...MONITORS.map(([m]) => h("td", { class: "rx-n", text: pct(d.dropout[m].abst[i]) }))))));
  const tableBox = h("div", { class: "rx-scroll", hidden: true }, table);
  const tableBtn = h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", text: "Show values as a table",
    onclick: () => {
      tableBox.hidden = !tableBox.hidden;
      tableBtn.setAttribute("aria-pressed", String(!tableBox.hidden));
      tableBtn.textContent = tableBox.hidden ? "Show values as a table" : "Hide the table";
    } });

  root.append(h("div", { class: "rx-scroll" }, trace),
    drop,
    h("div", { class: "rx-controls" }, h("label", {}, "Predicates dropped", slider), tableBtn),
    account,
    tableBox);

  let shown = null;
  function set(n) {
    // a pointer crossing the plots asks for the same step many times over
    if (n === shown) return;
    shown = n;
    slider.value = n;
    slider.setAttribute("aria-valuetext", `${n} dropped: ${dropped(n)}`);
    bands.forEach((band, panel) => band.setAttribute("x", xs(panel, n) - 17));
    ticks.forEach(([a, i]) => a.setAttribute("class", `rx-label ${i === n ? "rx-ink" : "rx-mute"}`));
    const rates = (key) => list(MONITORS.map(([m]) => pct(d.dropout[m][key][n])));
    const who = list(MONITORS.map(([m]) => short[m]));
    const parts = n
      ? ["With ", list(order.slice(0, n).map((key) => NAMES[key][0])), ` dropped, ${who} keep `, rates("pres"), " of their verdicts and answer Unknown at ", rates("abst"), " of steps."]
      : ["With ", "all five predicates present", `, ${who} keep `, "100%", " of their verdicts by definition and answer Unknown at ", rates("abst"), " of steps."];
    account.replaceChildren(...parts.map((text, i) => (i % 2 ? text : h("span", { class: "rx-dim", text }))));
    drop.setAttribute("aria-label", `Progressive dropout over all ${d.dropout.trajectories} test trajectories. ${parts.join("")}`);
  }

  function fit() {
    const geometry = root.clientWidth < 520 ? TALL : WIDE;
    if (geometry === g) return;
    plots(geometry);
    const n = shown ?? 0;
    shown = null;
    set(n);
  }

  fit();
  new ResizeObserver(fit).observe(root);
}
