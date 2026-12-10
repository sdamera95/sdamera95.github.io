// The linear part of the coupling on sixteen agents, computed on ciphertexts.
// The fleet's formation errors are packed into one ciphertext. For each offset s
// of the graph the coordinator adds the copies rotated by s and by -s and takes
// off each agent's own error once per neighbour. Where a cyclic diagonal of the
// graph has zeros, the rotated copy is multiplied by the 0/1 mask of the edges.

import { h, s, fmt, lin, load, loop, playButton } from "../../common/js/base.js";
import { math, setMath } from "../../common/js/math.js";
import { scheme } from "./ckks.js";

const M = 16;
const agents = Array.from({ length: M }, (_, i) => i);
const at = (i) => ((i % M) + M) % M;

// The offsets are those of the co-design paper, Section 3; the cycle times in
// seconds are its appendix table of the six families, column t_cyc measured.
export const GRAPHS = [
  { name: "ring", S: [1], cycle: 21.8 },
  { name: "2-nearest ring", S: [1, 2], cycle: 21.2 },
  { name: "4-nearest ring", S: [1, 2, 3, 4], cycle: 21.8 },
  { name: "torus", S: [1, 3, 4], cycle: 23.0, edge: (i, j) => i >> 2 === j >> 2 || i % 4 === j % 4 },
  { name: "hypercube", S: [1, 2, 4, 8], cycle: 22.2, edge: (i, j) => Number.isInteger(Math.log2(i ^ j)) },
  { name: "complete graph", S: [1, 2, 3, 4, 5, 6, 7, 8], cycle: 24.4 },
];

// Rotations of the control law per cycle, rho_K + 3|S| - 2 h_S + 1 with rho_K = 10
// and h_S = 1 when M/2 is an offset: co-design paper, appendix, table of the stage quantities.
export const lawRotations = (g) => 10 + 3 * g.S.length - 2 * g.S.includes(M / 2) + 1;

// the two directions of an offset coincide at M/2
const directions = (o) => (o === M / 2 ? [o] : [o, -o]);
const mask = (g, r) => agents.map((i) => (!g.edge || g.edge(i, at(i + r)) ? 1 : 0));
const pairs = (g) => g.S.flatMap((o, q) => agents.filter((i) => mask(g, o)[i] && (o < M / 2 || i < o)).map((i) => ({ i, j: at(i + o), q })));

// Adds offset o to the running sum. Every term has passed one plaintext product,
// so all of them are at the same level.
export function addOffset(C, ct, acc, g, o) {
  const copies = directions(o).map((r) => ({ r, mask: mask(g, r), ct: C.scale(C.rotate(ct, r), mask(g, r)) }));
  const own = C.scale(ct, agents.map((i) => -copies.reduce((d, c) => d + c.mask[i], 0)));
  const sum = [...copies.map((c) => c.ct), own].reduce((a, b) => C.sum(a, b));
  return { copies, sum: acc ? C.sum(acc, sum) : sum };
}

// ------------------------------------------------------------------
// the drawing

const LX = 98, P = 19.6, W = LX + M * P + 6, H = 248;
const TOP = 31, BOTTOM = 229, BAR = 15; // zero lines and half height of the agents' bars
const ROWS = [70, 104, 138, 174], CELL = 7; // the ciphertext strips: c0 above c1
const R = 70, MID = 84;
const col = (i) => LX + i * P;

