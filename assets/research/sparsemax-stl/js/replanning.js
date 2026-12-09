// Re-planning after a hold-up, replayed from the public results of paper 2.
// Left, Fig. 2(a): every control period of the closed loop on the rigid-body
// simulation after the first, our whole control period against the
// baseline's solve alone, as the median per period with the band from the
// fastest to the slowest run. Right, Table 6: re-planning loops on the
// planning model, the median and range of the periods after the first.
// Both panels share one time axis, so the control period is one line.

import { h, s, logScale, path, load } from "../../common/js/base.js";

const TOP = 28, BOT = 206;
const y = logScale(0.05, 30, BOT, TOP);
const L0 = 56, L1 = 326; // closed loop
const R0 = 372, R1 = 552; // planning model
const PERIOD = 0.5; // paper 2, Section 5.2: the first 0.5 s of each plan is applied
const SERIES = [["lse", "Sound-LSE, solve alone", "sm-l", "sm-s-l"], ["ours", "ours, whole period", "sm-q", "sm-s-q"]];

function toggles(name, options, onPick) {
  const buttons = options.map(([value, text]) => h("button", { class: "rx-btn", type: "button", style: "white-space: nowrap", text, onclick: () => onPick(value) }));
  const el = h("span", { role: "group", "aria-label": name, style: "display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; color: var(--rx-mute)" }, name, ...buttons);
  const paint = (value) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === value)));
  return { el, paint };
}

// A step line through one value per period, each period one slot wide.
const steps = (xs, w, vs) => xs.flatMap((px, i) => [[px - w / 2, y(vs[i])], [px + w / 2, y(vs[i])]]);

