// The until conjunct of the manipulator on its violating initial trajectories
// at ε = 0.2. Left: the weight of each measure's gradient on the samples inside
// the zone against the horizon, or the norm of the part of the torque gradient
// that passes through those samples. Right: the value each measure reports for
// the conjunct at H = 10 s against the exact value. The numbers are paper 1's
// (Tables II and VI, Figs. 5 and 7).

import { h, s, lin, logScale, path, load } from "../../common/js/base.js";

// Series styles, shared with the first-update figure.
export const SERIES = {
  sparsemax: { name: "sparsemax", c: "q", shape: "circle" },
  lse: { name: "sound LSE", c: "l", shape: "square" },
  "lse-plain": { name: "plain LSE", c: "l", shape: "square", plain: true },
  gmr10: { name: "GMR (−10, 10)", c: "g", shape: "diamond" },
  gmr01: { name: "GMR (0, 1)", c: "p", shape: "triangle" },
};
export const DASH = "5 3";

// Filled in the series colour; the plain LSE is hollow, its line dashed.
export function marker(key, x, y, r = 3.6) {
  const { c, shape, plain } = SERIES[key];
  const at = plain
    ? { class: `rx-surface sm-s-${c}`, "stroke-width": 1.4 }
    : { class: `sm-${c}`, stroke: "var(--rx-surface)", "stroke-width": 0.8 };
  if (shape === "circle") return s("circle", { cx: x, cy: y, r, ...at });
  if (shape === "square") return s("rect", { x: x - 0.9 * r, y: y - 0.9 * r, width: 1.8 * r, height: 1.8 * r, ...at });
  const pts = shape === "diamond" ? [[0, -1.3], [1.15, 0], [0, 1.3], [-1.15, 0]] : [[0, -1.3], [1.2, 0.85], [-1.2, 0.85]];
  return s("polygon", { points: pts.map(([a, b]) => `${(x + a * r).toFixed(2)},${(y + b * r).toFixed(2)}`).join(" "), ...at });
}

// A value as the paper prints it, with a true minus sign.
export const printed = (t) => String(t).replace("-", "−");

// Weights to three decimals, or four below 0.01, as Table VI and Fig. 5 print them.
const w3 = (x) => x.toFixed(x >= 0.01 ? 3 : 4);

const KEYS = ["sparsemax", "lse", "gmr10", "gmr01"];
const NAME = { sparsemax: "sparsemax", lse: "LSE", gmr10: "GMR (−10, 10)", gmr01: "GMR (0, 1)" };
const LANES = ["lse-plain", "lse", "gmr01", "gmr10", "sparsemax"];
const HORIZONS = [10, 20, 40, 80]; // paper 1, Table VI

const PX0 = 44, PX1 = 212, PY0 = 38, PY1 = 196;
const SX0 = 350, SX1 = 550;
const hx = logScale(8.6, 92, PX0, PX1);
const MODES = {
  weight: { y: logScale(0.001, 1.6, PY1, PY0), ticks: [[0.001, "0.001"], [0.01, "0.01"], [0.1, "0.1"], [1, "1"]], head: "weight on the samples inside the zone" },
  norm: { y: logScale(0.01, 30, PY1, PY0), ticks: [[0.01, "0.01"], [0.1, "0.1"], [1, "1"], [10, "10"]], head: "torque gradient through the samples inside the zone" },
};

