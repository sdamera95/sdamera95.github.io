// The inner minimum of the until node clear U pick of the manipulator in
// paper 1, Section V-B, on a profile of clear built from the numbers printed
// there: an overshoot into the zone, then a wait at the pick pose that gains
// one sample per sampling period. The weights are those of node("min", ...)
// over every sample of the prefix, at the parameters that eq. (15) matches to
// its size.

import { h, s, uid, fmt, lin, logScale, path, loop, playButton } from "../../common/js/base.js";
import { node, sparsemax } from "./ops.js";

const STEP = 0.02; // sampling period h, paper 1, Section V-B
const HORIZONS = [10, 20, 40, 80]; // paper 1, Section V-B
const WAIT = [287, 787, 1787, 3787]; // samples in the wait at those horizons, paper 1, Section V-B
const CLOSE = 1.78; // the pick window closes at H − 1.78 s, paper 1, Section V-B
const LEAD = 125; // samples before the wait: (H − 1.78)/h + 1 − N at all four horizons
const LOW = -0.05; // overshoot 0.25ε deep at ε = 0.2, paper 1, Section V-B
const PICK = 0.025; // pick pose a gap Δ = 0.375ε = 0.075 above the overshoot, paper 1, Section V-B

// Raised-cosine descent from the starting margin and return to the pick pose,
// so the profile is continuously differentiable and settles on the pick value
// exactly. The bottom at sample 111 and a return of 14 samples put 18
// consecutive samples inside the zone (k = 18, paper 1, Section V-B).
const START = 2.5, BOTTOM = 111;
const ease = (u) => (1 + Math.cos(Math.PI * u)) / 2;

function profile(n) {
  const c = new Array(LEAD + n).fill(PICK);
  for (let i = 0; i <= BOTTOM; i++) c[i] = LOW + (START - LOW) * ease(i / BOTTOM);
  for (let i = BOTTOM + 1; i < LEAD; i++) c[i] = PICK - (PICK - LOW) * ease((i - BOTTOM) / (LEAD - BOTTOM));
  return c;
}

function evaluate(n, eps) {
  const c = profile(n);
  const q = node("min", c, { name: "sparsemax", eps }), l = node("min", c, { name: "lse", eps });
  // threshold θ of eq. (6) in the sign of clear: samples above it receive zero
  const tau = -sparsemax(c.map((v) => -v), q.gamma).theta;
  const low = Math.min(...c);
  const zone = c.flatMap((v, i) => (v < 0 ? [i] : []));
  const sum = (w, idx) => idx.reduce((a, i) => a + w[i], 0);
  const tail = (w) => w.slice(LEAD).reduce((a, b) => a + b, 0);
  return {
    c, tau, zone, wq: q.weights, wl: l.weights,
    inQ: sum(q.weights, zone), inL: sum(l.weights, zone), waitQ: tail(q.weights), waitL: tail(l.weights),
    keff: zone.reduce((a, i) => a + Math.exp(-l.beta * (c[i] - low)), 0), // Remark 2
  };
}

const FLOOR = 1e-8, FIRST = 48;
const XA0 = 62, XA1 = 330, XB0 = 340, XB1 = 548;
const T0 = 10, T1 = 100, L0 = 116, L1 = 160, Q0 = 170, Q1 = 214;
const yc = lin(-0.075, 0.12, T1, T0);
const xa = lin(1, 3, XA0, XA1);
const HOLD = 40, GROW = 36, STEP_MS = 40;

const item = (...kids) => h("span", { style: "white-space: nowrap" }, ...kids);
const label = (x, y, text, attrs = {}) => s("text", { x, y, class: "rx-mute rx-small", text, ...attrs });
const rule = (y, attrs) => [s("line", { x1: XA0, y1: y, x2: XA1, y2: y, ...attrs }), s("line", { x1: XB0, y1: y, x2: XB1, y2: y, ...attrs })];
const clip = (id, y0, y1) => s("clipPath", { id },
  s("rect", { x: XA0, y: y0, width: XA1 - XA0, height: y1 - y0 }),
  s("rect", { x: XB0, y: y0, width: XB1 - XB0, height: y1 - y0 }));

