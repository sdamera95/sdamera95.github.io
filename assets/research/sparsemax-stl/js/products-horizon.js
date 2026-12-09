// Derivative products and the time of one derivative evaluation against the
// horizon, replayed from the public results of paper 2 (Table 2, with the
// five-cell zone's Hessian-vector products of Fig. 6). A product cell of
// Table 2 lists dense AD, the greedy coloring of the prescribed pattern that
// CasADi detects for Sound-LSE and the GMR alike, and the supports' pattern.
// A time cell lists dense AD, Sound-LSE in CasADi, the GMR in CasADi and ours.

import { h, s, logScale, path, load } from "../../common/js/base.js";

const SCENES = { zone: "five-cell zone", circle: "64-cell circle" };
const MATRICES = { jac: "constraint Jacobian", hess: "Hessian of the Lagrangian" };
const SERIES = {
  products: [["dense", "dense AD", "rx-mute", "rx-s-mute"], ["prescribed", "prescribed pattern", "sm-l", "sm-s-l"], ["supports", "supports' pattern", "sm-q", "sm-s-q"]],
  // the GMR goes under Sound-LSE: their Jacobian times nearly coincide
  time: [["dense", "dense AD", "rx-mute", "rx-s-mute"], ["gmr", "GMR", "sm-g", "sm-s-g"], ["lse", "Sound-LSE", "sm-l", "sm-s-l"], ["ours", "ours", "sm-q", "sm-s-q"]],
};

// Table 2 prints dense AD times in s and the others in ms, CasADi's exact
// Hessian in whole ms.
const seconds = (k, v) => (k === "dense" ? v : v / 1000);
const count = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 1 });
const timeText = (m, k, v) => (k === "dense" ? `${v.toFixed(1)} s` : `${m === "hess" && k !== "ours" ? count(v) : v.toFixed(1)} ms`);
const decade = (e, time) => (!time ? count(10 ** e) : e < 0 ? `${10 ** (e + 3)} ms` : `${count(10 ** e)} s`);

const XS = [100, 224, 348];
const TOP = 14, BOT = 192, LEFT = 70, RIGHT = 362, GAP = 13;

function toggles(name, options, onPick) {
  const buttons = options.map(([value, text]) => h("button", { class: "rx-btn", type: "button", style: "white-space: nowrap", text, onclick: () => onPick(value) }));
  const el = h("span", { role: "group", "aria-label": name, style: "display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; color: var(--rx-mute)" }, name, ...buttons);
  const paint = (value) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === value)));
  return { el, paint };
}

// Spread label positions so that neighbours are at least GAP apart, pushing
// down first and then back up from the bottom of the plot.
function spread(ys) {
  const order = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const out = order.map(([y]) => y);
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + GAP);
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], i === out.length - 1 ? BOT : out[i + 1] - GAP);
  const res = [];
  order.forEach(([, i], j) => (res[i] = out[j]));
  return res;
}