export function mount(root) {
  let d = null, mode = "weight", at = 10;

  const svg = s("svg", { viewBox: "0 0 560 234", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const pick = h("select", { "aria-label": "Horizon", onchange: () => { at = Number(pick.value); draw(); } },
    ...HORIZONS.map((v) => h("option", { value: v, text: `${v} s` })));
  const toggle = h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", text: "torque gradient", onclick: () => {
    mode = mode === "weight" ? "norm" : "weight";
    // paper 1, Table II gives the norm at 10 and 80 s
    if (mode === "norm" && d && !d.norm.horizon.includes(at)) at = at < 30 ? 10 : 80;
    draw();
  } });
  root.append(svg, h("div", { class: "rx-controls" }, h("label", {}, "horizon", pick), toggle), readout);

  // Values of the current quantity: [horizon, number, text] per point.
  function points(k) {
    if (mode === "weight") return d.weight.horizon.map((t, i) => [t, d.weight.measured[k][i], w3(d.weight.measured[k][i])]);
    return d.norm.horizon.map((t, i) => [t, Number(d.norm[k][i]), d.norm[k][i]]);
  }

  function drawPlot() {
    const { y, ticks, head } = MODES[mode];
    svg.append(s("text", { x: 0, y: 12, class: "rx-ink rx-label", text: head }));
    for (const [v, t] of ticks) {
      svg.append(
        s("line", { x1: PX0, x2: PX1, y1: y(v), y2: y(v), class: "rx-s-line", "stroke-width": 0.8 }),
        s("text", { x: PX0 - 6, y: y(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: t }));
    }
    for (const t of HORIZONS) svg.append(s("text", { x: hx(t), y: PY1 + 13, "text-anchor": "middle", class: "rx-mute rx-small", text: t }));
    svg.append(
      s("text", { x: (PX0 + PX1) / 2, y: PY1 + 30, "text-anchor": "middle", class: "rx-mute rx-small", text: "horizon H (s)" }),
      s("line", { x1: hx(at), x2: hx(at), y1: PY0, y2: PY1, class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "2 3" }));
    if (mode === "weight") {
      for (const k of KEYS) {
        svg.append(s("path", { d: path(d.weight.horizon.map((t, i) => [hx(t), y(d.weight.closed[k][i])])), class: `rx-none sm-s-${SERIES[k].c}`, "stroke-width": 1.3 }));
      }
    }
    for (const k of KEYS) {
      const pts = points(k), [, last, text] = pts[pts.length - 1];
      for (const [t, v] of pts) svg.append(marker(k, hx(t), y(v), t === at ? 4.8 : 3.4));
      svg.append(s("text", { x: PX1 + 8, y: y(last), "dominant-baseline": "central", class: "rx-ink rx-small" },
        `${NAME[k]} `, s("tspan", { class: "rx-num", text })));
    }
    // what the marks and lines are
    const ly = 26;
    svg.append(s("circle", { cx: 3, cy: ly, r: 3, class: "rx-mute" }),
      s("text", { x: 10, y: ly, "dominant-baseline": "central", class: "rx-mute rx-small", text: "measured" }));
    if (mode === "weight") {
      svg.append(s("line", { x1: 58, x2: 74, y1: ly, y2: ly, class: "rx-s-mute", "stroke-width": 1.3 }),
        s("text", { x: 78, y: ly, "dominant-baseline": "central", class: "rx-mute rx-small", text: "closed form" }));
    }
  }

  function drawStrip() {
    const v = d.value, ex = Number(v.exact), x = lin(-0.24, 0.06, SX0, SX1);
    svg.append(
      s("text", { x: SX0, y: 12, class: "rx-ink rx-label", text: "value at H = 10 s" }),
      s("rect", { x: x(0), y: PY0 + 2, width: SX1 - x(0), height: PY1 - PY0 - 2, class: "sm-shade" }),
      s("line", { x1: x(0), x2: x(0), y1: PY0 + 2, y2: PY1, class: "rx-s-mute", "stroke-width": 0.8 }),
      s("line", { x1: x(ex), x2: x(ex), y1: PY0 + 2, y2: PY1, class: "rx-s-ink", "stroke-width": 1.3 }),
      s("text", { x: x(ex), y: PY0 - 3, "text-anchor": "middle", class: "rx-ink rx-small" }, "exact ", s("tspan", { class: "rx-num", text: printed(v.exact) })));
    LANES.forEach((k, i) => {
      const ly = PY0 + 14 + i * 30, val = Number(v[k]);
      svg.append(
        s("text", { x: SX0, y: ly, class: "rx-ink rx-small" }, `${SERIES[k].name} `, s("tspan", { class: "rx-num", text: printed(v[k]) })),
        s("line", { x1: x(ex), x2: x(val), y1: ly + 11, y2: ly + 11, class: `sm-s-${SERIES[k].c}`, "stroke-width": 1.6, "stroke-dasharray": SERIES[k].plain ? DASH : null }),
        marker(k, x(val), ly + 11));
    });
    svg.append(s("line", { x1: SX0, x2: SX1, y1: PY1, y2: PY1, class: "rx-s-mute", "stroke-width": 0.8 }));
    for (const [t, label] of [[-0.2, "−0.2"], [-0.1, "−0.1"], [0, "0"]]) {
      svg.append(s("line", { x1: x(t), x2: x(t), y1: PY1, y2: PY1 + 3, class: "rx-s-mute", "stroke-width": 0.8 }),
        s("text", { x: x(t), y: PY1 + 13, "text-anchor": "middle", class: "rx-mute rx-small", text: label }));
    }
    svg.append(s("text", { x: SX0, y: PY1 + 30, class: "rx-mute rx-small", text: "violated" }),
      s("text", { x: SX1, y: PY1 + 30, "text-anchor": "end", class: "rx-mute rx-small", text: "satisfied" }));
  }

  function draw() {
    if (!d) return;
    svg.replaceChildren();
    drawPlot();
    drawStrip();
    toggle.setAttribute("aria-pressed", String(mode === "norm"));
    for (const o of pick.options) o.disabled = mode === "norm" && !d.norm.horizon.includes(Number(o.value));
    pick.value = at;
    const row = (k) => { const p = points(k).find(([t]) => t === at); return `${NAME[k]} ${p[2]}`; };
    readout.replaceChildren(h("span", { class: "rx-dim", text: `H = ${at} s · ` }), KEYS.map(row).join(" · "));
    const span = (k) => { const p = points(k); return `${NAME[k]} ${p[0][2]} at 10 s and ${p[p.length - 1][2]} at 80 s`; };
    svg.setAttribute("aria-label", `${MODES[mode].head} against the horizon: ${KEYS.map(span).join(", ")}. `
      + `Value of the until conjunct at H = 10 s against the exact ${printed(d.value.exact)}: `
      + `${LANES.map((k) => `${SERIES[k].name} ${printed(d.value[k])}`).join(", ")}.`);
  }

  load("manipulator.json", import.meta.url).then((data) => { d = data; draw(); })
    .catch(() => root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not be loaded." })));
}
