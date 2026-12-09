// How many updates the constrained optimization of the manipulator's torques
// needs to reach the first trajectory with a nonnegative exact robustness.
// Left: one run each of three measures from an initial trajectory at −0.10
// with H = 10 s (paper 1, Fig. 6(b)). Right: the median first such update
// against the horizon (paper 1, Table III), with its range for sparsemax and
// the sound LSE (paper 1, Fig. 8).

import { h, s, lin, logScale, path, load } from "../../common/js/base.js";
import { SERIES, DASH, marker, printed } from "./manipulator-weights.js";

const ORDER = ["sparsemax", "lse", "lse-plain", "gmr10", "gmr01"];
const DODGE = { sparsemax: -14, gmr10: -7, gmr01: 0, "lse-plain": 7, lse: 14 }; // keeps equal medians apart

const Y0 = 46, Y1 = 204;
const AX0 = 38, AX1 = 300, ux = lin(0, 100, AX0, AX1), ry = lin(-0.15, 0.24, Y1, Y0);
const BX0 = 372, BX1 = 548, hx = logScale(7.6, 49, BX0, BX1), ny = lin(0, 40, Y1, Y0);

export function mount(root) {
  let d = null, group = "-0.05", at = 40;

  const svg = s("svg", { viewBox: "0 0 560 238", role: "img" });
  const readout = h("div", { class: "rx-readout" });
  const groupPick = h("select", { "aria-label": "Initial exact robustness", onchange: () => { group = groupPick.value; draw(); } },
    h("option", { value: "-0.05", text: "−0.05" }), h("option", { value: "-0.10", text: "−0.10" }));
  const hPick = h("select", { "aria-label": "Horizon", onchange: () => { at = Number(hPick.value); draw(); } },
    ...[10, 20, 40].map((v) => h("option", { value: v, text: `${v} s`, selected: v === at })));
  root.append(svg, h("div", { class: "rx-controls" }, h("label", {}, "initial ρ", groupPick), h("label", {}, "horizon", hPick)), readout);

  const text = (x, y, t, cls, anchor) => s("text", { x, y, class: cls, "text-anchor": anchor, text: t });

  function legend() {
    let x = 0;
    for (const k of ORDER) {
      const { name, c, plain } = SERIES[k];
      svg.append(
        s("line", { x1: x, x2: x + 18, y1: 10, y2: 10, class: `sm-s-${c}`, "stroke-width": 1.5, "stroke-dasharray": plain ? DASH : null }),
        marker(k, x + 9, 10, 3.2),
        s("text", { x: x + 24, y: 10, "dominant-baseline": "central", class: "rx-ink rx-label", text: name }));
      x += 40 + 6 * name.length;
    }
  }

  // The run: the exact robustness after every update, and the updates at which
  // the plain LSE's smallest smoothed constraint is nonnegative on a violating trajectory.
  function drawRun() {
    const r = d.run;
    // paper 1, Fig. 6(b)
    svg.append(text(0, 34, "exact robustness", "rx-ink rx-label"), text(AX1, 34, "one run, from −0.10, H = 10 s", "rx-mute rx-small", "end"));
    const bad = r.smoothed.map((v, i) => v >= 0 && r["lse-plain"][i] < 0);
    for (let i = 0; i <= 100; i++) {
      if (!bad[i] || bad[i - 1]) continue;
      let j = i;
      while (bad[j + 1]) j++;
      const a = ux(Math.max(0, i - 0.5)), b = ux(Math.min(100, j + 0.5));
      svg.append(s("rect", { x: a, y: Y0, width: b - a, height: Y1 - Y0, class: "sm-shade" }));
    }
    for (const [v, t] of [[-0.1, "−0.1"], [0, "0"], [0.1, "0.1"], [0.2, "0.2"]]) {
      svg.append(s("line", { x1: AX0, x2: AX1, y1: ry(v), y2: ry(v), class: v === 0 ? "rx-s-ink" : "rx-s-line", "stroke-width": v === 0 ? 0.9 : 0.8 }),
        s("text", { x: AX0 - 5, y: ry(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: t }));
    }
    for (const t of [0, 50, 100]) svg.append(text(ux(t), Y1 + 13, t, "rx-mute rx-small", "middle"));
    svg.append(text((AX0 + AX1) / 2, Y1 + 30, "update", "rx-mute rx-small", "middle"));
    const line = (ys, cls, extra) => s("path", { d: path(ys.map((v, i) => [ux(i), ry(v)])), class: `rx-none ${cls}`, ...extra });
    svg.append(
      line(r.smoothed, "rx-s-mute", { "stroke-width": 1.1, "stroke-dasharray": "1.5 2.5" }),
      line(r["lse-plain"], "sm-s-l", { "stroke-width": 1.3, "stroke-dasharray": DASH }),
      line(r.lse, "sm-s-l", { "stroke-width": 1.5 }),
      line(r.sparsemax, "sm-s-q", { "stroke-width": 1.5 }));
    let kx = ux(9) + 82;
    svg.append(text(ux(9), ry(0.215), "first exact ρ ≥ 0:", "rx-ink rx-small"));
    for (const k of ["sparsemax", "lse"]) {
      const i = r[k].findIndex((v) => v >= 0);
      svg.append(marker(k, ux(i), ry(r[k][i]), 4), marker(k, kx, ry(0.215) - 3.5, 3.4), text(kx + 7, ry(0.215), `update ${i}`, "rx-ink rx-small"));
      kx += 62;
    }
    svg.append(text(ux(26), ry(0.112), "plain LSE, smoothed", "rx-mute rx-small"),
      s("rect", { x: AX1 - 134, y: Y1 - 13, width: 8, height: 8, class: "sm-shade-strong" }),
      text(AX1 - 3, Y1 - 5, "plain LSE feasible, ρ < 0", "rx-mute rx-small", "end"));
    return bad.filter(Boolean).length;
  }

  function drawFirst() {
    const f = d.first[group], rg = d.range[group];
    svg.append(text(BX0 - 30, 34, "median first update with exact ρ ≥ 0", "rx-ink rx-label"),
      s("line", { x1: hx(at), x2: hx(at), y1: Y0, y2: Y1, class: "rx-s-mute", "stroke-width": 1, "stroke-dasharray": "2 3" }));
    for (const v of [0, 10, 20, 30, 40]) {
      svg.append(s("line", { x1: BX0, x2: BX1, y1: ny(v), y2: ny(v), class: "rx-s-line", "stroke-width": 0.8 }),
        s("text", { x: BX0 - 5, y: ny(v), "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: v }));
    }
    for (const t of d.first.horizon) svg.append(text(hx(t), Y1 + 13, t, "rx-mute rx-small", "middle"));
    svg.append(text((BX0 + BX1) / 2, Y1 + 30, "horizon H (s)", "rx-mute rx-small", "middle"),
      text(hx(10) + 6, Y0 + 12, `from ${printed(group)}`, "rx-mute rx-small"));
    for (const k of ORDER) {
      const { c, plain } = SERIES[k], x = (t) => hx(t) + DODGE[k];
      for (const [i, [lo, hi]] of (rg[k] || []).entries()) {
        const t = d.first.horizon[i];
        svg.append(s("path", { d: `M${x(t) - 2.5} ${ny(lo)}h5M${x(t)} ${ny(lo)}V${ny(hi)}M${x(t) - 2.5} ${ny(hi)}h5`, class: `rx-none sm-s-${c}`, "stroke-width": 1.1 }));
      }
      svg.append(s("path", { d: path(d.first.horizon.map((t, i) => [x(t), ny(f[k][i])])), class: `rx-none sm-s-${c}`, "stroke-width": 1.1, "stroke-dasharray": plain ? DASH : null }));
      d.first.horizon.forEach((t, i) => svg.append(marker(k, x(t), ny(f[k][i]), 3.2)));
    }
  }

  function draw() {
    if (!d) return;
    svg.replaceChildren();
    legend();
    const shaded = drawRun();
    drawFirst();
    const i = d.first.horizon.indexOf(at), f = d.first[group], fin = d.final[group];
    readout.replaceChildren(
      h("span", { class: "rx-dim", text: `H = ${at} s, from ${printed(group)} · ` }),
      ORDER.map((k) => `${SERIES[k].name} ${f[k][i]}`).join(" · "),
      at === 40 ? h("span", { class: "rx-dim", text: " · exact ρ after 100 updates: " }) : "",
      at === 40 ? `sparsemax ${fin.sparsemax}, sound LSE ${fin.lse}` : "");
    const first = (k) => d.run[k].findIndex((v) => v >= 0);
    svg.setAttribute("aria-label", `Left: exact robustness against the update for one run from −0.10 with H = 10 s. `
      + `It is first nonnegative at update ${first("sparsemax")} for sparsemax and ${first("lse")} for the sound LSE; `
      + `the plain LSE reports ${shaded} trajectories with negative exact robustness as feasible. `
      + `Right: median first update with nonnegative exact robustness at 10, 20 and 40 s from ${printed(group)}: `
      + `${ORDER.map((k) => `${SERIES[k].name} ${f[k].join(", ")}`).join("; ")}.`);
  }

  load("manipulator.json", import.meta.url).then((data) => { d = data; draw(); })
    .catch(() => root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not be loaded." })));
}