export function mount(root) {
  let n = WAIT[0], e = 20, stage = 0, frame = 0;

  const ids = [uid("sm-drain-top"), uid("sm-drain-l"), uid("sm-drain-q")];
  const svg = s("svg", { viewBox: "0 0 560 236", role: "img" });
  const defs = s("defs", {}, clip(ids[0], T0, T1), clip(ids[1], L0 - 1, L1), clip(ids[2], Q0 - 1, Q1));
  const layer = s("g", {});
  svg.append(defs, layer);

  const readout = h("div", { class: "rx-readout" });
  const select = h("select", { "aria-label": "Horizon", onchange: () => { pause(); stage = +select.value; frame = 0; n = WAIT[stage]; draw(); } },
    ...HORIZONS.map((H, i) => h("option", { value: i, text: `${H} s` })));
  const eOut = h("span", { class: "rx-ink" });
  const eIn = h("input", { type: "range", min: 5, max: 40, step: 1, value: e, "aria-label": "Worst-case error ε per node", oninput: () => { pause(); e = +eIn.value; draw(); } });
  const ctl = loop(root, step, STEP_MS);
  const play = playButton(ctl, "growth of the wait");
  const pause = () => { if (ctl.playing) play.click(); };

  root.append(svg,
    h("div", { class: "rx-controls" }, h("label", {}, "horizon", select), play, h("label", {}, "ε", eIn, eOut)),
    readout);

  // Holds at each horizon, then lets the wait grow sample by sample to the next.
  function step() {
    frame++;
    if (frame <= HOLD) return;
    const next = (stage + 1) % WAIT.length;
    if (next === 0) { stage = 0; frame = 0; n = WAIT[0]; select.value = 0; draw(); return; }
    const f = Math.min(1, (frame - HOLD) / GROW);
    n = Math.round(WAIT[stage] + (WAIT[next] - WAIT[stage]) * (1 - ease(f)));
    if (f === 1) { stage = next; frame = 0; select.value = stage; }
    draw();
  }

  function draw() {
    const eps = e / 100, r = evaluate(n, eps), c = r.c;
    const tEnd = (c.length - 1) * STEP, H = tEnd + CLOSE;
    const xb = lin(3, tEnd, XB0, XB1);
    const X = (t) => (t <= 3 ? xa(t) : xb(t));
    const g = [];

    // top: the profile, the zone boundary and the sparsemax threshold
    const i0 = r.zone[0], i1 = r.zone.at(-1);
    const cross = (a, b) => (a + (b - a) * (c[a] / (c[a] - c[b]))) * STEP;
    const dip = [[X(cross(i0 - 1, i0)), yc(0)], ...r.zone.map((i) => [X(i * STEP), yc(c[i])]), [X(cross(i1, i1 + 1)), yc(0)]];
    const curve = [];
    for (let i = FIRST; i < c.length; i++) if (i <= LEAD + 30 || i === c.length - 1) curve.push([X(i * STEP), yc(c[i])]);
    const tauAbove = r.tau > 0;
    const bx = xa(2.75), tb = BOTTOM * STEP;
    g.push(
      s("polygon", { points: dip.map((p) => p.join(",")).join(" "), class: "sm-shade-strong" }),
      ...rule(yc(0), { class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "4 3" }),
      s("g", { "clip-path": `url(#${ids[0]})` },
        ...rule(yc(r.tau), { class: "sm-s-q", "stroke-width": 1.3 }),
        s("path", { d: path(curve), class: "rx-none rx-s-ink", "stroke-width": 1.5 })),
      s("line", { x1: xa(tb), y1: yc(LOW), x2: bx, y2: yc(LOW), class: "rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "1.5 2" }),
      s("path", { d: `M${bx - 3} ${yc(LOW)}h6M${bx} ${yc(LOW)}V${yc(PICK)}M${bx - 3} ${yc(PICK)}h6`, class: "rx-none rx-s-ink", "stroke-width": 1 }),
      label(bx + 5, (yc(LOW) + yc(PICK)) / 2, "Δ", { class: "rx-ink rx-label", "dominant-baseline": "central" }),
      label(xa(tb), yc(LOW) + 3, `k = ${r.zone.length}`, { class: "rx-ink rx-small", "text-anchor": "middle", "dominant-baseline": "hanging" }),
      label(XA0 + 4, tauAbove ? yc(0) + 3 : yc(0) - 3, "zone boundary", tauAbove ? { "dominant-baseline": "hanging" } : {}),
      label(XA0 + 4, tauAbove ? yc(r.tau) - 3 : yc(r.tau) + 3, "sparsemax threshold", { class: "rx-ink rx-small", ...(tauAbove ? {} : { "dominant-baseline": "hanging" }) }),
      label(XB0 + 4, yc(PICK) - 4, `wait, N = ${n}`, { class: "rx-ink rx-small" }));
    for (const [v, text] of [[-0.05, "−0.05"], [0, "0"], [0.025, "0.025"], [0.1, "0.1"]]) g.push(label(XA0 - 6, yc(v), text, { "text-anchor": "end", "dominant-baseline": "central" }));
    g.push(label(14, (T0 + T1) / 2, "clear", { class: "rx-mute rx-label", "text-anchor": "middle", transform: `rotate(-90 14 ${(T0 + T1) / 2})` }));

    // bottom: weight per sample on a logarithmic axis; a sample under the floor,
    // and every sample of weight zero, has no mark
    function strip(w, y0, y1, id, line, tint, name, zone, wait) {
      const y = logScale(FLOOR, 1, y1, y0);
      const marks = [];
      for (let i = FIRST; i < w.length; i++) {
        if (w[i] < FLOOR) continue;
        let j = i;
        while (j + 1 < w.length && w[j + 1] >= FLOOR) j++;
        const pts = [[X(i * STEP - STEP / 2), y(w[i])]];
        for (let m = i; m <= j; m++) {
          if (m < j && w[m + 1] === w[m]) continue;
          const x = X(m * STEP + STEP / 2);
          pts.push([x, y(w[m])]);
          if (m < j) pts.push([x, y(w[m + 1])]);
        }
        marks.push(
          s("path", { d: `${path(pts)}L${pts.at(-1)[0].toFixed(2)} ${y1}L${pts[0][0].toFixed(2)} ${y1}Z`, class: tint }),
          s("path", { d: path(pts), class: `rx-none ${line}`, "stroke-width": 1.2 }));
        i = j;
      }
      const out = [...rule(y1, { class: "rx-s-line", "stroke-width": 1 }), s("g", { "clip-path": `url(#${id})` }, ...marks)];
      for (const p of [0, -4, -8]) out.push(label(XA0 - 6, y(10 ** p), p === 0 ? "1" : `10⁻${-p}`, { "text-anchor": "end", "dominant-baseline": "central" }));
      out.push(
        s("line", { x1: XA0, y1: y0, x2: XA0, y2: y1, class: "rx-s-line", "stroke-width": 1 }),
        label(XA0 + 4, y0 + 9, name, { class: "rx-ink rx-small" }),
        // the sums sit over the wait, above its plateau or, when the plateau is
        // high, below it
        label(XB0 + 4, w.at(-1) >= FLOOR && y(w.at(-1)) < y0 + 16 ? y1 - 4 : y0 + 9, `zone Σ ${zone} · wait Σ ${wait}`, { class: "rx-ink rx-small" }));
      return out;
    }
    g.push(
      ...strip(r.wl, L0, L1, ids[1], "sm-s-l", "sm-l-tint", "sound LSE", fmt(r.inL, 3), fmt(r.waitL, 3)),
      ...strip(r.wq, Q0, Q1, ids[2], "sm-s-q", "sm-q-tint", "sparsemax", fmt(r.inQ, 3), r.waitQ === 0 ? "0" : fmt(r.waitQ, 3)),
      label(14, (L0 + Q1) / 2, "weight per sample", { class: "rx-mute rx-label", "text-anchor": "middle", transform: `rotate(-90 14 ${(L0 + Q1) / 2})` }));

    // time axis, broken at 3 s
    const span = tEnd - 3, by = [1, 2, 5, 10, 20].find((d) => span / d <= 4);
    const ticks = [[1, xa(1)], [2, xa(2)], [3, xa(3)]];
    for (let t = by * Math.floor(3 / by + 1); t <= tEnd; t += by) ticks.push([t, xb(t)]);
    for (const [t, x] of ticks) g.push(s("line", { x1: x, y1: Q1, x2: x, y2: Q1 + 4, class: "rx-s-mute", "stroke-width": 0.8 }), label(x, Q1 + 14, String(t), { "text-anchor": "middle" }));
    for (const yb of [L1, Q1]) g.push(s("path", { d: `M${XA1 + 1} ${yb + 3}l3 -6M${XB0 - 4} ${yb + 3}l3 -6`, class: "rx-none rx-s-mute", "stroke-width": 1 }));
    g.push(label(XA0 - 10, Q1 + 14, "time (s)", { "text-anchor": "end" }));

    layer.replaceChildren(...g);

    eOut.textContent = fmt(eps, 2);
    const Hs = +H.toFixed(1);
    svg.setAttribute("aria-label", `Profile of clear over the ${fmt(tEnd, 2)} s prefix at a horizon of ${Hs} s: ${r.zone.length} samples inside the zone down to −0.05, then ${n} samples waiting at 0.025, with the sparsemax threshold at ${fmt(r.tau, 3)}. Below, the weight per sample on a logarithmic axis. Weight on the samples inside the zone: sound LSE ${fmt(r.inL, 3)}, sparsemax ${fmt(r.inQ, 3)}; on the wait: sound LSE ${fmt(r.waitL, 3)}, sparsemax ${fmt(r.waitQ, 3)}.`);
    readout.replaceChildren(...[
      item(`horizon ${Hs} s`),
      item(`N ${n}`),
      item(`weight on the ${r.zone.length} samples in the zone:`), item(`sound LSE ${fmt(r.inL, 3)},`), item(`sparsemax ${fmt(r.inQ, 3)}`),
      item("k", h("sub", { text: "eff" }), ` ${fmt(r.keff, 2)}`),
    ].flatMap((x, i) => (i === 0 ? [x] : i === 3 || i === 4 ? [" ", x] : [" · ", x])));
  }

  draw();
}
