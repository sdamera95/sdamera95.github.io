// The causal gap for □[0,3] μ, "the signal stays above the threshold at t,
// t + 1, t + 2 and t + 3". The verdict for start time t needs samples t to
// t + 3, but a monitor running at time τ has seen samples up to τ only.

import { h, s, cell, loop, playButton } from "./core.js";

// Hand-made signals, not data. No sample sits on the threshold (0), so
// "below the threshold" is never ambiguous.
const SIGNALS = {
  above: { name: "stays above", x: [0.45, 0.6, 0.5, 0.35, 0.55, 0.75, 0.6, 0.4, 0.3, 0.45, 0.65, 0.8, 0.7, 0.5, 0.35, 0.3, 0.45, 0.6, 0.7, 0.55, 0.4, 0.5, 0.6] },
  once: { name: "dips once", x: [0.55, 0.7, 0.45, 0.35, 0.6, 0.75, 0.5, 0.2, -0.3, -0.45, 0.15, 0.5, 0.65, 0.8, 0.7, 0.55, 0.45, 0.6, 0.7, 0.55, 0.45, 0.5, 0.6] },
  late: { name: "dips late", x: [0.5, 0.6, 0.7, 0.55, 0.45, 0.6, 0.75, 0.65, 0.5, 0.4, 0.55, 0.7, 0.8, 0.65, 0.5, 0.45, 0.4, 0.3, 0.2, 0.1, -0.35, 0.25, 0.5] },
};
const W = 4; // samples in the window of □[0,3]
const N = 23; // samples per signal
const STARTS = N - W + 1; // start times whose window lies inside the signal
const STEP_MS = 700;
const HOLD = 3; // ticks to rest on the last sample before starting over

// What the samples up to tau settle about the window starting at t:
// violated once a seen sample in it is below the threshold, satisfied once
// all four are seen and none is, unknown otherwise. With tau = N - 1 this is
// the offline verdict, the sign of the minimum over the window.
function verdict(x, t, tau) {
  for (let i = t; i <= Math.min(t + W - 1, tau); i++) if (x[i] < 0) return -1;
  return t + W - 1 <= tau ? 1 : 0;
}

