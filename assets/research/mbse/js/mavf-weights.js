// The joint Multi-Attribute Value Function analysis of the sensor-suite study
// (ISSE 2024, Section V and Fig. 9): the seven designs ranked by one weighted
// value over four model-based and three measured attributes, with the weights
// in the reader's hands.

import { h, s, fmt } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

// ISSE 2024, Fig. 9: the attributes in the order of the table's columns, with the weight row
const ATTRS = [
  { name: "human interventions", w: 0.24, measured: true },
  { name: "path length", w: 0.15, measured: true },
  { name: "completion time", w: 0.15, measured: true },
  { name: "effective coverage", w: 0.06, more: true },
  { name: "cost", w: 0.24 },
  { name: "memory usage", w: 0.09 },
  { name: "power consumption", w: 0.06 },
];
// ISSE 2024, Fig. 9: interventions out of 3, path length (m), completion time (s),
// coverage (m^3), cost ($), memory (MB), power (W); sensors named by kind
const ALL = "3D lidar, 2D laser, depth camera, RGB camera";
const DESIGNS = [
  { id: 4234, kinds: ALL, row: [0, 8.75, 15.0, 541802, 15500, 7698.0, 121] },
  { id: 2185, kinds: ALL, row: [0, 12.15, 44.0, 562462, 19000, 7967.4, 124] },
  { id: 549, kinds: ALL, row: [0, 12.34, 22.67, 936683, 24000, 6233.0, 166] },
  { id: 785, kinds: ALL, row: [2, 16.02, 55.33, 934174, 22000, 7385.86, 144] },
  { id: 512, kinds: "3D lidar", row: [2, 16.6, 57.33, 884326, 16000, 140.0, 100] },
  { id: 4370, kinds: ALL, row: [2, 15.9, 54.33, 541763, 14500, 7036.65, 121] },
  { id: 4, kinds: "depth camera", row: [1, 11.93, 35.33, 148.75, 3000, 2332.0, 10] },
];

// every attribute over the seven designs on [0, 1], 1 best
const column = (k) => DESIGNS.map((d) => d.row[k]);
const NORM = DESIGNS.map((d) => d.row.map((x, k) => {
  const lo = Math.min(...column(k)), hi = Math.max(...column(k));
  return (ATTRS[k].more ? x - lo : hi - x) / (hi - lo);
}));

// the weighted value of each design, as its model-based part and its measured part
function values(w) {
  const sum = w.reduce((a, b) => a + b, 0);
  return NORM.map((v) => {
    const part = (measured) => v.reduce((a, x, k) => a + (!!ATTRS[k].measured === measured ? w[k] * x : 0), 0) / sum;
    const model = sum ? part(false) : 0, data = sum ? part(true) : 0;
    return { model, data, total: model + data };
  });
}

const W = 340, ROW = 32, BAR = 290, TOP = 15, THICK = 12;
const H = DESIGNS.length * ROW + 21;
const list = (ids) => (ids.length > 2 ? `${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}` : ids.join(" and "));

