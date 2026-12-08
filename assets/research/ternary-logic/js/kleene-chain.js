// Kleene initialization convergence (Theorem 1,
// R_DTLGN_CDC_2026_ArXiV-camera-ready/sections/3-analysis.tex:128-142): for an
// update built from information-monotone gates and a constant input p, the
// chain from the all-Unknown state ascends in the information order and
// reaches the least fixed point after some k ≤ S steps. From a determined
// state an IM update can cycle instead (same file, :157-164), which is why
// the state starts at ⊥.

import { h, s, cell, letter, word, loop, playButton } from "./core.js";

// The slide's update map and presets (slides/PST_RDTLGN_combined.qmd:1917, :1914):
// a projection, two ANDs (min) and one OR (max), all information-monotone.
const G = (p, x) => [p[0], Math.min(x[0], p[1]), Math.max(x[0], x[1]), Math.min(x[1], x[2])];
const PRESETS = [[1, 1], [-1, 1], [1, -1], [1, 0], [0, 1]];
const S = 4; // state trits
const STEP_MS = 1100;
const HOLD = 3; // ticks to rest on a finished chain before the next preset
const SUB = ["₁", "₂", "₃", "₄"];

const same = (a, b) => a.every((v, j) => v === b[j]);
const tuple = (x) => `(${x.map(letter).join(", ")})`;

// ⊥, G(⊥), G²(⊥), ... up to the first state that G maps to itself.
function chainOf(p) {
  const c = [[0, 0, 0, 0]];
  for (let k = 0; k < 3 * S; k++) {
    const next = G(p, c[c.length - 1]);
    if (same(next, c[c.length - 1])) break;
    c.push(next);
  }
  return c;
}

