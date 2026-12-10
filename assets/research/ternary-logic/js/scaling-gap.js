// CIFAR-10 test accuracy against network size for the ternary TLGN trained
// with PST and the binary DLGN baseline. Each model has a soft mark (the
// trained network) and a circuit mark (after hardening) at every size, so the
// hardening gap is the vertical distance between two marks of one model.

import { h, s, fmt } from "./core.js";

// Test accuracy (%) of each run, seeds 42, 43, 44, full 10,000-image test set,
// from DiffTernLGN/FINAL_CAMERA_READY_RESULTS.md at the lines given; the same
// runs are public as final-checkpoints/results.jsonl, and the file calls the
// binary model BLGN. Means and SDs of these rows are Table 1 of the paper,
// sections/5-dt-lgn_results.tex:46-66. The 5-layer DEEPER runs (lines 17-22)
// are left out because they are not a member of the 4-layer size family.
// Test set size and seeds: sections/5-dt-lgn_results.tex:25 and :30.
const RUNS = [
  // neurons, DLGN [soft, circuit], TLGN [soft, circuit], each over seeds 42, 43, 44
  [48000, [[49.3, 48.62, 49.67], [49.02, 48.63, 49.53]], [[46.27, 46.46, 46.62], [42.77, 43.98, 43.35]]], // lines 11-16
  [96000, [[50.7, 50.34, 50.71], [50.29, 49.8, 50.62]], [[50.12, 50.41, 50.08], [36.46, 36.1, 36.55]]], // lines 23-28
  [144000, [[51.29, 50.51, 51.08], [50.98, 50.22, 50.48]], [[51.17, 51.44, 51.35], [37.83, 38.3, 37.84]]], // lines 29-34
  [192000, [[51.6, 51.21, 50.94], [51.27, 51.01, 50.94]], [[51.56, 51.3, 49.72], [41.01, 40.36, 39.95]]], // lines 35-40
  [512000, [[52.61, 52.53, 53.02], [52.17, 52.16, 52.78]], [[52.59, 52.43, 52.24], [47.69, 47.52, 46.71]]], // lines 41-46
  [1024000, [[54.48, 54.08, 54.13], [54.21, 53.84, 53.99]], [[53.86, 53.15, 51.57], [45.88, 47.76, 47.81]]], // lines 47-52
];

const MODELS = [
  { key: "tlgn", name: "TLGN", long: "TLGN, ternary (PST)", c: "c1", square: false, dx: 8 },
  { key: "dlgn", name: "DLGN", long: "DLGN, binary", c: "c2", square: true, dx: -8 },
];

const X0 = 62, X1 = 556, LO = 38000, HI = 1300000;
const YT = 60, YB = 232, A0 = 34.5, A1 = 55.5;
const x = (n) => X0 + ((Math.log(n) - Math.log(LO)) / (Math.log(HI) - Math.log(LO))) * (X1 - X0);
const y = (a) => YB - ((a - A0) / (A1 - A0)) * (YB - YT);

const sizeLabel = (n) => (n >= 1e6 ? "1M" : `${n / 1000}K`);
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const stat = (v) => ({ mean: mean(v), lo: Math.min(...v), hi: Math.max(...v) });

const ROWS = RUNS.map(([n, dlgn, tlgn]) => {
  const one = ([soft, circ]) => ({ soft: stat(soft), circ: stat(circ), gap: stat(soft.map((v, i) => v - circ[i])) });
  return { n, dlgn: one(dlgn), tlgn: one(tlgn) };
});

const span = (st) => `${fmt(st.lo, 2)} to ${fmt(st.hi, 2)}`;
const pc = (st) => `${fmt(st.mean, 2)}%`;

function marker(m, cx, cy, filled) {
  const look = filled
    ? { class: `rx-pe-${m.c} rx-pe-s-surface`, "stroke-width": 1.5 }
    : { class: `rx-surface rx-pe-s-${m.c}`, "stroke-width": 1.8 };
  return m.square
    ? s("rect", { x: cx - 4.25, y: cy - 4.25, width: 8.5, height: 8.5, rx: 1, ...look })
    : s("circle", { cx, cy, r: 4.6, ...look });
}

