// A predicate s(t) ≥ c checked at every time step. Its robustness is
// ρ(t) = s(t) − c; a step is SAT (+1) when ρ > ε, VIOL (−1) when ρ < −ε and
// UNK (0) when |ρ| ≤ ε, the band around the threshold (C:223-225). The R-DTLGN
// paper writes the band as |ρ| < δ (CR/sections/4-results.tex:23); this figure
// keeps the slide's ε and ≤, so a step exactly on the band edge counts as UNK.

import { h, s, cls, numeral, fmt, cell, loop, playButton } from "./core.js";

// Hand-picked for illustration, not measured (C:222).
const SIGNAL = [-2.2, -1.8, -1.2, -0.7, -0.2, 0.3, 0.9, 1.6, 2.1, 2.3, 1.9, 1.1, 0.4, -0.1, -0.6, -1.3, -0.8, 0.2, 1.0, 1.8];
const C = 0; // threshold (C:223)
const N = SIGNAL.length;
const NAME = { 1: "SAT", 0: "UNK", [-1]: "VIOL" };
const STEP_MS = 560; // cursor speed of the slide (C:255)
const HOLD = 4; // steps the cursor rests at the end before starting over (C:255)

// Signal and ε are both on a grid of tenths; comparing integers keeps a value
// that sits exactly on the band edge from being decided by rounding error.
const tenths = (x) => Math.round(x * 10);
const verdict = (i, k) => {
  const r = tenths(SIGNAL[i] - C);
  return Math.abs(r) <= k ? 0 : Math.sign(r);
};

const X0 = 78, X1 = 520, YT = 34, YB = 178, VMAX = 2.6;
const x = (i) => X0 + ((X1 - X0) * i) / (N - 1);
const y = (v) => (YT + YB) / 2 - (v * (YB - YT)) / (2 * VMAX);
const STRIP = 192, CELL = 20;

export function mount(root) {
  let k = 5, phase = 0; // ε = 0.5 as on the slide (C:223)
  const cur = () => Math.min(phase, N - 1);

  const plot = s("svg", { viewBox: "0 0 560 250", role: "img" });
  const value = h("span", { class: "rx-ink", style: "white-space: nowrap" });
  const slider = h("input", { type: "range", min: 0, max: 20, step: 1, value: k, "aria-label": "Band half-width epsilon", oninput: () => { k = Number(slider.value); draw(); } });
  const ctl = loop(root, () => { phase = (phase + 1) % (N + HOLD); draw(); }, STEP_MS);
  const readout = h("div", { class: "rx-readout" });

  root.append(
    plot,
    h("div", { class: "rx-key" },
      h("span", { class: "kt", text: "+1 SAT, ρ > ε" }),
      h("span", { class: "ku", text: "0 UNK, |ρ| ≤ ε" }),
      h("span", { class: "kf", text: "−1 VIOL, ρ < −ε" })),
    h("div", { class: "rx-controls" }, playButton(ctl, "time cursor"), h("label", {}, "band half-width ε", slider, value)),
    readout);

  function draw() {
    const eps = k / 10, t = cur(), v = SIGNAL.map((_, i) => verdict(i, k));
    plot.replaceChildren();

    plot.append(
      s("text", { x: 8, y: 12, class: "rx-mute rx-label", text: "signal s(t)" }),
      s("text", { x: X1 + 8, y: 12, "text-anchor": "end", class: "rx-mute rx-small", text: "illustrative signal" })
    );
    for (const tick of [-2, -1, 1, 2]) {
      plot.append(s("text", { x: X0 - 14, y: y(tick), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: tick > 0 ? `+${tick}` : `−${-tick}` }));
    }

    // the UNK band, drawn first so the signal sits on top of it
    if (k > 0) plot.append(s("rect", { x: X0 - 8, y: y(C + eps), width: X1 - X0 + 16, height: y(C - eps) - y(C + eps), class: "rx-u-tint" }));
    plot.append(
      s("line", { x1: X0 - 8, y1: y(C), x2: X1 + 8, y2: y(C), class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "5 4" }),
      s("text", { x: X0 - 14, y: y(C), "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-small", text: "c = 0" }),
      s("text", { x: X1 + 12, y: y(C + eps) - 2, class: "rx-mute rx-small", text: "+ε" }),
      s("text", { x: X1 + 12, y: y(C - eps) + 2, "dominant-baseline": "hanging", class: "rx-mute rx-small", text: "−ε" })
    );

    plot.append(s("line", { x1: x(t), y1: YT - 6, x2: x(t), y2: STRIP + CELL + 3, class: "rx-s-ink", "stroke-width": 1, "stroke-opacity": 0.45 }));
    plot.append(s("polyline", { points: SIGNAL.map((sv, i) => `${x(i)},${y(sv)}`).join(" "), class: "rx-none rx-s-mute", "stroke-width": 1.5 }));
    SIGNAL.forEach((sv, i) => {
      const r = i === t ? 6 : 3.5;
      plot.append(s("circle", { cx: x(i), cy: y(sv), r, class: `rx-${cls(v[i])}` }));
      plot.append(s("circle", { cx: x(i), cy: y(sv), r, class: i === t ? "rx-none rx-s-ink" : "rx-none", stroke: i === t ? null : "var(--rx-surface)", "stroke-width": i === t ? 1.5 : 1 }));
    });

    plot.append(s("text", { x: X0 - 14, y: STRIP + CELL / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-label", text: "verdict" }));
    v.forEach((q, i) => plot.append(cell(x(i) - CELL / 2, STRIP, CELL, q, { label: numeral })));
    plot.append(s("rect", { x: x(t) - CELL / 2 - 2.5, y: STRIP - 2.5, width: CELL + 5, height: CELL + 5, rx: 4, class: "rx-none rx-s-ink", "stroke-width": 1.8 }));

    plot.append(s("text", { x: X0 - 14, y: 240, "text-anchor": "end", class: "rx-mute rx-label", text: "time step t" }));
    for (const i of [0, 5, 10, 15, 19]) plot.append(s("text", { x: x(i), y: 240, "text-anchor": "middle", class: "rx-mute rx-small", text: i }));

    const count = (q) => v.filter((w) => w === q).length;
    plot.setAttribute("aria-label", `A signal over 20 time steps against the threshold c = 0, with the unknown band of half-width ${fmt(eps, 1)}. Verdicts: ${count(1)} SAT, ${count(0)} UNK, ${count(-1)} VIOL.`);
    value.textContent = fmt(eps, 1);
    readout.replaceChildren(
      h("div", {}, `t = ${t} · ρ(t) = s(t) − c = ${fmt(SIGNAL[t] - C, 1)} · verdict ${NAME[v[t]]} (${numeral(v[t])})`),
      h("div", { class: "rx-dim" }, `ε = ${fmt(eps, 1)}: ${count(1)} SAT, ${count(0)} UNK, ${count(-1)} VIOL of ${N} steps`)
    );
  }

  draw();
}