export function mount(root) {
  let pi = 0, shown = 1, wait = 0;

  const svg = s("svg", { viewBox: "0 0 300 272", role: "img" });
  const cyc = s("svg", { viewBox: "0 0 230 272", role: "img", "aria-label": "A one-trit update h(k+1) = NOT h(k): from Unknown it stays Unknown at every step; from True it alternates True, False, True, False, True." });
  const readout = h("div", { class: "rx-readout" });
  const ctl = loop(root, tick, STEP_MS);
  if (!ctl.playing) shown = chainOf(PRESETS[0]).length;
  const play = playButton(ctl, "chain");
  const step = h("button", { class: "rx-btn", type: "button", text: "Step", onclick: () => { if (ctl.playing) play.click(); shown++; draw(); } });
  const presets = PRESETS.map((p, k) => h("button", {
    class: "rx-btn", type: "button", text: `p = ${tuple(p)}`, "aria-label": `Constant input p = (${word(p[0])}, ${word(p[1])})`,
    onclick: () => { pi = k; shown = 1; wait = 0; draw(); },
  }));

  // Column widths in proportion to the two viewBox widths give both drawings
  // the same scale, so their rows line up; on a phone they stack.
  root.append(
    h("div", { class: "rx-split", style: "--rx-left: 300fr; --rx-right: 230fr; --rx-minw: 0px" }, svg, cyc),
    h("div", { class: "rx-controls" }, play, step, ...presets),
    readout);

  function tick() {
    if (shown < chainOf(PRESETS[pi]).length) shown++;
    else if (wait < HOLD) wait++;
    else { pi = (pi + 1) % PRESETS.length; shown = 1; wait = 0; }
    draw();
  }

  const X0 = 88, CS = 30, GAP = 8, Y0 = 72, PITCH = 36;
  const rowY = (k) => Y0 + k * PITCH;
  const rowLabel = (g, x, r) => g.append(s("text", { x, y: rowY(r) + CS / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: r ? `k = ${r}` : "k = 0 (⊥)" }));

  // The counter-example does not change, so it is drawn once.
  cyc.append(
    s("text", { x: 4, y: 14, class: "rx-ink rx-label", text: "one trit: h(k+1) = ¬h(k)" }),
    s("text", { x: 4, y: 30, class: "rx-mute rx-small", text: "NOT is information-monotone too," }),
    s("text", { x: 4, y: 43, class: "rx-mute rx-small", text: "but from a determined state it cycles" })
  );
  for (let r = 0; r <= S; r++) rowLabel(cyc, 58, r);
  [[0, "from ⊥", "fixed point"], [1, "from T", "period 2"]].forEach(([v, head, foot], col) => {
    const x = 98 + col * 70;
    cyc.append(
      s("text", { x, y: Y0 - 8, "text-anchor": "middle", class: "rx-mute rx-small", text: head }),
      s("text", { x, y: rowY(S) + CS + 18, "text-anchor": "middle", class: col ? "rx-accent rx-small" : "rx-mute rx-small", text: foot })
    );
    for (let r = 0; r <= S; r++, v = -v || 0) cyc.append(cell(x - CS / 2, rowY(r), CS, v));
  });

  function draw() {
    const p = PRESETS[pi], c = chainOf(p), done = shown >= c.length, rows = c.slice(0, shown), k = rows.length - 1;
    svg.replaceChildren();

    svg.append(
      s("text", { x: 4, y: 14, class: "rx-ink rx-label", text: "Gₚ(h) = (p₁, h₁ ∧ p₂, h₁ ∨ h₂, h₂ ∧ h₃)" }),
      s("text", { x: 4, y: 30, class: "rx-accent rx-label", text: `constant input p = ${tuple(p)}, S = ${S}` }),
      s("text", { x: 4, y: 43, class: "rx-mute rx-small", text: "an example update; every gate is information-monotone" })
    );
    for (let j = 0; j < S; j++) svg.append(s("text", { x: X0 + j * (CS + GAP) + CS / 2, y: Y0 - 8, "text-anchor": "middle", class: "rx-mute rx-small", text: `h${SUB[j]}` }));

    for (let r = 0; r <= S; r++) {
      const y = rowY(r);
      rowLabel(svg, X0 - 10, r);
      if (r > k && done) continue;
      for (let j = 0; j < S; j++) {
        const x = X0 + j * (CS + GAP);
        if (r > k) { svg.append(cell(x, y, CS, 0, { blank: true })); continue; }
        svg.append(cell(x, y, CS, rows[r][j]));
        if (r > 0 && rows[r][j] !== rows[r - 1][j]) svg.append(s("rect", { x: x - 2.5, y: y - 2.5, width: CS + 5, height: CS + 5, rx: 5, class: "rx-none rx-s-accent", "stroke-width": 2 }));
      }
    }
    if (done) svg.append(s("text", { x: X0 + S * (CS + GAP) + 2, y: rowY(k) + CS / 2, "dominant-baseline": "central", class: "rx-ink rx-label", text: "= h*" }));
    svg.append(
      s("rect", { x: 6, y: 255, width: 11, height: 11, rx: 2, class: "rx-none rx-s-accent", "stroke-width": 2 }),
      s("text", { x: 24, y: 264, class: "rx-mute rx-small", text: "outlined: changed from U at this step" })
    );

    const up = rows.every((x, r) => !r || x.every((v, j) => v === rows[r - 1][j] || rows[r - 1][j] === 0));
    step.disabled = done;
    presets.forEach((b, j) => b.setAttribute("aria-pressed", j === pi));
    readout.replaceChildren(
      done ? (k ? `least fixed point h* = ${tuple(c[k])} after k = ${k} ≤ S = ${S} steps` : `Gₚ(⊥) = ⊥: the least fixed point is ⊥ itself, k = 0`) : `k = ${k} · next: Gₚ applied to row ${k}`,
      h("span", { class: "rx-dim", text: k ? ` · ${up ? "each step only turns U into F or T" : "a determined trit changed"}` : "" }));
    svg.setAttribute("aria-label", `Chain from the all-Unknown state for constant input p = ${tuple(p)}: ${rows.map(tuple).join(", then ")}${done ? ", a fixed point" : ""}.`);
  }

  draw();
}