export function mount(root) {
  load("results.json", import.meta.url) // paper 2, Fig. 2(a) and Table 6
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, data) {
  let every = "0.5", hi = 0;
  const loop = data.closed_loop;
  const n = loop.ours.median.length;
  const w = (L1 - L0) / n;
  const px = Array.from({ length: n }, (_, i) => L0 + w * (i + 0.5));
  const cx = [0, 1, 2].map((i) => R0 + ((R1 - R0) * (2 * i + 1)) / 6);

  const svg = s("svg", { viewBox: "0 0 560 256", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const horizon = toggles("Horizon", data.replanning[every].map((r, i) => [i, `${r.horizon} s`]), (i) => { hi = i; draw(); });
  const plan = toggles("New plan every", [["0.5", "0.5 s"], ["0.02", "0.02 s"]], (v) => { every = v; draw(); });
  root.append(svg, h("div", { class: "rx-controls" }, horizon.el, plan.el), readout);

  function closedLoop() {
    const g = s("g", {});
    for (const [k, , fill] of SERIES) {
      const lo = steps(px, w, loop[k].smallest), up = steps(px, w, loop[k].largest).reverse();
      g.append(s("path", { d: path([...lo, ...up]) + "Z", class: `${fill}-tint` }));
    }
    for (const [k, , , stroke] of SERIES) g.append(s("path", { d: path(steps(px, w, loop[k].median)), class: `rx-none ${stroke}`, "stroke-width": 1.6 }));
    for (const p of [1, 5, 10, 15, 20]) g.append(s("text", { x: px[p - 1], y: BOT + 14, "text-anchor": "middle", class: "rx-mute rx-small", text: String(p) }));
    g.append(
      s("text", { x: L0, y: 12, class: "rx-ink rx-label", text: "closed loop, a new plan every 0.5 s" }),
      s("text", { x: (L0 + L1) / 2, y: BOT + 30, "text-anchor": "middle", class: "rx-mute rx-label", text: "control period after the hold-up" }),
      s("text", { x: L0 + 4, y: y(PERIOD) + 11, class: "rx-mute rx-small", text: "control period 0.5 s" }));
    // the legend sits in the empty upper part of the closed-loop panel
    SERIES.forEach(([k, name, , stroke], i) => {
      const all = [...loop[k].smallest, ...loop[k].largest], ly = 37 + i * 14;
      g.append(
        s("line", { x1: L0 + 6, y1: ly, x2: L0 + 22, y2: ly, class: stroke, "stroke-width": 2 }),
        s("text", { x: L0 + 28, y: ly, "dominant-baseline": "central", class: "rx-label" },
          s("tspan", { class: "rx-ink", text: name }),
          s("tspan", { dx: 6, class: "rx-mute rx-num", text: `${Math.min(...all).toFixed(2)} to ${Math.max(...all).toFixed(2)} s` })));
    });
    return g;
  }

  function planning(rows) {
    const g = s("g", {});
    rows.forEach((r, i) => {
      const on = i === hi;
      const pair = s("g", { opacity: on ? 1 : 0.45 });
      SERIES.forEach(([k, , fill, stroke], j) => {
        const [med, lo, up] = r[k], x = cx[i] + (j ? 7 : -7);
        pair.append(
          s("path", { d: `M${x} ${y(lo)}V${y(up)}M${x - 3} ${y(lo)}h6M${x - 3} ${y(up)}h6`, class: `rx-none ${stroke}`, "stroke-width": 1.5 }),
          s("circle", { cx: x, cy: y(med), r: on ? 4 : 3.2, class: fill }));
        if (on) pair.append(s("text", { x: x + (j ? 7 : -7), y: y(med), "text-anchor": j ? "start" : "end", "dominant-baseline": "central", class: "rx-ink rx-num", stroke: "var(--rx-surface)", "stroke-width": 3, "paint-order": "stroke", text: med.toFixed(2) }));
      });
      g.append(pair,
        s("text", { x: cx[i], y: BOT + 14, "text-anchor": "middle", class: on ? "rx-ink rx-head" : "rx-mute rx-small", text: `${r.horizon} s` }));
    });
    g.append(
      s("text", { x: R0, y: 12, class: "rx-ink rx-label", text: "planning model" }),
      s("text", { x: (R0 + R1) / 2, y: BOT + 30, "text-anchor": "middle", class: "rx-mute rx-label", text: "horizon" }));
    return g;
  }

  function draw() {
    const rows = data.replanning[every], r = rows[hi];
    svg.replaceChildren();
    for (const v of [0.1, 1, 10]) {
      svg.append(s("text", { x: L0 - 6, y: y(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: `${v} s` }));
      for (const [a, b] of [[L0, L1], [R0, R1]]) svg.append(s("line", { x1: a, y1: y(v), x2: b, y2: y(v), class: "rx-s-line", "stroke-width": 1 }));
    }
    for (const [a, b] of [[L0, L1], [R0, R1]]) svg.append(s("line", { x1: a, y1: y(PERIOD), x2: b, y2: y(PERIOD), class: "rx-s-ink", "stroke-width": 1, "stroke-dasharray": "4 3" }));
    svg.append(
      s("text", { x: 12, y: (TOP + BOT) / 2, transform: `rotate(-90 12 ${(TOP + BOT) / 2})`, "text-anchor": "middle", class: "rx-mute rx-label", text: "time per control period" }),
      closedLoop(), planning(rows));

    const med = (k) => loop[k].median;
    svg.setAttribute("aria-label", `Time per control period after a hold-up, logarithmic axis, with the control period of 0.5 s. `
      + `Closed loop on the rigid-body simulation, periods 1 to 20: median of our whole period ${Math.min(...med("ours")).toFixed(2)} to ${Math.max(...med("ours")).toFixed(2)} s, `
      + `median of the baseline's solve alone ${Math.min(...med("lse")).toFixed(2)} to ${Math.max(...med("lse")).toFixed(2)} s. `
      + `Planning model, a new plan every ${every} s: ` + rows.map((q) => `horizon ${q.horizon} s, ours ${q.ours[0].toFixed(2)} (${q.ours[1].toFixed(2)} to ${q.ours[2].toFixed(2)}) s, Sound-LSE ${q.lse[0].toFixed(2)} (${q.lse[1].toFixed(2)} to ${q.lse[2].toFixed(2)}) s`).join("; ") + ".");
    readout.textContent = `horizon ${r.horizon} s, new plan every ${every} s · Sound-LSE solve / our whole period = ${r.factor.toFixed(1)}`;
    horizon.paint(hi);
    plan.paint(every);
  }

  draw();
}