export async function mount(root) {
  const { e0 } = await load("train.json", import.meta.url);
  const e = e0.map((x) => x[1]); // along-track formation error at the mission's start, in metres
  const C = scheme({ N: 2 * M, levels: 1 });
  let g = GRAPHS[2], k, ct, state, out, me = 4, held = 0;

  function restart() { k = -1; ct = C.encrypt(e); state = null; advance(); }
  function advance() {
    k++;
    state = addOffset(C, ct, state?.sum, g, g.S[k]);
    out = k === g.S.length - 1 ? C.decrypt(state.sum) : null;
  }
  function step() {
    if (out) restart(); else advance();
    held = 0;
    draw();
  }

  // the finished sum stays for three beats
  const ctl = loop(root, () => { if (!out || ++held > 2) step(); }, 1300);
  const play = playButton(ctl, "the sum over the offsets");
  const ring = s("svg", { viewBox: `0 0 ${2 * MID} ${2 * MID}`, role: "img" });
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  const offsets = h("span", { class: "rx-math" });
  const account = h("p", { class: "rx-account" });

  // a label beside the drawing, at the drawing's own height y
  const beside = (y, ...kids) => h("div", { class: "fc-graph-rotations-label", style: `right: ${100 - (100 * (LX - 8)) / W}%; top: ${(100 * y) / H}%` }, ...kids);
  const slot = () => h("span", { class: "rx-math" });
  const owner = h("span"), sent = slot(), gets = h("span"), got = slot(), value = slot(), plus = slot(), minus = slot();

  const pick = h("select", { onchange: () => { g = GRAPHS[pick.value]; finish(); draw(); } },
    ...GRAPHS.map((x, i) => h("option", { value: i, text: x.name, selected: x === g })));
  const who = h("input", { type: "range", min: 1, max: M, value: me + 1, oninput: () => follow(who.value - 1) });
  const next = h("button", { class: "rx-btn", type: "button", text: "Next offset", onclick: () => { if (ctl.playing) play.click(); step(); } });

  root.append(
    h("div", { class: "fc-graph-rotations" },
      h("div", { class: "fc-graph-rotations-graph" }, h("p", { class: "rx-lede" }, "offsets", h("br"), offsets), ring),
      h("div", { class: "fc-graph-rotations-scroll" },
        h("div", { class: "fc-graph-rotations-draw" }, svg,
          beside(TOP, owner, sent),
          beside(ROWS[0] + CELL, math("[\\![e]\\!]")),
          beside(ROWS[1] + CELL, plus),
          beside(ROWS[2] + CELL, minus),
          beside(ROWS[3] + CELL, "sum"),
          beside(BOTTOM, gets, got, value)))),
    h("div", { class: "rx-controls" }, h("label", {}, "Graph", pick), play, next, h("label", {}, "Agent", who)),
    account);

  function follow(i) { me = i; who.value = i + 1; draw(); }
  function finish() { restart(); while (!out) advance(); held = 0; }

  function drawGraph() {
    const xy = (i) => [MID + R * Math.sin((2 * Math.PI * i) / M), MID - R * Math.cos((2 * Math.PI * i) / M)];
    const near = new Set();
    const line = ({ i, j, q }) => {
      const mine = q <= k && (i === me || j === me), [x1, y1] = xy(i), [x2, y2] = xy(j);
      if (mine) near.add(i).add(j);
      return s("line", { x1, y1, x2, y2, class: q > k ? "rx-s-line" : "fc-s-p", "stroke-width": mine ? 2.4 : q === k ? 1.5 : 1, opacity: mine ? 1 : q === k ? 0.6 : q > k ? 0.45 : 0.25 });
    };
    ring.replaceChildren(...pairs(g).map(line), ...agents.map((i) => {
      const [x, y] = xy(i);
      return s("g", { onclick: () => follow(i), style: "cursor: pointer" },
        s("circle", { cx: x, cy: y, r: 9, class: i === me ? "fc-p-tint rx-s-ink" : near.has(i) ? "fc-p-tint fc-s-p" : "rx-surface rx-s-line", "stroke-width": i === me ? 1.8 : 1.2 }),
        s("text", { x, y: y + 3.4, "text-anchor": "middle", class: "rx-ink rx-small", text: i + 1 }));
    }));
  }

  // whose error each entry holds after a rotation by r, with a dash where the mask put a zero
  const numbers = (y, r, on) => [
    s("text", { x: LX - 8, y, "text-anchor": "end", class: "rx-mute rx-small", text: "agent" }),
    ...agents.map((i) => s("text", { x: col(i) + P / 2, y, "text-anchor": "middle", class: `rx-small ${i === me ? "rx-ink" : "rx-mute"}`, "font-weight": i === me ? 700 : 400, text: !on || on[i] ? at(i + r) + 1 : "–" }))];

  function bars(v, zero) {
    const y = lin(0, Math.max(...v.map(Math.abs)), 0, BAR);
    return v.map((x, i) => s("rect", { x: col(i) + 4, y: zero - Math.max(0, y(x)), width: P - 8, height: Math.abs(y(x)), class: "fc-p" }));
  }

  // what the coordinator holds: the coefficients of c0 and, under them, of c1
  function strip(c, y) {
    const w = (M * P) / C.N;
    return C.picture(c).map((v, n) => s("rect", { x: LX + (n % C.N) * w, y: y + CELL * Math.floor(n / C.N), width: w, height: CELL, class: "fc-c", opacity: 0.08 + 0.9 * v }));
  }

  const arrows = (y, on) => agents.map((i) => s("path", { d: `M${col(i) + P / 2} ${y} v10 m-3 -3.5 l3 3.5 l3 -3.5`, class: `rx-none ${on && i === me ? "rx-s-ink" : "rx-s-mute"}`, "stroke-width": 1.2, opacity: on ? 1 : 0.3 }));

  function draw() {
    const [a, b] = state.copies;
    drawGraph();
    svg.replaceChildren(
      s("rect", { x: 0.5, y: 62, width: W - 1, height: 135, rx: 6, class: "fc-c-tint fc-s-c", "fill-opacity": 0.6 }),
      s("text", { x: 8, y: ROWS[0] + CELL + 3.5, class: "rx-ink rx-head", text: "coordinator" }),
      ...numbers(10, 0), ...bars(e, TOP), ...arrows(48.5, true),
      s("text", { x: LX - 8, y: 57, "text-anchor": "end", class: "rx-ink rx-small", text: "encrypt" }),
      ...[{ ct, r: 0 }, ...state.copies].flatMap((c, q) => [
        s("rect", { x: LX - 2, y: ROWS[q] - 2, width: M * P + 4, height: 29, rx: 3, class: "rx-surface" }),
        c.mask?.includes(0) ? s("text", { x: 8, y: ROWS[q] + CELL + 3.5, class: "rx-mute rx-small", text: "masked" }) : "",
        ...strip(c.ct, ROWS[q]), ...numbers(ROWS[q] + 24, c.r, c.mask)]),
      ...strip(state.sum, ROWS[3]), ...arrows(200, !!out),
      ...(out ? bars(out, BOTTOM) : []),
      ...[TOP, BOTTOM].map((y) => s("line", { x1: LX, x2: col(M), y1: y, y2: y, class: "rx-s-mute", "stroke-width": 0.8 })),
      s("rect", { x: col(me), y: 0.5, width: P, height: H - 1, rx: 4, class: "rx-none rx-s-ink", "stroke-width": 1.3 }),
      ...agents.map((i) => s("rect", { x: col(i), y: 0, width: P, height: H, "fill-opacity": 0, onclick: () => follow(i), style: "cursor: pointer" })));

    setMath(offsets, `\\mathcal{S}=\\{${g.S.map((o, q) => (q === k ? `\\mathbf{${o}}` : o)).join(",")}\\}`);
    setMath(plus, `\\mathrm{rot}_{${a.r}}[\\![e]\\!]`);
    setMath(minus, b ? `\\mathrm{rot}_{${b.r}}[\\![e]\\!]` : `\\mathrm{rot}_{-${a.r}}=\\mathrm{rot}_{${a.r}}`);
    owner.textContent = `agent ${me + 1}'s error`;
    setMath(sent, `e_{${me + 1}}=${Math.round(e[me])}\\,\\mathrm{m}`);
    gets.textContent = `agent ${me + 1} decrypts`;
    setMath(got, `\\textstyle\\sum_{j\\in\\mathcal{N}_{${me + 1}}}(e_j-e_{${me + 1}})`);
    setMath(value, out ? `=${Math.round(out[me])}\\,\\mathrm{m}` : "");

    const n = g.S.length, r = GRAPHS[0];
    account.textContent = `The ${g.name} couples ${pairs(g).length} pairs of agents through ${n} offset${n > 1 ? "s" : ""}, at ${lawRotations(g)} rotations in the control law and ${fmt(g.cycle, 1)}\u00a0s per coordinator cycle${g === r ? "" : `, against ${lawRotations(r)} and ${fmt(r.cycle, 1)}\u00a0s on the ring`}.`;
    ring.setAttribute("aria-label", `Sixteen agents on a circle, joined as a ${g.name}. The edges at offset ${g.S[k]} are highlighted.`);
    svg.setAttribute("aria-label", `The coordinator adds the fleet's ciphertext rotated by ${state.copies.map((c) => fmt(c.r, 0)).join(" and ")} to its sum. ${out ? `Agent ${me + 1} decrypts ${fmt(out[me], 0)} m, the sum of its neighbours' differences.` : ""}`);
  }

  finish();
  draw();
}
