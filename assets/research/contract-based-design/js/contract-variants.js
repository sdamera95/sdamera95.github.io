// The menu's governors without a memory under four versions of the fixed
// components' contracts, one changed at a time: how many keep the system
// requirement at that version's bounds, and how many the quotient, the
// dispatched requirement and the mission-only requirement admit. One linear
// scale, the whole menu of 288, in every panel.

import { h, s, load, fmt } from "../../common/js/base.js";

const MENU = 288; // paper 1, Table 4
const MARKS = [
  { key: "gt", name: "safe", fill: "rx-ink" },
  { key: "q", name: "quotient", fill: "cb-q" },
  { key: "d", name: "dispatched", fill: "cb-q-tint cb-s-q", stroke: 1.2 },
  { key: "m", name: "mission-only", fill: "cb-m" },
];
const M_UNSAFE_DECLARED = 96; // paper 1, Table 4

// The counts and the changed bounds are paper 1, Table 4; the declared age
// and rest error are read from the contracts.
const variants = (t) => [
  { name: "as declared", head: `age ≤ ${fmt(t.age_max_s)} s, rest error ≤ ${fmt(t.localization_rest_error_m)} m`,
    says: `As declared, 24 governors are safe at the bounds and the quotient admits exactly those. The mission-only requirement admits 120, ${M_UNSAFE_DECLARED} of them unsafe.`,
    gt: 24, q: 24, d: 12, m: 120 },
  { name: "slower perception", head: `age ≤ ${fmt(0.8)} s`,
    says: `With reports up to ${fmt(0.8)} s old, 12 governors are safe at the bounds and the quotient admits exactly those. The mission-only requirement still admits 120.`,
    gt: 12, q: 12, d: 0, m: 120 },
  { name: "faster perception", head: `age ≤ ${fmt(0.2)} s`,
    says: `With reports at most ${fmt(0.2)} s old, 24 governors are safe at the bounds and the quotient admits exactly those. The mission-only requirement still admits 120.`,
    gt: 24, q: 24, d: 12, m: 120 },
  { name: "coarser map", head: `rest error ≤ ${fmt(0.2)} m`,
    says: `With a rest error up to ${fmt(0.2)} m, no governor is safe at the bounds and the quotient admits none. The mission-only requirement still admits 120.`,
    gt: 0, q: 0, d: 0, m: 120 },
];

const LX = 70, PX = [80, 328], TL = 214, BAR = 9, PITCH = 13, PH = 82, PGAP = 14;
const H = 2 * PH + PGAP + 14;

// a bar grown from the baseline with its data end rounded
function bar(x0, y, len, cls, stroke) {
  if (len <= 0) return null;
  const r = Math.min(2, len / 2);
  return s("path", {
    d: `M${x0} ${y}h${len - r}a${r} ${r} 0 0 1 ${r} ${r}v${BAR - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${r - len}z`,
    class: cls, "stroke-width": stroke || null,
  });
}

export async function mount(root) {
  const study = await load("study.json", import.meta.url);
  const V = variants(study.thresholds);
  let sel = 0, over = null;

  const svg = s("svg", {
    viewBox: `0 0 560 ${H}`, role: "img", style: "--rx-minw: 520px",
    "aria-label": `Governors without a memory, of ${MENU}, under four contract variants. ${V.map((v) => `${v.name}, ${v.head}: safe ${v.gt}, quotient ${v.q}, dispatched ${v.d}, mission-only ${v.m}`).join(". ")}. Of the mission-only ${V[0].m}, ${M_UNSAFE_DECLARED} are unsafe at the declared bounds.`,
  });
  const readout = h("div", { class: "rx-readout" });
  const buttons = V.map((v, i) => h("button", { class: "rx-btn", type: "button", text: v.name, onclick: () => { sel = i; paint(); } }));
  const frames = [];

  root.append(svg,
    h("div", { class: "rx-key" },
      h("span", { class: "ke", text: "safe at the bounds" }),
      h("span", { class: "kq", text: "quotient" }),
      h("span", { class: "cb-contract-variants-kd", text: "dispatched requirement" }),
      h("span", { class: "km", text: "mission-only requirement" })),
    h("div", { class: "rx-controls", role: "group", "aria-label": "Contract variant" }, ...buttons),
    readout);

  function panel(v, i) {
    const x0 = PX[i % 2], y0 = (i >> 1) * (PH + PGAP), x = (n) => x0 + (n / MENU) * TL;
    const frame = s("rect", { x: x0 - 8, y: y0, width: TL + 16, height: PH - 2, rx: 5, class: "rx-none", "stroke-width": 1.2, "pointer-events": "all" });
    frames.push(frame);
    const g = s("g", {}, frame,
      s("text", { x: x0, y: y0 + 12, class: "rx-ink rx-label", "font-weight": 500, text: v.name }),
      s("text", { x: x0, y: y0 + 24, class: "rx-mute rx-small", text: v.head }),
      s("line", { x1: x0, y1: y0 + 29, x2: x0, y2: y0 + 30 + 3 * PITCH + BAR + 1, class: "rx-s-line", "stroke-width": 1 }));
    g.addEventListener("pointerenter", () => { over = i; paint(); });
    MARKS.forEach((m, k) => {
      const y = y0 + 30 + k * PITCH, n = v[m.key];
      // a count of zero has no bar: append writes a null as the text "null"
      g.append(...[
        s("rect", { x: x0, y, width: TL, height: BAR, class: "rx-blank" }),
        bar(x0, y, x(n) - x0, m.fill, m.stroke),
        s("text", { x: x(n) + 4, y: y + BAR / 2, "dominant-baseline": "central", class: "rx-ink rx-num", text: String(n) })].filter(Boolean));
    });
    return g;
  }

  for (const r of [0, 1]) {
    MARKS.forEach((m, k) => svg.append(s("text", {
      x: LX, y: r * (PH + PGAP) + 30 + k * PITCH + BAR / 2, "text-anchor": "end", "dominant-baseline": "central", class: "rx-ink rx-label", text: m.name,
    })));
  }
  V.forEach((v, i) => svg.append(panel(v, i)));
  const ay = 2 * PH + PGAP + 8;
  for (const x0 of PX) {
    svg.append(
      s("text", { x: x0, y: ay, "text-anchor": "middle", class: "rx-mute rx-small", text: "0" }),
      s("text", { x: x0 + TL / 2, y: ay, "text-anchor": "middle", class: "rx-mute rx-small", text: "governors without a memory" }),
      s("text", { x: x0 + TL, y: ay, "text-anchor": "middle", class: "rx-mute rx-small", text: String(MENU) }));
  }
  // hovering shows a variant for as long as the pointer stays; the buttons choose the one kept
  svg.addEventListener("pointerleave", () => { over = null; paint(); });

  function paint() {
    const i = over ?? sel, v = V[i];
    frames.forEach((f, k) => f.setAttribute("class", k === i ? "rx-none rx-s-accent" : "rx-none"));
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === sel)));
    readout.textContent = v.says;
  }

  paint();
}