export function mount(root) {
  load("results.json", import.meta.url) // paper 2, Table 2
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, data) {
  const T = data.T;
  let scene = "zone", matrix = "hess", mode = "products", ti = 2;

  const svg = s("svg", { viewBox: "0 0 560 232", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const sceneSel = h("select", { "aria-label": "Scene", onchange: () => { scene = sceneSel.value; draw(); } },
    ...Object.entries(SCENES).map(([v, text]) => h("option", { value: v, text })));
  const matrixSel = h("select", { "aria-label": "Matrix", onchange: () => { matrix = matrixSel.value; draw(); } },
    ...Object.entries(MATRICES).map(([v, text]) => h("option", { value: v, text, selected: v === matrix })));
  const show = toggles("Show", [["products", "products"], ["time", "time"]], (v) => { mode = v; draw(); });
  const horizon = toggles("T", T.map((t, i) => [i, String(t)]), (i) => { ti = i; draw(); });

  root.append(svg,
    h("div", { class: "rx-controls" }, h("label", {}, "Scene", sceneSel), h("label", {}, "Matrix", matrixSel), show.el, horizon.el),
    readout);

  function draw() {
    const cell = data.derivatives[scene][matrix];
    const time = mode === "time";
    const series = SERIES[mode]
      .map(([k, name, fill, stroke]) => ({ k, name, fill, stroke, v: cell[mode][k] }))
      .filter((d) => d.v.some((v) => v !== null));
    const pos = (d, v) => (time ? seconds(d.k, v) : v);
    const all = series.flatMap((d) => d.v.filter((v) => v !== null).map((v) => pos(d, v)));
    const e0 = Math.floor(Math.log10(Math.min(...all))), e1 = Math.ceil(Math.log10(Math.max(...all)));
    const y = logScale(10 ** e0, 10 ** e1, BOT, TOP);

    svg.replaceChildren();
    for (let e = e0; e <= e1; e++) {
      svg.append(
        s("line", { x1: LEFT, y1: y(10 ** e), x2: RIGHT, y2: y(10 ** e), class: "rx-s-line", "stroke-width": 1 }),
        s("text", { x: LEFT - 6, y: y(10 ** e), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: decade(e, time) }));
    }
    svg.append(
      s("line", { x1: XS[ti], y1: TOP - 4, x2: XS[ti], y2: BOT, class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "2 3" }),
      s("text", { x: 14, y: (TOP + BOT) / 2, transform: `rotate(-90 14 ${(TOP + BOT) / 2})`, "text-anchor": "middle", class: "rx-mute rx-label",
        text: time ? "time of one evaluation" : matrix === "hess" ? "Hessian-vector products" : "Jacobian products" }),
      s("text", { x: (XS[0] + XS[2]) / 2, y: 226, "text-anchor": "middle", class: "rx-mute rx-label", text: "time steps in the horizon, T" }));
    T.forEach((t, i) => svg.append(s("text", { x: XS[i], y: 208, "text-anchor": "middle", class: i === ti ? "rx-ink rx-head" : "rx-mute rx-label", text: String(t) })));

    const ends = [], early = [];
    for (const d of series) {
      const pts = d.v.map((v, i) => (v === null ? null : [XS[i], y(pos(d, v))])).filter(Boolean);
      svg.append(s("path", { d: path(pts), class: `rx-none ${d.stroke}`, "stroke-width": 1.6 }));
      pts.forEach(([px, py], i) => {
        const r = i === ti ? 4.5 : 3;
        svg.append(d.k === "gmr"
          ? s("rect", { x: px - r - 1.5, y: py - r - 1.5, width: 2 * r + 3, height: 2 * r + 3, class: `rx-surface ${d.stroke}`, "stroke-width": 1.5 })
          : s("circle", { cx: px, cy: py, r, class: d.fill }));
      });
      const last = d.v.length - 1 - [...d.v].reverse().findIndex((v) => v !== null);
      const text = time ? timeText(matrix, d.k, d.v[last]) : count(d.v[last]);
      (last === T.length - 1 ? ends : early).push({ d, text, x: XS[last], y: y(pos(d, d.v[last])) });
    }

    const label = (x, ly, d, text) => s("text", { x, y: ly, "dominant-baseline": "central", class: "rx-label" },
      s("tspan", { class: "rx-ink", text: d.name }), s("tspan", { dx: 5, class: "rx-mute rx-num", text }));
    spread(ends.map((e) => e.y)).forEach((ly, i) => {
      const e = ends[i];
      if (Math.abs(ly - e.y) > 1) svg.append(s("path", { d: `M${e.x + 6} ${e.y}L${e.x + 11} ${ly}`, class: "rx-none rx-s-mute", "stroke-width": 0.8 }));
      svg.append(label(e.x + 13, ly, e.d, e.text));
    });
    // a series that ends before the last horizon is labelled under its last point
    for (const e of early) svg.append(label(e.x + 8, e.y + 12, e.d, e.text));

    const p = cell.products.prescribed[ti], q = cell.products.supports[ti];
    readout.textContent = `T = ${T[ti]} · prescribed pattern / supports' pattern = ${count(p)} / ${count(q)} = ${(p / q).toFixed(1)}`;
    const what = time ? `Time of one evaluation of the ${MATRICES[matrix]}` : `Derivative products of the ${MATRICES[matrix]}`;
    svg.setAttribute("aria-label", `${what} on the ${SCENES[scene]} against the horizon T = ${T.join(", ")}, logarithmic axis. `
      + series.map((d) => `${d.name}: ${d.v.map((v, i) => (v === null ? null : `${time ? timeText(matrix, d.k, v) : count(v)} at ${T[i]}`)).filter(Boolean).join(", ")}`).join("; ") + ".");
    show.paint(mode);
    horizon.paint(ti);
  }

  draw();
}
