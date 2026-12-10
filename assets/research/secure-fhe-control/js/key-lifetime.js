// Five formations of 196 agents with the same spectral radius under the same
// flooding, and the time a key lasts on each. Every agent obeys the closed loop
//   x(k+1) − r = ((1 − γ) I − ε L)(x(k) − r) + g(k),
// so the formation's response to the flooding g is ‖H‖₂², a sum over the modes
// of L. It fixes the flooding σ_max that the specification leaves room for, and
// with it the key's decryption budget Q(σ_max).

import { h, s, load, loop, playButton, fmt, lin } from "../../common/js/base.js";
import { math, setMath } from "../../common/js/math.js";

const SIDE = 14, M = SIDE * SIDE;
const FLOOD = 0.015;  // m, the standard deviation every formation receives
const SPACING = 1.2;  // m, between agents where ρ_spec = 0.05 m; re-keying paper, appendix "Mission and Contested Run"
const ENLARGE = 10;
const FILL = 0.98;    // share of ρ_spec² that the flooding and the sensors fill; re-keying paper, Experiments

// ------------------------------------------------------------------
// the graphs: eigenvalues of the Laplacian L and the product L x

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const total = (x) => x.reduce((a, b) => a + b, 0);
const wave = (k, n) => 2 - 2 * Math.cos((2 * Math.PI * k) / n);

function sparse(near) {
  const nb = range(M, near);
  return (x) => x.map((v, i) => nb[i].reduce((a, j) => a + v - x[j], 0));
}

const GRAPHS = {
  "hub-and-spoke": {
    mu: range(M, (k) => (k === 0 ? 0 : k < M - 1 ? 1 : M)),
    lap: (x) => { const S = total(x); return x.map((v, i) => (i ? v - x[0] : M * v - S)); },
  },
  chain: { mu: range(M, (k) => wave(k, 2 * M)), lap: sparse((i) => [i - 1, i + 1].filter((j) => j >= 0 && j < M)) },
  ring: { mu: range(M, (k) => wave(k, M)), lap: sparse((i) => [(i + M - 1) % M, (i + 1) % M]) },
  torus: {
    mu: range(M, (k) => wave(k % SIDE, SIDE) + wave(Math.floor(k / SIDE), SIDE)),
    lap: sparse((i) => {
      const c = i % SIDE, r = i - c;
      return [r + ((c + 1) % SIDE), r + ((c + SIDE - 1) % SIDE), (i + SIDE) % M, (i + M - SIDE) % M];
    }),
  },
  complete: {
    mu: range(M, (k) => (k ? M : 0)),
    lap: (x) => { const S = total(x); return x.map((v) => M * v - S); },
  },
};

// The balanced step, the spectral radius and ‖H‖₂²/M of every graph, beside its
// error bound B and sensor error ϱ (re-keying paper, the table of the five topologies).
export function design(fleet) {
  return fleet.graphs.map(({ graph, varrho, B }) => {
    const { mu, lap } = GRAPHS[graph], a = 1 - fleet.gamma;
    const moving = mu.slice().sort((p, q) => p - q).slice(1);
    const eps = (2 * a) / (moving[0] + moving[M - 2]);
    const H2 = total(moving.map((m) => 1 / (1 - (a - eps * m) ** 2))) / M;
    const radius = Math.max(...mu.map((m) => Math.abs(a - eps * m)));
    const sigmaMax = (spec) => Math.sqrt((FILL * spec ** 2 - varrho ** 2) / H2);
    // c_f = 24 M n, the values released in a cycle times 24; re-keying paper, the decryption budget
    const cycles = (spec) => sigmaMax(spec) ** 2 / (24 * M * fleet.n * 2 ** fleet.nu * B ** 2);
    const step = (x, g) => { const Lx = lap(x); return x.map((v, i) => a * v - eps * Lx[i] + g[i]); };
    return { graph, eps, H2, radius, sigmaMax, cycles, step };
  });
}

export const flooding = () => range(M, () => FLOOD * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()));

export const centred = (x) => { const c = total(x) / M; return x.map((v) => v - c); };

