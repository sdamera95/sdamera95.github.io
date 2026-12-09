// The until node clear U_I pick at sample t with a closed prefix (paper 1,
// eq. 2): witness j is a minimum over pick at t + j and clear at t..t + j, and
// the node is the maximum over the witnesses. Values and weights are from until().

import { h, s, loop, playButton, fmt, clamp, lin } from "../../common/js/base.js";
import { until } from "./ops.js";

// paper 1, Fig. 1: approach, in the zone, waiting, three samples each
const CUT = {
  clear: [0.25, 0.25, 0.25, -0.02, -0.02, -0.02, 0.04, 0.04, 0.04],
  pick: [-1, -1, -1, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
};
// the same samples with the margin in the zone reversed in sign
const OUT = { clear: CUT.clear.map(Math.abs), pick: CUT.pick };
const EPS = 0.07; // paper 1, Fig. 1
const A = 6, B = 8; // the window: the three waiting samples

const KINDS = {
  exact: { label: "exact", fill: "rx-ink", line: "rx-s-ink", tint: "rx-blank" },
  sparsemax: { label: "sparsemax", fill: "sm-q", line: "sm-s-q", tint: "sm-q-tint" },
  lse: { label: "sound LSE", fill: "sm-l", line: "sm-s-l", tint: "sm-l-tint" },
  "lse-plain": { label: "plain LSE", fill: "sm-l-tint", line: "sm-s-l", tint: "sm-l-tint", dash: "3 2" },
  gmr: { label: "GMR (−10, 10)", fill: "sm-g", line: "sm-s-g", tint: "sm-g-tint" },
};
const spec = (kind, eps) => {
  if (kind === "exact") return { name: "exact" };
  if (kind === "gmr") return { name: "gmr", p: -10, q: 10 }; // order of paper 1, Fig. 1
  return { name: kind, eps };
};
const copy = (p) => ({ clear: [...p.clear], pick: [...p.pick] });
const round2 = (x) => Math.round(x * 100) / 100;

const LX = 82, X0 = 92, DX = 50, CW = 42, CH = 24, BH = 28;
const YC = 30, YCB = 98, YP = 106, YPB = 174, YW = 184, AY = 198, H = 226;
const NL0 = 100, NL1 = 336;
const WX0 = X0 + A * DX - 5, WX1 = X0 + B * DX + CW + 5;

export function mount(root) {
  let v = copy(CUT), kind = "sparsemax", eps = EPS, sel = { row: "clear", i: 3 }, view = null;

  const svg = s("svg", { viewBox: `0 0 560 ${H}`, role: "group", style: "--rx-minw: 560px" });
  const readout = h("div", { class: "rx-readout" });

  const kindIn = h("select", { "aria-label": "Smoothing", onchange: () => { kind = kindIn.value; draw(); } },
    ...Object.entries(KINDS).map(([k, o]) => h("option", { value: k, text: o.label })));
  kindIn.value = kind;
  const epsOut = h("span", { class: "sm-until-node-val" });
  const epsIn = h("input", { class: "sm-until-node-range", type: "range", min: 0.02, max: 0.2, step: 0.01, value: eps, "aria-label": "Worst-case error per node ε",
    oninput: () => { eps = +epsIn.value; draw(); } });
  const cellName = h("span", {});
  const cellOut = h("span", { class: "sm-until-node-val" });
  const cellIn = h("input", { class: "sm-until-node-range", type: "range", min: -1, max: 1, step: 0.01,
    oninput: () => { v[sel.row][sel.i] = round2(+cellIn.value); draw(); } });

  const ctl = loop(root, advance, 1400);
  ctl.set(false);
  const play = playButton(ctl, "the witnesses");
  play.addEventListener("click", () => { if (ctl.playing) { view = A; draw(); } });
  const halt = () => { if (ctl.playing) play.click(); };
  const views = [A, A + 1, B, null].map((j) => h("button", {
    class: "rx-btn", type: "button", text: j === null ? "max" : String(j),
    "aria-label": j === null ? "Maximum over the witnesses" : `Witness ${j}`,
    onclick: () => { halt(); view = j; draw(); },
  }));
  const preset = (p, text) => h("button", { class: "rx-btn", type: "button", text, onclick: () => { v = copy(p); draw(); } });

  root.append(svg,
    h("div", { class: "rx-controls" },
      kindIn,
      h("label", {}, "ε", epsIn, epsOut),
      h("span", { class: "sm-until-node-group", role: "group", "aria-label": "Witness" }, "Witness", ...views, play)),
    h("div", { class: "rx-controls" },
      h("label", {}, cellName, cellIn, cellOut),
      preset(CUT, "Cuts through the zone"),
      preset(OUT, "Stays out")),
    readout);

  // Play shows the witnesses in turn and stops at the maximum over them.
  function advance() {
    view = view === null ? A : view < B ? view + 1 : null;
    if (view === null) halt();
    draw();
  }

  function choose(row, i) {
    sel = { row, i };
    if (row === "pick" && i >= A && i <= B) { halt(); view = i; }
  }

  function valueCell(row, i) {
    const x = X0 + i * DX, y = row === "clear" ? YC : YP, val = v[row][i];
    const read = view === null || (row === "clear" ? i <= view : i === view);
    const g = s("g", { "data-k": `${row}-${i}`, role: "button", tabindex: 0, opacity: read ? 1 : 0.35,
      "aria-label": `${row} at sample ${i}: ${fmt(val)}. Arrow up or down to change.` });
    g.style.cursor = "pointer";
    g.append(
      s("rect", { x, y, width: CW, height: CH, rx: 3, class: `${row === "clear" && val < 0 ? "sm-shade-strong" : "rx-surface"} rx-s-line`, "stroke-width": 1 }),
      s("text", { x: x + CW / 2, y: y + CH / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-num", text: fmt(val) }));
    if (view !== null && read) g.append(s("rect", { x, y, width: CW, height: CH, rx: 3, class: "rx-none rx-s-ink", "stroke-width": 1.3 }));
    if (sel.row === row && sel.i === i) g.append(s("rect", { x: x - 2.5, y: y - 2.5, width: CW + 5, height: CH + 5, rx: 4, class: "rx-none rx-s-accent", "stroke-width": 1.6 }));
    g.addEventListener("click", () => { choose(row, i); draw(); });
    g.addEventListener("keydown", (e) => {
      const step = { ArrowUp: 0.01, ArrowDown: -0.01 }[e.key];
      const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step !== undefined) {
        e.preventDefault();
        choose(row, i);
        v[row][i] = round2(clamp(val + step * (e.shiftKey ? 10 : 1), -1, 1));
        draw();
      } else if (move !== undefined) {
        e.preventDefault();
        svg.querySelector(`[data-k="${row}-${i + move}"]`)?.focus();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        choose(row, i);
        draw();
      }
    });
    return g;
  }

  // A weight that is exactly zero is printed as 0 without a bar; a sample
  // outside the shown witness gets neither.
  function weightMark(i, base, w, K) {
    if (w === null) return null;
    const x = X0 + i * DX + CW / 2;
    const num = (y, text, cls) => s("text", { x, y, "text-anchor": "middle", class: `${cls} rx-small`, text });
    if (w === 0) return num(base - 3, "0", "rx-mute");
    const hgt = Math.max(1, w * BH), dashed = K.dash && hgt >= 4;
    return s("g", {},
      s("rect", { x: x - 12, y: base - hgt, width: 24, height: hgt, class: `${K.fill} ${dashed ? K.line : ""}`, "stroke-width": dashed ? 1 : 0, "stroke-dasharray": dashed ? K.dash : null }),
      num(base - hgt - 3, fmt(w), "rx-ink"));
  }

  function leftLabels(y, name, sym, base, K) {
    svg.append(
      s("text", { x: LX, y: y + CH / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label" }, name,
        s("tspan", { class: "rx-mute", text: `  ${sym}` })),
      s("text", { x: LX, y: base - 13, "text-anchor": "end", class: "rx-mute rx-small", text: "weight" }),
      s("text", { x: LX, y: base - 2, "text-anchor": "end", class: "rx-mute rx-small", text: K.label }),
      s("line", { x1: X0 - 4, y1: base, x2: X0 + 8 * DX + CW + 4, y2: base, class: "rx-s-line", "stroke-width": 1 }));
  }

  // Exact and smoothed node values on one line; the side at or above zero,
  // where the node reports the specification as satisfied, is shaded.
  function numberLine(exact, val, K) {
    const lo0 = Math.min(0, exact, val), hi0 = Math.max(0, exact, val);
    const span = Math.max(hi0 - lo0, 0.04) * 1.5, mid = (lo0 + hi0) / 2;
    const x = lin(mid - span / 2, mid + span / 2, NL0, NL1);
    const wide = (t) => t.length * 4.9;
    const place = (cx, t) => clamp(cx, NL0 + wide(t) / 2, NL1 - wide(t) / 2);
    const top = { x: place(x(exact), "exact"), t: "exact" }, low = { x: place(x(val), K.label), t: K.label };
    const sat = "satisfied", sx0 = NL1 - wide(sat);
    const clash = (m) => m.x + wide(m.t) / 2 > sx0 - 4;
    svg.append(
      s("rect", { x: x(0), y: AY - 8, width: NL1 - x(0), height: 16, class: "sm-shade" }),
      s("line", { x1: NL0, y1: AY, x2: NL1, y2: AY, class: "rx-s-mute", "stroke-width": 1 }),
      s("text", { x: LX, y: AY, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label" }, "until",
        s("tspan", { class: "rx-mute", text: "  ρ" })));
    if (!clash(top)) svg.append(s("text", { x: NL1, y: AY - 11, "text-anchor": "end", class: "rx-mute rx-small", text: sat }));
    else if (!clash(low)) svg.append(s("text", { x: NL1, y: AY + 18, "text-anchor": "end", class: "rx-mute rx-small", text: sat }));
    if (kind !== "exact") {
      svg.append(
        s("line", { x1: x(val), y1: AY - 8, x2: x(val), y2: AY + 8, class: K.line, "stroke-width": 3, "stroke-dasharray": K.dash || null }),
        s("text", { x: low.x, y: AY + 18, "text-anchor": "middle", class: "rx-ink rx-small", text: low.t }));
    }
    svg.append(
      s("line", { x1: x(exact), y1: AY - 8, x2: x(exact), y2: AY + 8, class: "rx-s-ink", "stroke-width": 1.5 }),
      s("text", { x: top.x, y: AY - 11, "text-anchor": "middle", class: "rx-ink rx-small", text: top.t }));
  }

  function draw() {
    const focus = svg.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const K = KINDS[kind];
    const res = until(v.clear, v.pick, 0, A, B, spec(kind, eps));
    const ex = until(v.clear, v.pick, 0, A, B, spec("exact"));
    const w = view === null ? null : res.witnesses[view - A];
    const wc = w ? v.clear.map((_, i) => (i <= view ? w.phi[i] : null)) : res.wPhi;
    const wp = w ? v.pick.map((_, i) => (i === view ? w.psi : null)) : res.wPsi;

    svg.replaceChildren(
      s("rect", { x: WX0, y: 0, width: WX1 - WX0, height: H, rx: 5, class: "sm-shade" }),
      s("text", { x: (WX0 + WX1) / 2, y: 10, "text-anchor": "middle", class: "rx-mute rx-small", text: "window I" }),
      s("rect", { x: 0, y: 2, width: 9, height: 9, rx: 2, class: "sm-shade-strong rx-s-line", "stroke-width": 1 }),
      s("text", { x: 14, y: 10, class: "rx-mute rx-small", text: "in the zone" }),
      s("text", { x: LX, y: 24, "text-anchor": "end", class: "rx-mute rx-small", text: "sample" }));
    for (let i = 0; i < 9; i++) svg.append(s("text", { x: X0 + i * DX + CW / 2, y: 24, "text-anchor": "middle", class: "rx-mute rx-small", text: String(i) }));

    leftLabels(YC, "clear", "φ", YCB, K);
    leftLabels(YP, "pick", "ψ", YPB, K);
    for (let i = 0; i < 9; i++) {
      svg.append(valueCell("clear", i), valueCell("pick", i), weightMark(i, YCB, wc[i], K), weightMark(i, YPB, wp[i], K));
    }

    numberLine(ex.value, res.value, K);
    svg.append(
      s("text", { x: WX0 - 5, y: YW + CH / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text: "min" }),
      s("text", { x: WX0 - 5, y: YW + 36, "text-anchor": "end", class: "rx-mute rx-small", text: "weight" }));
    res.witnesses.forEach((wi) => {
      const x = X0 + wi.j * DX, on = view === wi.j;
      svg.append(
        s("rect", { x, y: YW, width: CW, height: CH, rx: 3, class: `${K.tint} ${on ? "rx-s-ink" : "rx-s-line"}`, "stroke-width": on ? 1.6 : 1 }),
        s("text", { x: x + CW / 2, y: YW + CH / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-num", text: fmt(wi.value, 3) }),
        s("text", { x: x + CW / 2, y: YW + 36, "text-anchor": "middle", class: "rx-ink rx-small", text: wi.weight === 0 ? "0" : fmt(wi.weight) }));
    });

    if (focus) svg.querySelector(`[data-k="${focus}"]`)?.focus();

    const smooth = kind === "exact" ? "" : ` · ${K.label} ${fmt(w ? w.value : res.value, 3)}`;
    const exact = w ? ex.witnesses[view - A].value : ex.value;
    const inZone = v.clear.map((c, i) => (c < 0 && wc[i] !== null ? i : -1)).filter((i) => i >= 0);
    const zone = inZone.length ? `weight in the zone ${fmt(inZone.reduce((a, i) => a + wc[i], 0))}` : "no sample in the zone";
    readout.replaceChildren(
      h("span", { class: "rx-dim", text: w ? `witness ${view} · ` : "until node · " }),
      `exact ${w ? "min" : "ρ"} ${fmt(exact, 3)}${smooth} · ${zone}`);
    svg.setAttribute("aria-label", `Until node on nine samples, clear and pick, with the gradient weight on each sample. Exact robustness ${fmt(ex.value, 3)}${kind === "exact" ? "" : `, ${K.label} ${fmt(res.value, 3)}`}.`);

    views.forEach((b, k) => b.setAttribute("aria-pressed", String([A, A + 1, B, null][k] === view)));
    epsIn.disabled = kind === "exact" || kind === "gmr";
    epsIn.value = eps;
    epsOut.textContent = fmt(eps);
    cellName.textContent = `${sel.row}, sample ${sel.i}`;
    cellIn.setAttribute("aria-label", `Value of ${sel.row} at sample ${sel.i}`);
    cellIn.value = v[sel.row][sel.i];
    cellOut.textContent = fmt(v[sel.row][sel.i]);
  }

  draw();
}