export function mount(root) {
  let key = "once", tau = 0, hold = 0;

  const svg = s("svg", { viewBox: "0 0 560 256", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const ctl = loop(root, tick, STEP_MS);
  if (!ctl.playing) tau = 12;

  const play = playButton(ctl, "time");
  const slider = h("input", { type: "range", min: 0, max: N - 1, step: 1, value: tau, "aria-label": "Monitor time τ",
    oninput: () => { if (ctl.playing) play.click(); tau = +slider.value; hold = 0; draw(); } });
  const select = h("select", { "aria-label": "Signal", onchange: () => { key = select.value; draw(); } },
    ...Object.entries(SIGNALS).map(([k, g]) => h("option", { value: k, text: g.name })));
  select.value = key;

  root.append(svg,
    h("div", { class: "rx-controls" }, play, h("label", {}, "time τ", slider), h("label", {}, "signal", select)),
    readout,
    h("div", { class: "rx-key" },
      h("span", { class: "kt", text: "T satisfied (+1)" }),
      h("span", { class: "ku", text: "U unknown (0)" }),
      h("span", { class: "kf", text: "F violated (−1)" })));

  function tick() {
    if (tau < N - 1) tau++;
    else if (hold < HOLD) hold++;
    else { tau = 0; hold = 0; }
    slider.value = tau;
    draw();
  }

  const DX = 21.5, X = (i) => 62 + i * DX, Y = (v) => 86 - v * 44, C = 19;
  const L = X(0) - DX / 2, R = X(N - 1) + DX / 2, TOP = 38, BOT = 134;

  function drawPlot(x) {
    const now = X(tau) + DX / 2, t0 = Math.min(tau, STARTS - 1);
    svg.append(
      s("text", { x: 4, y: 12, class: "rx-ink rx-label", text: "□[0,3] μ at start time t: x(t), …, x(t+3) all above the threshold" }),
      s("text", { x: 556, y: 12, "text-anchor": "end", class: "rx-mute rx-small", text: "illustrative signal" })
    );
    if (tau < N - 1) svg.append(s("rect", { x: now, y: TOP, width: R - now, height: BOT - TOP, class: "rx-blank" }));
    if (R - now > 90) svg.append(s("text", { x: R - 4, y: BOT - 5, "text-anchor": "end", class: "rx-mute rx-small", text: "not yet observed" }));
    svg.append(
      s("line", { x1: L, y1: Y(0), x2: R, y2: Y(0), class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "4 3" }),
      s("text", { x: L - 6, y: Y(0), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: "threshold" })
    );
    const path = (from, to) => x.slice(from, to + 1).map((v, k) => `${k ? "L" : "M"}${X(from + k)} ${Y(v)}`).join(" ");
    if (tau < N - 1) svg.append(s("path", { d: path(tau, N - 1), class: "rx-none rx-s-mute", "stroke-width": 1.2, "stroke-dasharray": "3 3" }));
    svg.append(s("path", { d: path(0, tau), class: "rx-none rx-s-ink", "stroke-width": 1.6 }));
    x.forEach((v, i) => {
      if (i <= tau) svg.append(s("circle", { cx: X(i), cy: Y(v), r: 2.8, class: v < 0 ? "rx-f" : "rx-ink" }));
    });

    // the window of the newest start time the monitor has reached
    const wx = X(t0) - DX / 2, ww = W * DX;
    svg.append(
      s("rect", { x: wx, y: TOP - 4, width: ww, height: BOT - TOP + 8, rx: 3, class: "rx-none rx-s-accent", "stroke-width": 1.6 }),
      s("text", { x: t0 < 12 ? wx : wx + ww, y: TOP - 9, "text-anchor": t0 < 12 ? "start" : "end", class: "rx-accent rx-small", text: `window of start time t = ${t0}: samples ${t0} to ${t0 + W - 1}` }),
      s("line", { x1: X(tau), y1: TOP - 4, x2: X(tau), y2: BOT + 4, class: "rx-s-accent", "stroke-width": 1 }),
      s("text", { x: X(tau), y: BOT + 15, "text-anchor": "middle", class: "rx-accent rx-small", text: `τ = ${tau}` })
    );
  }

  function row(y, label, vs, dim) {
    const t0 = Math.min(tau, STARTS - 1);
    svg.append(s("text", { x: L, y: y - 6, class: "rx-ink rx-small", text: label }));
    vs.forEach((v, t) => {
      const g = cell(X(t) - C / 2, y, C, v);
      if (dim && t > tau) g.setAttribute("opacity", 0.4);
      svg.append(g);
      if (t === t0) svg.append(s("rect", { x: X(t) - C / 2 - 2, y: y - 2, width: C + 4, height: C + 4, rx: 4, class: "rx-none rx-s-accent", "stroke-width": 1.6 }));
    });
  }

  function draw() {
    const x = SIGNALS[key].x;
    const off = Array.from({ length: STARTS }, (_, t) => verdict(x, t, N - 1));
    const on = Array.from({ length: STARTS }, (_, t) => verdict(x, t, tau));
    svg.replaceChildren();
    drawPlot(x);
    row(172, "offline, from the whole signal: sign of ρ(□[0,3] μ, x, t)", off, false);
    row(214, `online at τ = ${tau}, from x(0), …, x(τ) only`, on, true);
    svg.append(s("text", { x: L - 6, y: 247, "text-anchor": "end", class: "rx-mute rx-small", text: "start time t" }));
    for (const t of [0, 5, 10, 15, STARTS - 1]) svg.append(s("text", { x: X(t), y: 247, "text-anchor": "middle", class: "rx-mute rx-small", text: t }));

    const unk = on.filter((v) => v === 0).length, seen = on.filter((v, t) => v === 0 && t <= tau).length;
    const agree = on.every((v, t) => v === 0 || v === off[t]);
    readout.replaceChildren(
      `τ = ${tau} · Unknown online for ${unk} of ${STARTS} start times`,
      h("span", { class: "rx-dim", text: unk ? ` (${seen} with samples already seen, ${unk - seen} not yet begun)` : "" }),
      h("span", { class: "rx-dim", text: agree ? " · every decided cell matches the offline row" : " · a decided cell differs from the offline row" })
    );
    svg.setAttribute("aria-label", `Signal that ${SIGNALS[key].name}, monitor time ${tau}. Offline verdicts for the ${STARTS} start times: ${off.filter((v) => v > 0).length} satisfied, ${off.filter((v) => v < 0).length} violated. Online at time ${tau}: ${on.filter((v) => v > 0).length} satisfied, ${on.filter((v) => v < 0).length} violated, ${unk} unknown.`);
  }

  draw();
}
