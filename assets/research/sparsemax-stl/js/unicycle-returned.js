// Trajectories returned by the augmented Lagrangian method from S1 (paper 1,
// Section V-A, Table I and Fig. 4b): effort minimized with every conjunct's
// smoothed robustness at least c, 400 updates, eps = 0.1 m per node. The exact
// robustness is measured on the returned trajectories.

import { h, s, uid, loop, playButton, lin, path, load, fmt } from "../../common/js/base.js";

const MEASURES = [
  { key: "plain", name: "plain LSE", line: "sm-s-l", fill: "sm-l", dash: "5 3" },
  { key: "sound", name: "sound LSE", line: "sm-s-l", fill: "sm-l" },
  { key: "gmr01", name: "GMR (0, 1)", line: "sm-s-p", fill: "sm-p" },
  { key: "gmr10", name: "GMR (−10, 10)", line: "sm-s-g", fill: "sm-g" },
  { key: "sparsemax", name: "sparsemax", line: "sm-s-q", fill: "sm-q" },
];
// the four disks of paper 1, Fig. 4a: centre x, centre y, radius (m), and where the name goes
const REGIONS = [
  { name: "Red", c: [3, 4.5], r: 1.4, at: [3.25, 4.5], shade: "sm-shade-strong" },
  { name: "Green", c: [5.6, 7.6], r: 1, at: [5.75, 7.95], shade: "sm-shade" },
  { name: "Blue", c: [8.3, 2.6], r: 1, at: [8.3, 2.2], shade: "sm-shade" },
  { name: "Obstacle", c: [6.7, 4.3], r: 0.6, at: [6.7, 3.35], shade: "sm-shade-strong" },
];
const H = 0.1; // sampling period, s

// workspace on the left, distance from Red on the right
const MX = 34, MY = 8, MS = 214;
const mx = lin(0, 10, MX, MX + MS), my = lin(0, 10, MY + MS, MY);
const PX0 = 306, PX1 = 552, PY0 = 8, PY1 = MY + MS;
const D0 = -0.1, D1 = 0.5;
const dy = lin(D0, D1, PY1, PY0);

// Exact robustness as Table I prints it: values in (0, 0.001) as <0.001.
const rho = (x) => (x > 0 && x < 0.001 ? "<0.001" : fmt(x, 3));

export function mount(root) {
  load("unicycle.json", import.meta.url).then((data) => build(root, data));
}

