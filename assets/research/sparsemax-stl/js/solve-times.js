// Single solves on the five-cell zone, replayed from the public results of
// paper 2: Table 1 on the workstation and Table 7 on the CPU of a Jetson AGX
// Orin. Each bar is one solve as updates of the iterate and seconds; the
// factor divides the shorter Sound-LSE time by ours.

import { h, s, logScale, load } from "../../common/js/base.js";

const BARS = [
  ["lse-qn", "Sound-LSE, quasi-Newton", "sm-l"],
  ["lse-exact", "Sound-LSE, exact Hessian", "sm-l-tint sm-s-l"],
  ["gmr-qn", "GMR, quasi-Newton", "sm-g"],
  ["ours", "ours", "sm-q"],
];
const MACHINES = [["workstation", "workstation"], ["orin", "Jetson AGX Orin"]];
const STARTS = [["previous", "previous solution"], ["hold-up", "after a 16-sample hold-up"]];

const X0 = 162, X1 = 418, TOP = 6, ROW = 30, BAR = 16;
const x = logScale(0.05, 30, X0, X1);

function toggles(name, options, onPick) {
  const buttons = options.map(([value, text]) => h("button", { class: "rx-btn", type: "button", style: "white-space: nowrap", text, onclick: () => onPick(value) }));
  const el = h("span", { role: "group", "aria-label": name, style: "display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; color: var(--rx-mute)" }, name, ...buttons);
  const paint = (value, off = () => false) => buttons.forEach((b, i) => {
    b.setAttribute("aria-pressed", String(options[i][0] === value));
    b.disabled = off(options[i][0]);
  });
  return { el, paint };
}

const updates = (u) => (Array.isArray(u) ? `${u[0]} to ${u[1]} updates` : `${u} updates`);

export function mount(root) {
  load("results.json", import.meta.url) // paper 2, Tables 1 and 7
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, data) {
  let machine = "workstation", T = 200, start = "previous";
  const H = TOP + BARS.length * ROW + 40;

  const svg = s("svg", { viewBox: `0 0 560 ${H}`, role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const comp = toggles("Computer", MACHINES, (v) => { machine = v; draw(); });
  const hor = toggles("T", data.T.map((t) => [t, String(t)]), (v) => { T = v; draw(); });
  const from = toggles("Start", STARTS, (v) => { start = v; if (v === "hold-up") T = 200; draw(); });

  root.append(svg,
    h("div", { class: "rx-controls" }, comp.el, hor.el),
    h("div", { class: "rx-controls", style: "margin-top: 0.4rem" }, from.el),
    readout);

  function draw() {
    const row = data.solves[machine][start === "hold-up" ? "hold-up" : String(T)];
    const base = TOP + BARS.length * ROW;
    svg.replaceChildren();
    for (const v of [0.1, 1, 10]) {
      svg.append(
        s("line", { x1: x(v), y1: TOP - 2, x2: x(v), y2: base + 2, class: "rx-s-line", "stroke-width": 1 }),
        s("text", { x: x(v), y: base + 16, "text-anchor": "middle", class: "rx-mute rx-small", text: `${v} s` }));
    }
    svg.append(
      s("line", { x1: X0, y1: TOP - 2, x2: X0, y2: base + 2, class: "rx-s-mute", "stroke-width": 1 }),
      s("text", { x: (X0 + X1) / 2, y: base + 33, "text-anchor": "middle", class: "rx-mute rx-label", text: "solve time" }));

    const said = [];
    BARS.forEach(([k, name, klass], i) => {
      const y = TOP + i * ROW + (ROW - BAR) / 2, b = row[k];
      svg.append(s("text", { x: X0 - 8, y: y + BAR / 2, "text-anchor": "end", "dominant-baseline": "central", class: `${b ? "rx-ink" : "rx-mute"} rx-label`, text: name }));
      if (!b) {
        // the table's dash
        svg.append(s("text", { x: X0 + 8, y: y + BAR / 2, "dominant-baseline": "central", class: "rx-mute rx-label", text: "–" }));
        return;
      }
      const text = `${updates(b.updates)}, ${b.s.toFixed(2)} s`;
      svg.append(
        s("rect", { x: X0, y, width: x(b.s) - X0, height: BAR, rx: 2, class: klass, "stroke-width": 1.2 }),
        s("text", { x: x(b.s) + 6, y: y + BAR / 2, "dominant-baseline": "central", class: "rx-ink rx-num", text }));
      said.push(`${name}: ${text}`);
    });

    const where = machine === "orin" ? "Jetson AGX Orin" : "workstation";
    const what = start === "hold-up" ? "after a 16-sample hold-up, T = 200" : `from the previous solution, T = ${T}`;
    svg.setAttribute("aria-label", `Single solves on the five-cell zone on the ${where}, ${what}, logarithmic time axis. ${said.join("; ")}.`);
    readout.textContent = `${machine === "orin" ? "Orin" : "workstation"} · ${start === "hold-up" ? "after a hold-up, " : ""}T = ${T} · shorter Sound-LSE time / ours = ${row.factor.toFixed(1)}`;
    comp.paint(machine);
    hor.paint(T, (v) => start === "hold-up" && v !== 200);
    from.paint(start);
  }

  draw();
}
