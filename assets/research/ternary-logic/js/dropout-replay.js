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

  const X0 = 112, P = 20, SZ = 18;
  const cx = (t) => X0 + t * P;
  const trace = s("svg", { viewBox: "0 0 560 274", role: "img" });
  trace.append(
    s("text", { x: 0, y: 12, class: "rx-ink rx-head", text: `S06, test trajectory ${d.trajectory}, all five predicates present` }),
    s("text", { x: 0, y: 32, class: "rx-mute rx-small", text: "step" })
  );
  for (let t = 0; t < 20; t++) {
    trace.append(s("text", { x: cx(t) + SZ / 2, y: 32, "text-anchor": "middle", class: "rx-mute rx-small", text: t }));
  }
  trace.append(s("text", { x: 0, y: 49, class: "rx-mute rx-small", text: `inputs: predicates rounded to F, U, T at ±1/3, listed in the order they are dropped below` }));
  order.forEach((key, i) => {
    const y = 55 + i * 21;
    trace.append(predLabel(0, y + SZ / 2, key));
    d.predicates[key].forEach((x, t) => {
      const v = tern(x);
      trace.append(s("g", {}, cell(cx(t), y, SZ, v), s("title", { text: `${NAMES[key][0]}, step ${t}: ${fmt(x, 2)}, rounded to ${word(v)}` })));
    });
  });

  const counts = {};
  trace.append(
    s("text", { x: 0, y: 177, class: "rx-mute rx-small", text: "verdicts" }),
    s("text", { x: 558, y: 177, "text-anchor": "end", class: "rx-mute rx-small", text: "equal to label" })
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
  row(183, "label (CtQ)", d.label, null);
  MONITORS.forEach(([m, name], i) => row(210 + i * 21, name, d[m], m));
  trace.setAttribute("aria-label", `Test trajectory ${d.trajectory} of specification S06 over 20 steps: the five predicate inputs, the label, and the verdicts of the three monitors with all predicates present. `
    + MONITORS.map(([m, name]) => `${name} equals the label at ${counts[m]} of 20 steps`).join(", ") + ".");

  // ------------------------------------------------------------------
  // bottom: progressive dropout, test-set aggregate

  const PX0 = 80, PX1 = 520, PH = 96, TOPS = [64, 192];
  const xs = (i) => PX0 + (i * (PX1 - PX0)) / 5;
  const ys = (panel, v) => TOPS[panel] + (1 - v) * PH;
  const drop = s("svg", { viewBox: "0 0 560 340", role: "img" });
  const band = s("rect", { y: TOPS[0] - 8, width: 64, height: 268, rx: 4, class: "rx-blank" });
  const ticks = [];
  drop.append(
    s("text", { x: 0, y: 12, class: "rx-ink rx-head", text: `Progressive dropout, all ${d.dropout.trajectories} test trajectories (${d.dropout.steps.toLocaleString("en-US")} steps)` }),
    band
  );
  MONITORS.forEach(([m, name], i) => {
    const x = 6 + i * 110;
    drop.append(marker(m, x, 30), s("text", { x: x + 10, y: 30, "dominant-baseline": "central", class: "rx-ink rx-label", text: name }));
  });
  ["verdict preservation", "abstention: verdict Unknown"].forEach((title, panel) => {
    drop.append(s("text", { x: 0, y: TOPS[panel] - 14, class: "rx-ink rx-label", text: title }));
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      drop.append(
        s("line", { x1: PX0 - 24, y1: ys(panel, v), x2: PX1 + 24, y2: ys(panel, v), class: "rx-s-line", "stroke-width": 1 }),
        s("text", { x: PX0 - 30, y: ys(panel, v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: `${v * 100}%` })
      );
    }
  });
  for (let i = 0; i < 6; i++) {
    const a = s("text", { x: xs(i), y: 302, "text-anchor": "middle", class: "rx-label", text: i });
    const b = s("text", { x: xs(i), y: 316, "text-anchor": "middle", class: "rx-small", text: i ? `+ ${NAMES[order[i - 1]][0]}` : "none" });
    ticks.push([a, b]);
    drop.append(a, b);
  }
  drop.append(s("text", { x: (PX0 + PX1) / 2, y: 334, "text-anchor": "middle", class: "rx-mute rx-small", text: "predicates replaced by Unknown, added left to right" }));

  for (const [m] of [MONITORS[2], MONITORS[0], MONITORS[1]]) {
    ["pres", "abst"].forEach((key, panel) => {
      const pts = d.dropout[m][key].map((v, i) => `${xs(i) + DODGE[m]},${ys(panel, v)}`).join(" ");
      drop.append(s("polyline", { points: pts, class: `rx-none rx-s-${m}`, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    });
  }
  for (const [m] of [MONITORS[2], MONITORS[0], MONITORS[1]]) {
    ["pres", "abst"].forEach((key, panel) => {
      d.dropout[m][key].forEach((v, i) => drop.append(marker(m, xs(i) + DODGE[m], ys(panel, v), { hollow: panel === 0 && i === 0 })));
    });
  }
  drop.append(s("text", { x: xs(0) - 12, y: ys(0, 1) + 16, class: "rx-mute rx-small", text: "100% by definition" }));

  const hit = s("rect", { x: PX0 - 44, y: TOPS[0] - 8, width: PX1 - PX0 + 88, height: 270, class: "rx-none", "pointer-events": "all" });
  const pick = (e) => {
    const r = drop.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 560;
    set(Math.max(0, Math.min(5, Math.round(((x - PX0) / (PX1 - PX0)) * 5))));
  };
  hit.addEventListener("pointermove", pick);
  hit.addEventListener("click", pick);
  drop.append(hit);

  // ------------------------------------------------------------------
  // controls, readout, notes

  const dropped = (n) => (n ? order.slice(0, n).map((key) => NAMES[key][0]).join(", ") : "none");
  const slider = h("input", { type: "range", min: 0, max: 5, step: 1, value: 0, oninput: () => set(Number(slider.value)) });
  const readout = h("div", { class: "rx-readout", "aria-live": "polite" });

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

  root.append(trace,
    drop,
    h("div", { class: "rx-controls" }, h("label", {}, "Predicates dropped", slider), tableBtn),
    readout,
    tableBox);

  function set(n) {
    slider.value = n;
    slider.setAttribute("aria-valuetext", `${n} dropped: ${dropped(n)}`);
    band.setAttribute("x", xs(n) - 32);
    ticks.forEach(([a, b], i) => {
      a.setAttribute("class", `rx-label ${i === n ? "rx-ink" : "rx-mute"}`);
      b.setAttribute("class", `rx-small ${i === n ? "rx-ink" : "rx-mute"}`);
    });
    const line = (key) => MONITORS.map(([m]) => `${short[m]} ${pct(d.dropout[m][key][n])}`).join(" · ");
    readout.replaceChildren(
      h("div", {}, h("span", { class: "rx-dim", text: `${n} dropped (${dropped(n)})` })),
      h("div", {}, h("span", { class: "rx-dim", text: "preservation: " }), n ? line("pres") : "100% for all three, by definition"),
      h("div", {}, h("span", { class: "rx-dim", text: "abstention: " }), line("abst"))
    );
    drop.setAttribute("aria-label", `Progressive dropout over all ${d.dropout.trajectories} test trajectories. With ${n} predicates dropped (${dropped(n)}): preservation ${n ? line("pres") : "100% by definition"}; abstention ${line("abst")}.`);
  }

  set(0);
}