export function mount(root) {
  let w = ATTRS.map((a) => a.w);

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  const base = DESIGNS.length * ROW;
  svg.append(s("path", { d: `M0 ${base + 2}H${BAR}`, class: "rx-none rx-s-mute", "stroke-width": 1 }));
  for (const v of [0, 0.5, 1]) {
    svg.append(
      s("path", { d: `M${v * BAR} ${base + 2}v4`, class: "rx-none rx-s-mute", "stroke-width": 1 }),
      s("text", { x: v * BAR, y: base + 16, "text-anchor": v ? "middle" : "start", class: "rx-mute rx-small", text: v }));
  }
  svg.append(s("text", { x: W, y: base + 16, "text-anchor": "end", class: "rx-mute rx-small", text: "value" }));

  const rows = DESIGNS.map((d) => {
    const model = s("rect", { x: 0, y: TOP, height: THICK, class: "mb-m" });
    const data = s("rect", { y: TOP, height: THICK, class: "mb-d" });
    const num = s("text", { y: TOP + THICK - 1.5, class: "rx-ink rx-num" });
    const tag = s("text", { x: W, y: 10, "text-anchor": "end", class: "rx-ink rx-small" });
    const g = s("g", { class: "mb-mavf-weights-row" },
      s("text", { x: 0, y: 10, class: "rx-ink rx-head", text: d.id }),
      s("text", { x: 34, y: 10, class: "rx-mute rx-small", text: d.kinds }),
      tag, model, data, num);
    svg.append(g);
    return { g, model, data, num, tag };
  });

  const sliders = ATTRS.map((a, k) => {
    const out = h("output", { class: "rx-num" });
    const input = h("input", { type: "range", min: 0, max: 0.5, step: 0.01, value: a.w, oninput: () => { w[k] = Number(input.value); draw(); } });
    return { input, out, label: h("label", {}, h("span", { text: a.name }), input, out) };
  });
  const group = (title, sw, cls, measured) => [
    h("div", { class: "rx-key" }, h("span", { class: sw, text: `${title} attributes` })),
    h("div", { class: `rx-controls mb-mavf-weights-group ${cls}`, role: "group", "aria-label": `Weights of the ${title} attributes` },
      sliders.filter((_, k) => !!ATTRS[k].measured === measured).map((x) => x.label)),
  ];
  const reset = h("button", { class: "rx-btn", type: "button", text: "Reset", "aria-label": "Reset to the published weights", onclick: () => { w = ATTRS.map((a) => a.w); draw(); } });

  const account = h("p", { class: "rx-account" });

  root.append(
    h("p", { class: "rx-lede", text: "Seven designs, each a bar: its weighted value over model-based and measured attributes." }),
    h("div", { class: "rx-split mb-mavf-weights-split" },
      h("div", {},
        svg,
        h("div", { class: "rx-key" }, h("span", { class: "km", text: "model-based part" }), h("span", { class: "kd", text: "measured part" }))),
      h("div", {},
        group("model-based", "km", "mb-mavf-weights-m", false),
        group("measured", "kd", "mb-mavf-weights-d", true),
        h("div", { class: "rx-controls" }, reset))),
    h("div", { class: "mb-mavf-weights-formulas" },
      h("p", {}, math("\\mathrm{MAVF}(\\bar{x}) = \\dfrac{\\sum_k w_k\\, v_k(\\bar{x})}{\\sum_k w_k}"), h("span", { class: "mb-cap", text: "weighted value of a design" })),
      h("p", {}, math("v_k(\\bar{x}) \\in [0, 1]"), h("span", { class: "mb-cap", text: "normalised attribute, 1 best" }))),
    account);

  function draw() {
    const val = values(w), any = w.some((x) => x > 0);
    // best first; equal values keep the order of the table
    const order = DESIGNS.map((_, i) => i).sort((a, b) => val[b].total - val[a].total || a - b);
    const top = order.filter((i) => val[order[0]].total - val[i].total < 1e-9);
    order.forEach((i, rank) => {
      const r = rows[i], v = val[i];
      r.g.style.transform = `translate(0px, ${rank * ROW}px)`;
      r.model.setAttribute("width", BAR * v.model);
      r.data.setAttribute("x", BAR * v.model);
      r.data.setAttribute("width", BAR * v.data);
      r.num.setAttribute("x", BAR * v.total + 5);
      r.num.textContent = any ? fmt(v.total, 2) : "";
      r.tag.textContent = !any || !top.includes(i) ? "" : top.length > 1 ? "tied" : "recommended";
    });
    sliders.forEach((x, k) => {
      x.input.value = w[k];
      x.out.textContent = fmt(w[k], 2);
    });

    const here = w.every((x, k) => Math.abs(x - ATTRS[k].w) < 1e-9) ? "At the published weights" : "At these weights";
    const best = fmt(val[order[0]].total, 2), ids = top.map((i) => DESIGNS[i].id);
    account.textContent = !any ? "Set a weight above zero to rank the designs."
      : top.length > 1 ? `${here} designs ${list(ids)} tie at value ${best}.`
      : `${here} design ${ids[0]} is recommended, with value ${best}.`;
    svg.setAttribute("aria-label", any
      ? `The seven designs by weighted value, each bar split into its model-based and its measured part: ${order.map((i) => `design ${DESIGNS[i].id}, ${fmt(val[i].total, 2)}`).join("; ")}.`
      : "The seven designs, with every weight at zero.");
  }

  draw();
}