// ------------------------------------------------------------------
// a small drawing of each graph

const circle = (n, r = 9) => range(n, (i) => [12 + r * Math.sin((2 * Math.PI * i) / n), 12 - r * Math.cos((2 * Math.PI * i) / n)]);
const pairs = (p) => p.flatMap((a, i) => p.slice(i + 1).map((b) => [a, b]));
const ICONS = {
  chain: () => { const p = range(4, (i) => [3 + 6 * i, 12]); return [p, [[p[0], p[3]]]]; },
  ring: () => { const p = circle(7); return [p, p.map((a, i) => [a, p[(i + 1) % 7]])]; },
  torus: () => [range(9, (i) => [6 + 6 * (i % 3), 6 + 6 * Math.floor(i / 3)]), [6, 12, 18].flatMap((v) => [[[v, 1], [v, 23]], [[1, v], [23, v]]])],
  "hub-and-spoke": () => { const p = circle(7); return [[[12, 12], ...p], p.map((a) => [[12, 12], a])]; },
  complete: () => { const p = circle(5, 10); return [p, pairs(p)]; },
};

export function graphIcon(name) {
  const [nodes, edges] = ICONS[name]();
  return s("svg", { viewBox: "0 0 24 24", class: "fc-key-lifetime-icon", "aria-hidden": "true" },
    edges.map(([a, b]) => s("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "rx-s-ink", "stroke-width": 1.1 })),
    nodes.map(([x, y]) => s("circle", { cx: x, cy: y, r: 2, class: "rx-ink" })));
}

// ------------------------------------------------------------------
// the figure

const X0 = 88, ROW = 15, BAR = 10, AXIS = 5 * ROW + 1;
const span = (hours) => (hours < 0.99 ? `${Math.round(60 * hours)} min` : `${fmt(hours, hours < 9.95 ? 1 : 0)} h`);

export async function mount(root) {
  const fleet = await load("fleet.json", import.meta.url);
  const D = design(fleet);
  const cm = (d) => fmt(100 * FLOOD * Math.sqrt(d.H2), 1);

  // both position axes of each formation, started in the steady state
  const state = D.map(() => [Array(M).fill(0), Array(M).fill(0)]);
  const advance = () => {
    const g = [flooding(), flooding()];
    state.forEach((x, i) => { state[i] = x.map((v, axis) => D[i].step(v, g[axis])); });
  };
  for (let k = 0; k < 200; k++) advance();

  const canvases = D.map((d) => h("canvas", { role: "img", "aria-label": `${d.graph}: 196 agents in a block of 14 by 14, displaced by ${cm(d)} cm RMS per axis under the flooding` }));
  const svg = s("svg", { role: "img", style: "--rx-minw: 0" });
  const ctl = loop(root, () => { advance(); paint(); }, 1000 * fleet.dt);
  const spec = h("input", { type: "range", min: 0.05, max: 0.16, step: 0.01, value: fleet.spec, oninput: () => bars() });
  const specMath = h("span", { class: "rx-math" });
  const account = h("p", { class: "rx-account" });

  root.append(
    h("p", { class: "rx-lede" }, "196 agents, the same flooding ", math(`\\sigma=${fmt(100 * FLOOD, 1)}\\ \\mathrm{cm}`), ", the same spectral radius ", math(`\\rho_{\\mathrm{cl}}=${fmt(D[0].radius)}`), `, displacements ×${ENLARGE}`),
    h("div", { class: "fc-key-lifetime-fleets" }, D.map((d, i) => h("div", {},
      h("div", { class: "fc-key-lifetime-name" }, graphIcon(d.graph), d.graph),
      canvases[i],
      h("div", { class: "fc-key-lifetime-h2", text: d.H2.toPrecision(3) })))),
    h("p", { class: "fc-key-lifetime-label fc-key-lifetime-mid" }, "response to flooding ", math("\\lVert H\\rVert_2^2/M")),
    h("p", { class: "fc-key-lifetime-label" }, "Key lifetime ", math("Q(\\sigma_{\\max})"), ", one key after another"),
    svg,
    h("div", { class: "rx-controls" }, playButton(ctl, "formations"), h("label", { class: "fc-key-lifetime-spec" }, "specification ", spec, specMath)),
    account);

  // ------------------------------------------------------------------
  // the formations

  let ink;
  const colours = () => { const c = getComputedStyle(root); ink = { agent: c.getPropertyValue("--fc-p"), slot: c.getPropertyValue("--rx-mute") }; };

  function paint() {
    canvases.forEach((cv, i) => {
      const w = cv.clientWidth, dpr = window.devicePixelRatio || 1, px = Math.round(w * dpr);
      if (cv.width !== px) cv.width = cv.height = px;
      const c = cv.getContext("2d"), pitch = w / SIDE, scale = (ENLARGE * pitch) / SPACING;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, w);
      const [x, y] = state[i].map(centred);
      const at = range(M, (j) => {
        const sx = ((j % SIDE) + 0.5) * pitch, sy = (Math.floor(j / SIDE) + 0.5) * pitch;
        return [sx, sy, sx + scale * x[j], sy + scale * y[j]];
      });
      c.strokeStyle = ink.slot;
      c.lineWidth = 0.8;
      c.beginPath();
      for (const [sx, sy, ax, ay] of at) { c.moveTo(sx, sy); c.lineTo(ax, ay); }
      c.stroke();
      c.fillStyle = ink.agent;
      for (const [, , ax, ay] of at) { c.beginPath(); c.arc(ax, ay, 0.21 * pitch, 0, 2 * Math.PI); c.fill(); }
    });
  }

  // ------------------------------------------------------------------
  // the keys

  function bars() {
    // a narrower drawing on a phone keeps its text readable
    const W = root.clientWidth < 480 ? 340 : 560, X1 = W - 64;
    svg.setAttribute("viewBox", `0 0 ${W} ${AXIS + 13}`);
    const rho = +spec.value, life = D.map((d) => (d.cycles(rho) * fleet.dt) / 3600);
    // the axis doubles until it holds the longest lifetime
    const end = 2 ** Math.max(2, Math.ceil(Math.log2(Math.max(...life)))), x = lin(0, end, X0, X1);
    svg.replaceChildren(...range(5, (i) => (i * end) / 4).map((t) => s("g", {},
      s("line", { x1: x(t), x2: x(t), y1: 0, y2: AXIS, class: "rx-s-line", "stroke-width": 1 }),
      s("text", { x: x(t), y: AXIS + 11, "text-anchor": "middle", class: "rx-mute rx-small", text: t ? `${t} h` : "0" }))));
    D.forEach((d, i) => {
      const y = i * ROW + 2, mid = y + BAR / 2;
      svg.append(s("text", { x: X0 - 8, y: mid, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label", text: d.graph }));
      for (let k = 0; k * life[i] < end; k++) {
        // a key still in use at the end of the axis runs past its last line
        const a = x(k * life[i]), b = (k + 1) * life[i] > end ? X1 + 7 : x((k + 1) * life[i]);
        svg.append(s("rect", { x: a, y, width: b - a - 2, height: BAR, rx: 1, class: k ? "fc-k-tint" : "fc-k" }));
      }
      svg.append(s("text", { x: X1 + 12, y: mid, "dominant-baseline": "central", class: "rx-ink rx-label", "font-weight": 500, text: span(life[i]) }));
    });
    setMath(specMath, `\\rho_{\\mathrm{spec}}=${fmt(rho)}\\ \\mathrm{m}`);
    account.textContent = `At a ${fmt(100 * rho, 0)} cm specification a key lasts ${span(life[0])} on the hub-and-spoke and ${span(life[4])} on the complete graph.`;
    spec.setAttribute("aria-valuetext", `${fmt(rho)} m`);
    svg.setAttribute("aria-label", `Key lifetime at a specification of ${fmt(rho)} m: ${D.map((d, i) => `${d.graph} ${span(life[i])}`).join(", ")}.`);
  }

  colours();
  new MutationObserver(() => { colours(); paint(); }).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  new ResizeObserver(() => { paint(); bars(); }).observe(canvases[0]);
}
