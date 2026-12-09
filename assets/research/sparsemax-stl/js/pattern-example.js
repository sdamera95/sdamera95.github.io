// The worked example of paper 2 (Appendix C.1): φ = F[1,2] μ ∧ G[0,1] ¬ν at
// t = 1, states x_t = (a_t, b_t, c_t), g_μ = a + b and g_ν = b + c. The
// specification fixes the static pattern of the Jacobian of (y_F, y_G, y_φ);
// the supports of the three smoothed nodes select the active pattern inside
// it, and rows whose marked columns are disjoint share one reverse product.

import { h, s, fmt, clamp } from "../../common/js/base.js";
import { node, sparsemax, band } from "./ops.js";

const START = [[0, -1, 0], [1, 1, -4], [0.5, 0, 0]]; // paper 2, Eq. (17)
const GAMMA = 1; // paper 2, Appendix C.1: γ = 1 at every node
const LIP = 2; // paper 2, Appendix C.3: every node input is 2-Lipschitz in the infinity norm
const LO = -5, HI = 5;
const SPECS = {
  sparsemax: { name: "sparsemax", gamma: GAMMA },
  lse: { name: "lse", eps: band(2, GAMMA) }, // the same worst-case error per node, paper 2, Eq. (12)
};
const NAMES = { sparsemax: "sparsemax", lse: "Sound-LSE" };
const SUB = ["₁", "₂", "₃"];
const COLS = [0, 1, 2].flatMap((t) => ["a", "b", "c"].map((c) => c + SUB[t]));
const ROWS = ["F", "G", "φ"];

// The four leaves at t = 1: the sample they read, the coordinates of g
// (0 = a, 1 = b, 2 = c) and the sign of the literal.
const LEAVES = [
  { t: 2, cols: [0, 1], sign: 1, pred: "μ" },
  { t: 3, cols: [0, 1], sign: 1, pred: "μ" },
  { t: 1, cols: [1, 2], sign: -1, pred: "ν" },
  { t: 2, cols: [1, 2], sign: -1, pred: "ν" },
];
const column = (l, c) => 3 * (l.t - 1) + c;

const union = (sets) => new Set(sets.flatMap((q) => [...q]));

export function evaluate(x, spec) {
  const z = LEAVES.map((l) => l.sign * (x[l.t - 1][l.cols[0]] + x[l.t - 1][l.cols[1]]));
  const F = node("max", [z[0], z[1]], spec);
  const G = node("min", [z[2], z[3]], spec);
  const R = node("min", [F.value, G.value], spec);
  const exact = node("min", [node("max", [z[0], z[1]], { name: "exact" }).value, node("min", [z[2], z[3]], { name: "exact" }).value], { name: "exact" }).value;

  const grad = LEAVES.map((l) => {
    const g = new Array(9).fill(0);
    for (const c of l.cols) g[column(l, c)] = l.sign;
    return g;
  });
  const mix = (w, a, b) => a.map((v, i) => w[0] * v + w[1] * b[i]);
  const jF = mix(F.weights, grad[0], grad[1]), jG = mix(G.weights, grad[2], grad[3]);
  const J = [jF, jG, mix(R.weights, jF, jG)];

  // Static sets are unions over all children, active sets unions over the support.
  const D = LEAVES.map((l) => new Set(l.cols.map((c) => column(l, c))));
  const keep = (w, a, b) => union([a, b].filter((_, i) => w[i] > 0));
  const stat = [union([D[0], D[1]]), union([D[2], D[3]])];
  stat.push(union(stat));
  const act = [keep(F.weights, D[0], D[1]), keep(G.weights, D[2], D[3])];
  act.push(keep(R.weights, act[0], act[1]));

  // Path weight from the root to each leaf.
  const P = [R.weights[0] * F.weights[0], R.weights[0] * F.weights[1], R.weights[1] * G.weights[0], R.weights[1] * G.weights[1]];
  return { z, F, G, R, exact, J, stat, act, P };
}

// Margin of a sparsemax node: the smallest distance of a signed child value
// to the threshold (paper 2, Lemma 1).
function margin(kind, z) {
  const u = kind === "max" ? z : z.map((v) => -v);
  const { theta } = sparsemax(u, GAMMA);
  return Math.min(...u.map((v) => Math.abs(v - theta)));
}

export function margins(e) {
  const eta = [margin("max", [e.z[0], e.z[1]]), margin("min", [e.z[2], e.z[3]]), margin("min", [e.F.value, e.G.value])];
  return { eta, radius: Math.min(...eta) / (2 * LIP) };
}

// Greedy row coloring: a row joins the first group none of whose rows shares
// a marked column with it.
export function groups(sets) {
  const out = [];
  sets.forEach((q, r) => {
    const g = out.find((rows) => rows.every((o) => ![...sets[o]].some((c) => q.has(c))));
    if (g) g.push(r); else out.push([r]);
  });
  return out;
}