export function mount(root) {
  let active = ROWS.length - 1, table = false;

  root.classList.add("rx-pe");
  const plot = s("svg", { viewBox: "0 0 600 266", role: "img" });
  // On a phone the drawing scrolls in this box, so the sentence under it stays in place.
  const plotBox = h("div", { class: "rx-pe-scroll" }, plot);
  // Built on first use: the theme restyles every <table> present at DOMContentLoaded.
  const tableBox = h("div", { class: "rx-pe-tablewrap", style: "display: none" });
  const account = h("p", { class: "rx-account", "aria-live": "polite" });
  const pick = h("select", { "aria-label": "Network size", onchange: () => { active = Number(pick.value); draw(); } },
    ...ROWS.map((r, i) => h("option", { value: i, text: `${sizeLabel(r.n)} neurons` })));
  // the line above the chart says how to read its marks, so it goes with the chart
  const lede = h("p", { class: "rx-lede", text: "Bars join soft networks to their hardened circuits; numbers give the hardening gap in points." });
  const toggle = h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", onclick: () => {
    table = !table;
    if (!tableBox.firstChild) buildTable();
    lede.hidden = table;
    plotBox.style.display = table ? "none" : "";
    tableBox.style.display = table ? "" : "none";
    toggle.setAttribute("aria-pressed", String(table));
    toggle.textContent = table ? "Show as chart" : "Show as table";
  } }, "Show as table");

  root.append(
    lede,
    plotBox, tableBox,
    h("div", { class: "rx-controls" }, h("label", {}, "Network size", pick), toggle),
    account);

  // Two decimals for DLGN: its 512K mean gap is exactly 0.35, which the paper prints as 0.3.
  const gaps = (k, d) => ROWS.map((r) => fmt(r[k].gap.mean, d));
  plot.setAttribute("aria-label", `CIFAR-10 test accuracy against network size, 48K to 1M neurons, for the soft network and the hardened circuit of the ternary TLGN and the binary DLGN, mean of 3 seeds. TLGN gap by size: ${gaps("tlgn", 1).join(", ")} percentage points. DLGN gap by size: ${gaps("dlgn", 2).join(", ")}.`);

  // One row per model, so both stay in view where a phone scrolls the drawing.
  function legend() {
    const g = s("g", {});
    MODELS.forEach((m, i) => {
      const ly = 8 + i * 17;
      g.append(s("text", { x: X0 - 34, y: ly, "dominant-baseline": "central", class: "rx-ink rx-label", text: m.long }));
      g.append(marker(m, X0 + 90, ly, false), s("text", { x: X0 + 99, y: ly, "dominant-baseline": "central", class: "rx-mute rx-label", text: "soft network" }));
      g.append(marker(m, X0 + 182, ly, true), s("text", { x: X0 + 191, y: ly, "dominant-baseline": "central", class: "rx-mute rx-label", text: "hardened circuit" }));
    });
    return g;
  }

  function drawPlot() {
    plot.replaceChildren(legend());
    plot.append(s("text", { x: X0 - 34, y: YT - 12, class: "rx-mute rx-label", text: "test accuracy (%)" }));
    const ax = x(ROWS[active].n);
    plot.append(s("rect", { x: ax - 17, y: YT - 4, width: 34, height: YB - YT + 8, rx: 3, class: "rx-blank" }));
    for (let a = 35; a <= 55; a += 5) {
      plot.append(
        s("line", { x1: X0, y1: y(a), x2: X1, y2: y(a), class: "rx-s-line", "stroke-width": 1, "stroke-opacity": 0.6 }),
        s("text", { x: X0 - 8, y: y(a), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-label", text: String(a) }));
    }
    plot.append(s("text", { x: (X0 + X1) / 2, y: YB + 29, "text-anchor": "middle", class: "rx-mute rx-label", text: "neurons (log scale)" }));

    ROWS.forEach((r, i) => {
      const cx = x(r.n);
      plot.append(s("text", { x: cx, y: YB + 15, "text-anchor": "middle", class: i === active ? "rx-ink rx-label" : "rx-mute rx-label", text: sizeLabel(r.n) }));
    });

    // Bands first, then connectors, then marks, so no mark is hidden under another model's band.
    for (const layer of ["band", "link", "mark"]) {
      for (const r of ROWS) {
        for (const m of MODELS) {
          const d = r[m.key], cx = x(r.n) + m.dx;
          if (layer === "band") {
            for (const st of [d.soft, d.circ]) {
              plot.append(s("rect", { x: cx - 3.5, y: y(st.hi) - 1, width: 7, height: y(st.lo) - y(st.hi) + 2, rx: 3, class: `rx-pe-${m.c}-band` }));
            }
          } else if (layer === "link") {
            plot.append(s("line", { x1: cx, y1: y(d.soft.mean), x2: cx, y2: y(d.circ.mean), class: `rx-pe-s-${m.c}`, "stroke-width": 1.5 }));
          } else {
            plot.append(marker(m, cx, y(d.soft.mean), false), marker(m, cx, y(d.circ.mean), true));
            if (m.key === "tlgn") {
              // outlined in the card's colour, so a grid line behind the number does not strike it through
              plot.append(s("text", { x: cx + 7, y: y((d.soft.mean + d.circ.mean) / 2), "dominant-baseline": "central", class: "rx-ink rx-small rx-pe-s-surface", "paint-order": "stroke", "stroke-width": 3, "stroke-linejoin": "round", text: fmt(d.gap.mean, 1) }));
            }
          }
        }
      }
    }

    ROWS.forEach((r, i) => {
      const prev = i ? (x(ROWS[i - 1].n) + x(r.n)) / 2 : X0;
      const next = i < ROWS.length - 1 ? (x(r.n) + x(ROWS[i + 1].n)) / 2 : X1;
      plot.append(s("rect", { x: prev, y: YT - 4, width: next - prev, height: YB - YT + 24, class: "rx-pe-hit",
        onmouseenter: () => { if (active !== i) { active = i; draw(); } } }));
    });
  }

  function drawAccount() {
    const r = ROWS[active], t = r.tlgn, d = r.dlgn;
    account.replaceChildren(
      `At ${r.n.toLocaleString("en-US")} neurons, ternary test accuracy is ${pc(t.soft)} soft and ${pc(t.circ)} hardened, a gap of ${fmt(t.gap.mean, 2)} points; binary is ${pc(d.soft)} soft and ${pc(d.circ)} hardened, a gap of ${fmt(d.gap.mean, 2)} points, `,
      h("span", { class: "rx-dim", text: "mean of 3 seeds" }), ".");
  }

  function buildTable() {
    const cell = (st) => h("td", {}, fmt(st.mean, 2), h("br", {}), h("span", { class: "rx-dim", text: span(st) }));
    const head = ["Neurons", ...MODELS.flatMap((m) => [`${m.name} soft`, `${m.name} circuit`, `${m.name} gap (pp)`])];
    tableBox.append(h("table", { class: "rx-pe-table" },
      h("caption", { class: "rx-sr", text: "CIFAR-10 test accuracy (%) by network size: mean of seeds 42, 43, 44, with lowest to highest seed below." }),
      h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col", text: t })))),
      h("tbody", {}, ...ROWS.map((r) => h("tr", {},
        h("th", { scope: "row", text: r.n.toLocaleString("en-US") }),
        ...MODELS.flatMap((m) => [cell(r[m.key].soft), cell(r[m.key].circ), cell(r[m.key].gap)]))))));
  }

  function draw() {
    pick.value = String(active);
    drawPlot();
    drawAccount();
  }

  draw();
}
