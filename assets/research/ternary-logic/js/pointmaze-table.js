// Table I of the R-DTLGN paper (CDC 2026): six bounded STL specifications
// monitored on PointMaze trajectories, one column group shown at a time.
// Every number is copied from the camera-ready,
// manuscripts/dp-dtlgn/cdc-paper/R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/4-results.tex,
// row lines 91, 96, 101, 104, 109, 112 and the mean row at line 115
// (caption and column names at lines 59-86). The best mark is computed here.

import { h } from "./core.js";

// Formulas use _x for a subscript, as in the paper: □ always, ◇ eventually, U until.
const ROWS = [
  { id: "S01", f: "□_[0,3](μ_h U_[0,3] μ_g)", task: "head → goal", P: 2, S: 12, // 4-results.tex:91
    pred: [45.4, 67.7, 55.4, 73.4], soft: [null, 67.7, 77.9, null], pres: [89.3, 100.0, 90.0], lat: [81.0, 100.0] },
  { id: "S02", f: "□_[0,2]((μ_h ∨ μ_p) U_[0,3] μ_g)", task: "approach → goal", P: 3, S: 11, // 4-results.tex:96
    pred: [43.7, 76.7, 76.6, 76.5], soft: [null, 78.7, 75.9, null], pres: [89.2, 88.7, 92.8], lat: [81.0, 80.3] },
  { id: "S03", f: "□_[0,2]((μ_h ∨ μ_s) U_[0,3] (μ_g ∨ μ_p))", task: "safe → arrive", P: 4, S: 11, // 4-results.tex:101
    pred: [29.9, 68.8, 64.4, 66.9], soft: [null, 69.0, 71.1, null], pres: [93.3, 100.0, 91.0], lat: [92.3, 100.0] },
  { id: "S04", f: "□_[0,2]((μ_h ∨ μ_p) U_[0,3] (μ_g ∨ μ_s))", task: "approach → safe", P: 4, S: 11, // 4-results.tex:104
    pred: [46.2, 73.2, 55.8, 71.5], soft: [null, 74.1, 74.9, null], pres: [88.7, 95.3, 91.3], lat: [78.3, 91.1] },
  { id: "S05", f: "□_[0,2]((μ_h ∨ μ_s) U_[0,3] μ_g) ∧ ◇_[0,3](μ_p ∨ μ_m)", task: "safe → goal + move", P: 5, S: 15, // 4-results.tex:109
    pred: [30.1, 61.0, 61.3, 70.3], soft: [null, 67.8, 63.6, null], pres: [92.9, 96.4, 88.5], lat: [85.9, 87.0] },
  { id: "S06", f: "□_[0,2]((μ_h ∨ μ_p ∨ μ_m) U_[0,3] (μ_g ∨ μ_s))", task: "active → safe", P: 5, S: 11, // 4-results.tex:112
    pred: [33.8, 71.7, 70.4, 69.7], soft: [null, 71.0, 69.4, null], pres: [96.8, 100.0, 94.2], lat: [93.9, 99.7] },
];
const MEAN = { pred: [38.2, 69.8, 64.0, 71.4], soft: [null, null, null, null], pres: [91.7, 96.7, 91.3], lat: [85.4, 93.0] }; // 4-results.tex:115

const GROUPS = {
  pred: {
    name: "Prediction", cols: ["Causal", "CtQ", "QtC", "RNN"],
    note: "Accuracy of the per-step verdicts. Causal is the non-learned STLCG++ baseline restricted to available observations. CtQ and QtC are hard R-DTLGN circuits after two-phase distillation, with the soft network's accuracy in parentheses. RNN is a vanilla Elman network.",
  },
  pres: {
    name: "Preservation", cols: ["CtQ", "QtC", "RNN"],
    note: "Mean verdict preservation under single-predicate dropout: the share of time steps at which masking one predicate to 0 does not flip the verdict sign. Proposition 4 predicts 100% for cells built only from information-monotone gates.",
  },
  lat: {
    name: "Lattice", cols: ["CtQ", "QtC"],
    note: "Compliance with input-certainty monotonicity across all 2ᴾ predicate subsets: for each pair of subsets A ⊂ B, the verdict with fewer predicates must either abstain or agree with the verdict with more. Not applicable to the RNN.",
  },
};

// "μ_h" -> μ with subscript h; "□_[0,2]" -> □ with subscript [0,2]. The
// site font draws □ as a small dot-sized square, so "always" is a drawn box.
function formula(text) {
  const ops = (part) => part.split(/(□)/).map((x, i) => (i % 2 ? h("span", { class: "rx-always", role: "img", "aria-label": "always" }) : x));
  return h("span", { class: "rx-formula" }, ...text.split(/_(\[[^\]]*\]|[a-z])/).flatMap((part, i) => (i % 2 ? [h("sub", { text: part })] : ops(part))));
}

export function mount(root) {
  let group = "pred";
  const buttons = Object.entries(GROUPS).map(([key, g]) =>
    h("button", { class: "rx-btn", type: "button", text: `${g.name} (%)`, onclick: () => { group = key; draw(); } }));
  const box = h("div", { class: "rx-scroll" });
  root.append(
    h("div", { class: "rx-controls", role: "group", "aria-label": "Column group" }, ...buttons),
    box,
    h("p", { class: "rx-note" },
      formula("□ always, ◇ eventually, U until, ∨ or, ∧ and; subscripts are time windows in steps. μ_g at goal, μ_s safe, μ_m moving, μ_h heading toward goal, μ_p approach rate."),
      " P: predicates. S: state trits.")
  );

  function values(cells, soft) {
    const top = Math.max(...cells);
    return cells.map((v, j) => {
      const best = v === top;
      return h("td", { class: `rx-n${best ? " rx-best" : ""}` },
        h("span", { class: "rx-v", text: v.toFixed(1) }),
        soft && soft[j] !== null ? h("span", { class: "rx-soft", text: ` (${soft[j].toFixed(1)})` }) : null,
        best ? h("span", { class: "rx-sr", text: " (highest in row)" }) : null);
    });
  }

  function draw() {
    const g = GROUPS[group];
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(GROUPS)[i] === group)));
    const soft = (r) => (group === "pred" ? r.soft : null);
    box.replaceChildren(h("table", { class: "rx-table" },
      h("caption", { class: "rx-sr", text: `Table I of our CDC 2026 paper, ${g.name} columns, in percent.` }),
      h("thead", {},
        h("tr", {},
          h("th", { scope: "col", class: "rx-l", text: "" }),
          h("th", { scope: "col", class: "rx-l", text: "Specification" }),
          h("th", { scope: "col", text: "P" }),
          h("th", { scope: "col", text: "S" }),
          ...g.cols.map((c) => h("th", { scope: "col", text: group === "pred" && c !== "Causal" && c !== "RNN" ? `${c} hard (soft)` : c })))),
      h("tbody", {}, ...ROWS.map((r) => h("tr", {},
        h("th", { scope: "row", class: "rx-l", text: r.id }),
        h("td", { class: "rx-l" }, formula(r.f), h("span", { class: "rx-task", text: r.task })),
        h("td", { class: "rx-n", text: r.P }),
        h("td", { class: "rx-n", text: r.S }),
        ...values(r[group], soft(r))))),
      h("tfoot", {}, h("tr", {},
        h("th", { scope: "row", class: "rx-l", text: "Mean" }),
        h("td", {}), h("td", {}), h("td", {}),
        ...values(MEAN[group], null)))));
  }

  draw();
}
