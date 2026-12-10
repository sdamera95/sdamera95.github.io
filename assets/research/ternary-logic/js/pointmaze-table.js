// Table I of the R-DTLGN paper (CDC 2026): six bounded STL specifications
// monitored on PointMaze trajectories, one column group shown at a time.
// Every number is copied from the camera-ready,
// manuscripts/dp-dtlgn/cdc-paper/R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/4-results.tex,
// row lines 91, 96, 101, 104, 109, 112 and the mean row at line 115
// (caption and column names at lines 59-86). The best mark is computed here.

import { h } from "./core.js";
import { math } from "../../common/js/math.js";

const tex = String.raw;

const ROWS = [
  { id: "S01", f: tex`\Box_{[0,3]}\big(\mu_h\,\mathbf{U}_{[0,3]}\,\mu_g\big)`, task: "head → goal", P: 2, S: 12, // 4-results.tex:91
    pred: [45.4, 67.7, 55.4, 73.4], soft: [null, 67.7, 77.9, null], pres: [89.3, 100.0, 90.0], lat: [81.0, 100.0] },
  { id: "S02", f: tex`\Box_{[0,2]}\big((\mu_h \vee \mu_p)\,\mathbf{U}_{[0,3]}\,\mu_g\big)`, task: "approach → goal", P: 3, S: 11, // 4-results.tex:96
    pred: [43.7, 76.7, 76.6, 76.5], soft: [null, 78.7, 75.9, null], pres: [89.2, 88.7, 92.8], lat: [81.0, 80.3] },
  { id: "S03", f: tex`\Box_{[0,2]}\big((\mu_h \vee \mu_s)\,\mathbf{U}_{[0,3]}\,(\mu_g \vee \mu_p)\big)`, task: "safe → arrive", P: 4, S: 11, // 4-results.tex:101
    pred: [29.9, 68.8, 64.4, 66.9], soft: [null, 69.0, 71.1, null], pres: [93.3, 100.0, 91.0], lat: [92.3, 100.0] },
  { id: "S04", f: tex`\Box_{[0,2]}\big((\mu_h \vee \mu_p)\,\mathbf{U}_{[0,3]}\,(\mu_g \vee \mu_s)\big)`, task: "approach → safe", P: 4, S: 11, // 4-results.tex:104
    pred: [46.2, 73.2, 55.8, 71.5], soft: [null, 74.1, 74.9, null], pres: [88.7, 95.3, 91.3], lat: [78.3, 91.1] },
  { id: "S05", f: tex`\Box_{[0,2]}\big((\mu_h \vee \mu_s)\,\mathbf{U}_{[0,3]}\,\mu_g\big) \wedge \Diamond_{[0,3]}(\mu_p \vee \mu_m)`, task: "safe → goal + move", P: 5, S: 15, // 4-results.tex:109
    pred: [30.1, 61.0, 61.3, 70.3], soft: [null, 67.8, 63.6, null], pres: [92.9, 96.4, 88.5], lat: [85.9, 87.0] },
  { id: "S06", f: tex`\Box_{[0,2]}\big((\mu_h \vee \mu_p \vee \mu_m)\,\mathbf{U}_{[0,3]}\,(\mu_g \vee \mu_s)\big)`, task: "active → safe", P: 5, S: 11, // 4-results.tex:112
    pred: [33.8, 71.7, 70.4, 69.7], soft: [null, 71.0, 69.4, null], pres: [96.8, 100.0, 94.2], lat: [93.9, 99.7] },
];
const MEAN = { pred: [38.2, 69.8, 64.0, 71.4], soft: [null, null, null, null], pres: [91.7, 96.7, 91.3], lat: [85.4, 93.0] }; // 4-results.tex:115

const GROUPS = {
  pred: {
    name: "Prediction", cols: ["Causal", "CtQ", "QtC", "RNN"],
    lede: "Accuracy of the per-step verdicts; the soft network's accuracy is in parentheses.",
  },
  pres: {
    name: "Preservation", cols: ["CtQ", "QtC", "RNN"],
    lede: "Mean share of steps whose verdict does not flip when one predicate is dropped.",
  },
  lat: {
    name: "Lattice", cols: ["CtQ", "QtC"],
    lede: "How often a verdict from fewer predicates abstains or agrees with the verdict from more.",
  },
};

const OPERATORS = [[tex`\Box`, "always"], [tex`\Diamond`, "eventually"], [tex`\mathbf{U}`, "until"]];
const PREDICATES = [[tex`\mu_g`, "at goal"], [tex`\mu_s`, "safe"], [tex`\mu_m`, "moving"], [tex`\mu_h`, "heading"], [tex`\mu_p`, "approach rate"]];
const key = (pairs) => pairs.flatMap(([symbol, name], i) => [i ? ", " : "", math(symbol), ` ${name}`]);

export function mount(root) {
  let group = "pred";
  const buttons = Object.entries(GROUPS).map(([k, g]) =>
    h("button", { class: "rx-btn", type: "button", text: `${g.name} (%)`, onclick: () => { group = k; draw(); } }));
  const lede = h("p", { class: "rx-lede" });
  const caption = h("caption", { class: "rx-sr" });

  // The cells that every view shares are built once and moved from draw to
  // draw, so a formula is typeset a single time and does not flash on a click.
  const fixed = {
    head: [
      h("th", { scope: "col", class: "rx-l", text: "" }),
      h("th", { scope: "col", class: "rx-l", text: "Specification" }),
      h("th", { scope: "col", text: "P" }),
      h("th", { scope: "col", text: "S" }),
    ],
    rows: ROWS.map((r) => [
      h("th", { scope: "row", class: "rx-l", text: r.id }),
      h("td", { class: "rx-l" }, math(r.f), h("span", { class: "rx-task", text: r.task })),
      h("td", { class: "rx-n", text: r.P }),
      h("td", { class: "rx-n", text: r.S }),
    ]),
    mean: [h("th", { scope: "row", class: "rx-l", text: "Mean" }), h("td", {}), h("td", {}), h("td", {})],
  };
  const head = h("tr", {}), mean = h("tr", {}), rows = ROWS.map(() => h("tr", {}));

  root.append(
    lede,
    h("div", { class: "rx-controls", role: "group", "aria-label": "Column group" }, ...buttons),
    h("div", { class: "rx-scroll" },
      h("table", { class: "rx-table" }, caption, h("thead", {}, head), h("tbody", {}, ...rows), h("tfoot", {}, mean))),
    h("p", { class: "rx-note" }, ...key(OPERATORS), "; ", ...key(PREDICATES), "; P predicates, S state trits")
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
    lede.textContent = g.lede;
    caption.textContent = `Table I of our CDC 2026 paper, ${g.name} columns, in percent.`;
    const both = (c) => group === "pred" && c !== "Causal" && c !== "RNN";
    head.replaceChildren(...fixed.head, ...g.cols.map((c) =>
      h("th", { scope: "col" }, c, both(c) ? h("span", { class: "rx-sub", text: " hard (soft)" }) : null)));
    rows.forEach((tr, i) => tr.replaceChildren(...fixed.rows[i], ...values(ROWS[i][group], group === "pred" ? ROWS[i].soft : null)));
    mean.replaceChildren(...fixed.mean, ...values(MEAN[group], null));
  }

  draw();
}