// Dyadic values print as fractions, as the paper prints them.
function num(x, maxQ = 64, d = 3) {
  for (let q = 1; q <= maxQ; q *= 2) {
    const n = Math.round(x * q);
    if (Math.abs(x * q - n) < 1e-9) return (q === 1 ? `${n}` : `${n}/${q}`).replace("-", "−");
  }
  if (Math.abs(x) < 0.5 * 10 ** -d) return x.toExponential(0).replace(/-/g, "−");
  return fmt(x, d);
}

// SVG text whose odd parts are subscripts.
function sub(attrs, ...parts) {
  return s("text", attrs, ...parts.map((p, i) => s("tspan", { dy: i % 2 ? 3 : i > 0 ? -3 : null, "font-size": i % 2 ? 9.5 : null, text: p })));
}

const TREE = { R: [118, 21], F: [60, 86], G: [178, 86] };
const LEAF_X = [28, 88, 150, 208], LEAF_Y = 154, BOX_W = 92, BOX_H = 30;
const GX = 280, GY = 34, CW = 27, CH = 22;
const gx = (j) => GX + j * (CW + 2) + Math.floor(j / 3) * 6;
const gy = (r) => GY + r * (CH + 4);

export function mount(root) {
  let mode = "sparsemax";

  const svg = s("svg", { viewBox: "0 0 560 190", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const inputs = START.map((xt, t) => xt.map((v, c) => h("input", {
    type: "number", class: "sm-pattern-example-in", step: 0.25, min: LO, max: HI, value: v,
    "aria-label": COLS[3 * t + c], oninput: draw,
    onchange: (e) => { e.target.value = clamp(Number(e.target.value) || 0, LO, HI); draw(); },
  })));
  const select = h("select", { "aria-label": "Smoothing", onchange: () => { mode = select.value; draw(); } },
    ...Object.entries(NAMES).map(([k, v]) => h("option", { value: k, text: v })));
  const reset = h("button", { class: "rx-btn", type: "button", text: "Reset", onclick: () => {
    inputs.forEach((row, t) => row.forEach((inp, c) => { inp.value = START[t][c]; }));
    draw();
  } });

  root.append(svg,
    h("div", { class: "rx-controls" },
      ...inputs.map((row, t) => h("label", {}, `x${SUB[t]}`, ...row)),
      reset, h("label", {}, "smoothing", select)),
    readout);

  const states = () => inputs.map((row) => row.map((inp) => clamp(Number(inp.value) || 0, LO, HI)));

  function box(name, kind, op, value, [cx, cy]) {
    return s("g", {},
      s("rect", { x: cx - BOX_W / 2, y: cy - BOX_H / 2, width: BOX_W, height: BOX_H, rx: 4, class: "rx-surface rx-s-ink", "stroke-width": 1 }),
      s("text", { x: cx, y: cy - 5, "text-anchor": "middle", class: "rx-mute rx-small", text: `${op} · ${kind}` }),
      sub({ x: cx, y: cy + 9, "text-anchor": "middle", class: "rx-ink rx-num" }, "y", name, ` = ${num(value)}`));
  }

  function edge(x1, y1, x2, y2, w, k) {
    const live = w > 0, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, t = num(w, 64, 3);
    return s("g", {},
      s("line", { x1, y1, x2, y2, class: live ? `sm-s-${k}` : "rx-s-mute", "stroke-width": live ? 1.6 : 1, "stroke-dasharray": live ? null : "3 3", "stroke-opacity": live ? 1 : 0.5 }),
      s("rect", { x: mx - 3.2 * t.length - 3, y: my - 7, width: 6.4 * t.length + 6, height: 13, rx: 2, class: "rx-surface" }),
      s("text", { x: mx, y: my, "text-anchor": "middle", "dominant-baseline": "central", class: `${live ? "rx-ink" : "rx-mute"} rx-num`, text: t }));
  }

  function drawTree(e, k) {
    const [rx, ry] = TREE.R;
    svg.append(
      edge(rx - 22, ry + BOX_H / 2, TREE.F[0], TREE.F[1] - BOX_H / 2, e.R.weights[0], k),
      edge(rx + 22, ry + BOX_H / 2, TREE.G[0], TREE.G[1] - BOX_H / 2, e.R.weights[1], k));
    LEAVES.forEach((l, i) => {
      const [px, py] = i < 2 ? TREE.F : TREE.G, w = (i < 2 ? e.F : e.G).weights[i % 2];
      svg.append(edge(px + (i % 2 ? 16 : -16), py + BOX_H / 2, LEAF_X[i], LEAF_Y - 12, w, k));
    });
    svg.append(
      box("φ", "min", "∧", e.R.value, TREE.R),
      box("F", "max", "F[1,2]", e.F.value, TREE.F),
      box("G", "min", "G[0,1]", e.G.value, TREE.G));
    LEAVES.forEach((l, i) => {
      const tone = e.P[i] > 0 ? "rx-ink" : "rx-mute", x = LEAF_X[i];
      svg.append(
        sub({ x, y: LEAF_Y, "text-anchor": "middle", class: `${tone} rx-label` }, l.sign > 0 ? "g" : "−g", l.pred, `(x${SUB[l.t - 1]})`),
        s("text", { x, y: LEAF_Y + 15, "text-anchor": "middle", class: `${tone} rx-num`, text: num(e.z[i]) }),
        s("text", { x, y: LEAF_Y + 29, "text-anchor": "middle", class: "rx-mute rx-small", text: l.cols.map((c) => COLS[column(l, c)]).join(" ") }));
    });
  }

  // One line per pattern: its number of products, then the rows of each group.
  function groupLine(y, name, gs) {
    svg.append(s("text", { x: GX + 84, y, class: "rx-ink rx-small", text: `${name} ${gs.length}` }));
    gs.forEach((g, n) => {
      const parts = ["{"];
      g.forEach((r, m) => { parts[parts.length - 1] += `${m ? ", " : ""}y`; parts.push(ROWS[r], ""); });
      parts[parts.length - 1] += "}";
      svg.append(sub({ x: GX + 136 + 52 * n, y, class: "rx-ink rx-small" }, ...parts));
    });
  }

  function drawGrid(e, k) {
    for (let t = 0; t < 3; t++) svg.append(s("text", { x: (gx(3 * t) + gx(3 * t + 2) + CW) / 2, y: 10, "text-anchor": "middle", class: "rx-mute rx-small", text: `x${SUB[t]}` }));
    COLS.forEach((c, j) => svg.append(s("text", { x: gx(j) + CW / 2, y: 26, "text-anchor": "middle", class: "rx-mute rx-small", text: c })));
    ROWS.forEach((name, r) => {
      svg.append(sub({ x: GX - 8, y: gy(r) + CH / 2 + 3, "text-anchor": "end", class: "rx-ink rx-label" }, "y", name, ""));
      for (let j = 0; j < 9; j++) {
        const x = gx(j), y = gy(r);
        if (e.act[r].has(j)) {
          svg.append(
            s("rect", { x, y, width: CW, height: CH, rx: 3, class: `sm-${k}-tint sm-s-${k}`, "stroke-width": 1.2 }),
            s("text", { x: x + CW / 2, y: y + CH / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-small", text: num(e.J[r][j], 8, 2) }));
        } else if (e.stat[r].has(j)) {
          svg.append(s("rect", { x: x + 0.5, y: y + 0.5, width: CW - 1, height: CH - 1, rx: 3, class: "rx-none rx-s-ink", "stroke-width": 1 }));
        } else {
          svg.append(s("rect", { x, y, width: CW, height: CH, rx: 3, class: "rx-blank" }));
        }
      }
    });
    const ly = gy(3) + 8;
    svg.append(
      s("rect", { x: GX + 0.5, y: ly + 0.5, width: 11, height: 11, rx: 2, class: "rx-none rx-s-ink", "stroke-width": 1 }),
      s("text", { x: GX + 17, y: ly + 6, "dominant-baseline": "central", class: "rx-mute rx-small", text: "static pattern" }),
      s("rect", { x: GX + 104, y: ly, width: 12, height: 12, rx: 2, class: `sm-${k}-tint sm-s-${k}`, "stroke-width": 1.2 }),
      s("text", { x: GX + 121, y: ly + 6, "dominant-baseline": "central", class: "rx-mute rx-small", text: `active pattern, ${NAMES[mode]}` }));
    const gs = groups(e.stat), ga = groups(e.act);
    svg.append(s("text", { x: GX, y: ly + 34, class: "rx-mute rx-small", text: "reverse products" }));
    groupLine(ly + 34, "static", gs);
    groupLine(ly + 50, "active", ga);
    return { gs, ga };
  }

  function draw() {
    const x = states(), k = mode === "sparsemax" ? "q" : "l";
    const e = evaluate(x, SPECS[mode]);
    svg.replaceChildren();
    drawTree(e, k);
    const { gs, ga } = drawGrid(e, k);
    const nz = (sets) => sets.reduce((a, q) => a + q.size, 0);
    svg.setAttribute("aria-label", `Evaluation tree of φ at t = 1 under ${NAMES[mode]}, y_φ = ${num(e.R.value)}, and the Jacobian of y_F, y_G, y_φ in the nine state coordinates: static pattern ${nz(e.stat)} entries in ${gs.length} reverse products, active pattern ${nz(e.act)} entries in ${ga.length}.`);

    const y = (n) => [h("span", { class: "rx-dim", text: "y" }), h("sub", { class: "rx-dim", text: n })];
    const parts = [
      ...y("F"), ` ${num(e.F.value)} · `, ...y("G"), ` ${num(e.G.value)} · `, ...y("φ"), ` ${num(e.R.value)} · `,
      h("span", { class: "rx-dim", text: "α" }), h("sub", { class: "rx-dim", text: "φ" }), ` ${num(e.R.weights[0])}, ${num(e.R.weights[1])} · `,
      h("span", { class: "rx-dim", text: "exact ρ " }), num(e.exact),
    ];
    if (mode === "sparsemax") {
      const { eta, radius } = margins(e);
      parts.push(" · ", h("span", { class: "rx-dim", text: "η " }), eta.map((v) => num(v)).join(", "),
        " · ", h("span", { class: "rx-dim", text: "radius " }), num(radius, 256));
    }
    readout.replaceChildren(...parts);
  }

  draw();
}