function build(root, data) {
  const B1 = data.b1, END = data.S1.x.length - 1;
  const tx = lin(0, B1 * H, PX0, PX1);
  let key = "sparsemax", c = "0", t = 0;
  const level = () => (c === "0" ? "0" : "0.2 m");

  const svg = s("svg", { viewBox: "0 0 560 270", role: "img" });
  const clip = uid("sm-unicycle-clip");
  const layer = s("g", {});
  const readout = h("div", { class: "rx-readout" });

  const measureIn = h("select", { "aria-label": "Robustness measure", onchange: () => { key = measureIn.value; draw(); } },
    ...MEASURES.map((m) => h("option", { value: m.key, text: m.name })));
  measureIn.value = key;
  const levelIn = h("select", { "aria-label": "Constraint level c", onchange: () => { c = levelIn.value; draw(); } },
    h("option", { value: "0", text: "0" }), h("option", { value: "0.2", text: "0.2 m" }));
  const scrub = h("input", { type: "range", min: 0, max: END, step: 1, value: 0, "aria-label": "Time",
    oninput: () => { halt(); t = Number(scrub.value); draw(); } });

  const ctl = loop(root, () => { t = t >= END ? 0 : t + 1; draw(); }, 40);
  const play = playButton(ctl, "the returned trajectory");
  const halt = () => { if (ctl.playing) play.click(); };

  root.append(svg,
    h("div", { class: "rx-controls" },
      h("label", {}, "Measure", measureIn),
      h("label", {}, "c", levelIn),
      play,
      h("label", {}, "Time", scrub)),
    readout);

  // the fixed parts of both panels
  svg.append(
    s("defs", {}, s("clipPath", { id: clip }, s("rect", { x: PX0, y: PY0, width: PX1 - PX0, height: PY1 - PY0 }))),
    s("rect", { x: MX, y: MY, width: MS, height: MS, class: "rx-none rx-s-line", "stroke-width": 1 }));
  for (const g of REGIONS) {
    svg.append(s("circle", { cx: mx(g.c[0]), cy: my(g.c[1]), r: (g.r * MS) / 10, class: g.shade }));
  }
  for (const g of REGIONS) {
    svg.append(s("text", { x: mx(g.at[0]), y: my(g.at[1]), "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-small", text: g.name }));
  }
  for (const v of [0, 5, 10]) {
    svg.append(
      s("text", { x: mx(v), y: MY + MS + 13, "text-anchor": "middle", class: "rx-mute rx-small", text: String(v) }),
      s("text", { x: MX - 5, y: my(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: String(v) }));
  }
  svg.append(
    s("text", { x: MX + MS / 2, y: MY + MS + 28, "text-anchor": "middle", class: "rx-ink rx-label", text: "x (m)" }),
    s("text", { x: 10, y: MY + MS / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${MY + MS / 2})`, class: "rx-ink rx-label", text: "y (m)" }),
    s("path", { d: path(data.S1.x.map((x, i) => [mx(x), my(data.S1.y[i])])), class: "rx-none rx-s-mute", "stroke-width": 1.2, "stroke-dasharray": "1.5 2.5" }),
    s("circle", { cx: mx(data.S1.x[0]), cy: my(data.S1.y[0]), r: 2.8, class: "rx-ink" }),
    s("text", { x: mx(data.S1.x[0]) + 7, y: my(data.S1.y[0]), "dominant-baseline": "central", class: "rx-mute rx-small", text: "start" }));

  // window I1 of the until, inside Red, the boundary, and the axes of the right plot
  const a1 = tx(data.a1 * H);
  svg.append(
    s("rect", { x: a1, y: PY0, width: PX1 - a1, height: PY1 - PY0, class: "sm-shade" }),
    s("text", { x: (a1 + PX1) / 2, y: PY0 + 10, "text-anchor": "middle", class: "rx-mute rx-small", text: "I₁" }),
    s("rect", { x: PX0, y: dy(0), width: PX1 - PX0, height: PY1 - dy(0), class: "sm-shade" }),
    s("text", { x: PX0 + 5, y: PY1 - 6, class: "rx-mute rx-small", text: "inside Red" }));
  for (const v of [-0.1, 0.1, 0.2, 0.3, 0.4, 0.5]) {
    svg.append(s("line", { x1: PX0, y1: dy(v), x2: PX1, y2: dy(v), class: "rx-s-line", "stroke-width": 0.6 }));
  }
  svg.append(
    s("line", { x1: PX0, y1: dy(0), x2: PX1, y2: dy(0), class: "rx-s-ink", "stroke-width": 1 }),
    s("text", { x: a1 - 6, y: dy(0) - 5, "text-anchor": "end", class: "rx-mute rx-small", text: "Red's boundary" }),
    s("rect", { x: PX0, y: PY0, width: PX1 - PX0, height: PY1 - PY0, class: "rx-none rx-s-line", "stroke-width": 1 }));
  for (const v of [-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
    svg.append(s("text", { x: PX0 - 5, y: dy(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: fmt(v, 1) }));
  }
  for (const v of [0, 5, 10, 15, 20, 25]) {
    svg.append(s("text", { x: tx(v), y: PY1 + 13, "text-anchor": "middle", class: "rx-mute rx-small", text: String(v) }));
  }
  svg.append(
    s("text", { x: (PX0 + PX1) / 2, y: PY1 + 28, "text-anchor": "middle", class: "rx-ink rx-label", text: "time (s)" }),
    s("text", { x: 268, y: (PY0 + PY1) / 2, "text-anchor": "middle", transform: `rotate(-90 268 ${(PY0 + PY1) / 2})`, class: "rx-ink rx-label", text: "distance from Red (m)" }),
    layer);

  // legend: a short sample of each line
  let lx = 34;
  const entry = (name, attrs) => {
    svg.append(
      s("line", { x1: lx, y1: 262, x2: lx + 18, y2: 262, ...attrs }),
      s("text", { x: lx + 23, y: 262, "dominant-baseline": "central", class: "rx-ink rx-small", text: name }));
    lx += 30 + name.length * 5.2;
  };
  entry("S₁", { class: "rx-s-mute", "stroke-width": 1.4, "stroke-dasharray": "1.5 2.5" });
  for (const m of MEASURES) entry(m.name, { class: m.line, "stroke-width": 2, "stroke-dasharray": m.dash });

  const red = (pts) => path(pts.slice(0, B1 + 1).map((d, i) => [tx(i * H), dy(d)]));

  function draw() {
    const runs = data.runs[c], run = runs[key], m = MEASURES.find((q) => q.key === key);
    layer.replaceChildren();
    const curves = s("g", { "clip-path": `url(#${clip})` },
      s("path", { d: red(data.S1.red), class: "rx-none rx-s-mute", "stroke-width": 1.2, "stroke-dasharray": "1.5 2.5" }));
    // the selected measure is drawn last, on top and wider
    for (const q of [...MEASURES.filter((q) => q.key !== key), m]) {
      const on = q.key === key;
      curves.append(s("path", { d: red(runs[q.key].red), class: `rx-none ${q.line}`, "stroke-width": on ? 2.2 : 1.1, "stroke-opacity": on ? 1 : 0.45, "stroke-dasharray": q.dash }));
    }
    const d = run.red[t];
    curves.append(
      s("line", { x1: tx(t * H), y1: PY0, x2: tx(t * H), y2: PY1, class: "rx-s-ink", "stroke-width": 0.8 }),
      s("circle", { cx: tx(t * H), cy: dy(d), r: 3.5, class: m.fill, stroke: "var(--rx-surface)", "stroke-width": 1.2 }));
    layer.append(curves,
      s("path", { d: path(run.x.map((x, i) => [mx(x), my(run.y[i])])), class: `rx-none ${m.line}`, "stroke-width": 1.6, "stroke-dasharray": m.dash }),
      s("circle", { cx: mx(run.x[t]), cy: my(run.y[t]), r: 4.5, class: m.fill, stroke: "var(--rx-surface)", "stroke-width": 1.5 }));
    svg.setAttribute("aria-label", `Workspace with Red, Green, Blue and the Obstacle, the initial trajectory S₁ and the trajectory returned under ${m.name} at c = ${level()}; distance from Red against time for the five returned trajectories. Exact robustness of the ${m.name} trajectory ${rho(run.rho)}.`);
    scrub.value = t;
    // no break inside an entry, so that a narrow column wraps between measures
    const list = MEASURES.map((q) => `${q.name} ${rho(runs[q.key].rho)}`.replaceAll(" ", "\u00a0")).join(" · ");
    readout.replaceChildren(
      h("div", {}, h("span", { class: "rx-dim", text: "t " }), `${fmt(t * H, 1)} s`, h("span", { class: "rx-dim", text: " · distance from Red " }), `${fmt(d, 3)} m`),
      h("div", {}, h("span", { class: "rx-dim", text: `exact ρ at c = ${level()}: ` }), list));
  }

  // Under reduced motion the figure opens at the selected trajectory's closest approach to Red.
  const first = data.runs[c][key].red.slice(0, B1 + 1);
  t = first.indexOf(Math.min(...first));
  draw();
}
