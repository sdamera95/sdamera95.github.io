// The model-based stage of the sensor-suite study (ISSE 2024, Section V,
// Figs. 2 and 7): the sensor library, every subset of it, the feasible designs
// placed by the attributes their closed-form models give them, the
// Pareto-optimal designs among these, and the designs sent on to simulation.
//
// The JSON holds one entry per feasible design, in the order of the public
// repository's recorded design table:
//   id                              the decimal encoding of the design's 13-bit selection vector
//   cost, memory, power, coverage   $, MB, W and m^3
//   pareto                          positions of the Pareto-optimal designs

import { h, s, loop, playButton, lin, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

// ISSE 2024, Fig. 2: the sensor options by kind, in the order of the selection vector
const KINDS = [
  { name: "3D lidar", plural: "3D lidars", n: 4 },
  { name: "2D laser", plural: "2D lasers", n: 4 },
  { name: "depth camera", plural: "depth cameras", n: 3 },
  { name: "RGB camera", plural: "RGB cameras", n: 2 },
];
const BITS = KINDS.reduce((a, k) => a + k.n, 0);
// ISSE 2024, Figs. 8 and 9: the approximate Pareto frontier designs evaluated in simulation
const SEVEN = [4234, 2185, 549, 785, 512, 4370, 4];
// ISSE 2024, Eq. 14: coverage is maximised, the other three are minimised
const ATTRS = [
  { key: "coverage", name: "effective coverage", unit: "m³", goal: "maximised", max: 1000000, step: 250000 },
  { key: "cost", name: "cost", unit: "$", goal: "minimised", max: 60000, step: 10000 },
  { key: "memory", name: "memory usage", unit: "MB", goal: "minimised", max: 18000, step: 3000 },
  { key: "power", name: "power consumption", unit: "W", goal: "minimised", max: 500, step: 100 },
];
const attr = (key) => ATTRS.find((a) => a.key === key);

const W = 560, H = 218;
const L = 50, R = 548, T = 16, B = 184; // the plot
const COLS = 128, PITCH = 2.8, GX = 190, GY = 13; // the grid of all subsets, one dot each
const RING = 4.2, REACH = 9;
const STEP_MS = 2200;
const LAST = 4;

const count = (x) => x.toLocaleString("en-US");
// values print to three significant figures
const sig = (x) => count(Number(x.toPrecision(3)));
const amount = (a, x) => (a.unit === "$" ? `$${sig(x)}` : `${sig(x)} ${a.unit}`);

// how many sensors of each kind the selection vector of a design switches on
function kinds(id) {
  let p = BITS;
  return KINDS.map((k) => {
    let c = 0;
    for (let j = 0; j < k.n; j++) c += (id >> --p) & 1;
    return c;
  });
}
const NUMBER = ["", "", "two ", "three ", "four "];
const sensors = (id) => kinds(id).map((c, i) => (c > 1 ? NUMBER[c] + KINDS[i].plural : c ? KINDS[i].name : "")).filter(Boolean).join(", ");

export function mount(root) {
  load("design-funnel.json", import.meta.url)
    .then((d) => panel(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function panel(root, d) {
  const n = d.id.length, all = 2 ** BITS;
  const row = new Map(d.id.map((id, i) => [id, i]));
  const pareto = new Uint8Array(n), ringed = new Uint8Array(n);
  d.pareto.forEach((i) => { pareto[i] = 1; });
  const seven = SEVEN.map((id) => row.get(id));
  seven.forEach((i) => { ringed[i] = 1; });

  let xk = "cost", yk = "coverage", sel = null, looked = "", placed = "";
  const px = new Float32Array(n), py = new Float32Array(n);

  // the sequence plays through once and rests on the last stage
  const ctl = loop(root, () => {
    stage = stage === LAST ? 0 : stage + 1;
    draw();
    if (stage === LAST) play.click();
  }, STEP_MS);
  let stage = ctl.playing ? 0 : LAST;
  const play = playButton(ctl, "the pruning sequence");
  // pressed at the end, Play starts the sequence over at once
  play.addEventListener("click", () => { if (ctl.playing && stage === LAST) go(0); });
  const hold = () => { if (ctl.playing) play.click(); };

  // ------------------------------------------------------------------
  // drawing

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });

  const catalogue = s("g", { class: "mb-design-funnel-catalogue" });
  KINDS.forEach((k, i) => {
    const y = 46 + i * 31;
    catalogue.append(s("text", { x: 12, y: y + 12, class: "rx-ink rx-label", text: k.name }));
    for (let j = 0; j < k.n; j++) catalogue.append(s("rect", { x: 90 + j * 22, y, width: 17, height: 17, rx: 2, class: "mb-shade-strong rx-s-mute", "stroke-width": 0.8 }));
  });

  const gx = (id) => GX + ((id % COLS) + 0.5) * PITCH, gy = (id) => GY + (Math.floor(id / COLS) + 0.5) * PITCH;
  const rest = s("g", { class: "mb-design-funnel-rest rx-mute" });
  for (let id = 0; id < all; id++) if (!row.has(id)) rest.append(s("circle", { cx: gx(id), cy: gy(id), r: 0.9 }));
  const gridNote = s("text", { x: GX, y: GY + (all / COLS) * PITCH + 13, class: "rx-mute rx-small mb-design-funnel-rest", text: `one dot per subset of the ${BITS} sensors` });

  // Pareto-optimal designs are drawn over the others
  const cloud = s("g"), dots = [];
  for (const i of [...Array(n).keys()].sort((a, b) => pareto[a] - pareto[b])) {
    dots[i] = s("circle", { r: 0.9, class: "mb-design-funnel-dot rx-mute" });
    cloud.append(dots[i]);
  }

  const axes = s("g", { class: "mb-design-funnel-axes" });
  const guide = s("g", { class: "mb-design-funnel-axes" });
  const rings = s("g", { class: "mb-design-funnel-seven" });
  const marks = seven.map((i) => {
    const lead = s("path", { class: "rx-none rx-s-ink", "stroke-width": 0.6 });
    const tag = s("text", { class: "rx-ink rx-label mb-design-funnel-tag", text: d.id[i] });
    const g = s("g", { class: "mb-design-funnel-move" }, lead, s("circle", { r: RING, class: "rx-none rx-s-ink", "stroke-width": 1.3 }), tag);
    rings.append(g);
    return { i, g, lead, tag, w: String(d.id[i]).length * 6.4 + 1 };
  });
  svg.append(catalogue, rest, gridNote, axes, cloud, guide, rings);

  // ------------------------------------------------------------------
  // controls and readout

  const steps = [`${BITS} sensors`, `${count(all)} subsets`, `${count(n)} feasible`, "Pareto-optimal", `${SEVEN.length} to simulation`]
    .map((text, i) => h("button", { class: "rx-btn", type: "button", text, onclick: () => { hold(); go(i); } }));

  const options = (key) => ATTRS.map((a) => h("option", { value: a.key, text: a.name, selected: a.key === key }));
  const xIn = h("select", { onchange: () => axis(xIn.value, yk === xIn.value ? xk : yk) }, options(xk));
  const yIn = h("select", { onchange: () => axis(xk === yIn.value ? yk : xk, yIn.value) }, options(yk));
  const pickIn = h("select", { onchange: () => { hold(); stage = LAST; sel = pickIn.value ? row.get(Number(pickIn.value)) : null; draw(); } },
    h("option", { value: "", text: "none" }), SEVEN.map((id) => h("option", { value: id, text: id })));

  function axis(x, y) {
    hold();
    xk = x; yk = y;
    xIn.value = x; yIn.value = y;
    if (stage < 2) stage = 2;
    draw();
  }

  const key = h("div", { class: "rx-key mb-design-funnel-key" },
    h("span", { class: "kn", text: "feasible design" }),
    h("span", { class: "km", text: "Pareto-optimal design" }),
    h("span", { class: "mb-design-funnel-ring", text: "approximate Pareto frontier design, sent to simulation" }));

  const told = h("span");
  const account = h("p", { class: "rx-account mb-design-funnel-account" });
  // each sentence is built once, so its formula is typeset once
  const SAY = [
    h("span", { text: `The component library holds ${BITS} sensors of four kinds.` }),
    h("span", {}, "Each sensor is in a suite or out of it: ", math(`2^{${BITS}} = ${count(all).replace(",", "{,}")}`), " sensor-suite options."),
    h("span", {}, `Four closed-form models give each of the ${count(n)} feasible designs its objective vector `, math("\\bar{J}(\\bar{x}) = [-E(\\bar{x}),\\ C(\\bar{x}),\\ R(\\bar{x}),\\ P(\\bar{x})]^{T}"), "."),
    h("span", { text: "A blue design is Pareto-optimal: no other design is at least as good on all four attributes and better on one." }),
    h("span", { text: `Of ${count(all)} sensor-suite options, seven go on to simulation: the approximate Pareto frontier designs, ringed.` }),
  ];

  root.append(
    h("p", { class: "rx-lede", text: "Each dot is one candidate sensor suite. Point at a dot to read it." }),
    h("div", { class: "rx-controls mb-design-funnel-steps", role: "group", "aria-label": "Pruning sequence" }, steps, play),
    h("div", { class: "mb-design-funnel-scroll" }, svg),
    key,
    h("div", { class: "rx-controls mb-design-funnel-pick" },
      h("label", {}, "x axis", xIn), h("label", {}, "y axis", yIn), h("label", {}, "design", pickIn)),
    account);

  // ------------------------------------------------------------------
  // pointing at a design

  const at = (e) => {
    const m = svg.getScreenCTM().inverse();
    return [m.a * e.clientX + m.c * e.clientY + m.e, m.b * e.clientX + m.d * e.clientY + m.f];
  };

  // Designs coincide in a two-axis view. The mark drawn on top answers:
  // a ringed design before a Pareto-optimal one before the others.
  function nearest([x, y]) {
    let best = null, bd = REACH;
    for (let i = 0; i < n; i++) {
      const back = stage === LAST && ringed[i] ? 0 : stage >= 3 && pareto[i] ? 2 : 4;
      const dist = Math.hypot(px[i] - x, py[i] - y) + back;
      if (dist < bd) { bd = dist; best = i; }
    }
    return best;
  }

  svg.addEventListener("pointermove", (e) => {
    if (stage < 2 || e.pointerType !== "mouse") return;
    const i = nearest(at(e));
    if (i === null || i === sel) return;
    sel = i;
    draw();
  });
  svg.addEventListener("pointerdown", (e) => {
    if (stage < 2) return;
    hold();
    sel = nearest(at(e));
    draw();
  });

  // ------------------------------------------------------------------
  // layout

  function axisMarks(X, Y, sx, sy) {
    axes.replaceChildren(s("path", { d: `M${L} ${T}V${B}H${R}`, class: "rx-none rx-s-mute", "stroke-width": 1 }));
    for (let v = 0; v <= X.max; v += X.step) {
      axes.append(
        s("path", { d: `M${sx(v)} ${B}v4`, class: "rx-none rx-s-mute", "stroke-width": 1 }),
        s("text", { x: sx(v), y: B + 13.5, "text-anchor": "middle", class: "rx-mute rx-small", text: count(v) }));
    }
    for (let v = 0; v <= Y.max; v += Y.step) {
      axes.append(
        s("path", { d: `M${L} ${sy(v)}h-4`, class: "rx-none rx-s-mute", "stroke-width": 1 }),
        s("text", { x: L - 6, y: sy(v) + 3.3, "text-anchor": "end", class: "rx-mute rx-small", text: count(v) }));
    }
    axes.append(
      s("text", { x: (L + R) / 2, y: B + 28, "text-anchor": "middle", class: "rx-ink rx-label", text: `${X.name} (${X.unit}), ${X.goal}` }),
      s("text", { x: 4, y: 9, class: "rx-ink rx-label", text: `${Y.name} (${Y.unit}), ${Y.goal}` }));
    if (!sized()) return;
    axes.append(s("text", { x: R, y: 9, "text-anchor": "end", class: "rx-mute rx-small", text: "dot size: effective coverage" }));
  }

  // as in Fig. 7, coverage is the size of a dot when it is on neither axis
  const sized = () => xk !== "coverage" && yk !== "coverage";

  // the id beside each ring, at the first place clear of the other rings and ids
  function tags() {
    const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const taken = marks.map((m) => [px[m.i] - RING - 1, py[m.i] - RING - 1, px[m.i] + RING + 1, py[m.i] + RING + 1]);
    for (const m of marks) {
      const x = px[m.i], y = py[m.i], w = m.w, th = 11;
      const tries = [];
      for (const gap of [2.5, 9, 16, 24]) {
        const o = RING + gap, q = o * 0.72;
        tries.push([o, -th / 2], [-o - w, -th / 2], [-w / 2, -o - th], [-w / 2, o], [q, -q - th], [q, q], [-q - w, -q - th], [-q - w, q]);
      }
      const box = ([dx, dy]) => [x + dx, y + dy, x + dx + w, y + dy + th];
      const clear = (t) => {
        const b = box(t);
        return b[0] > L + 2 && b[2] < W - 1 && b[1] > T - 6 && b[3] < B - 2 && !taken.some((o) => hit(b, o));
      };
      const t = tries.find(clear) ?? tries[0];
      taken.push(box(t));
      m.g.style.transform = `translate(${x}px, ${y}px)`;
      m.tag.setAttribute("x", t[0] + 0.5);
      m.tag.setAttribute("y", t[1] + th - 2.2);
      // a leader where the id sits away from its ring
      const cx = t[0] + w / 2, cy = t[1] + th / 2, far = Math.hypot(cx, cy) > RING + w / 2 + 6;
      const ex = Math.max(t[0], Math.min(0, t[0] + w)), ey = Math.max(t[1], Math.min(0, t[1] + th)), el = Math.hypot(ex, ey);
      m.lead.setAttribute("d", far ? `M${(ex / el) * RING} ${(ey / el) * RING}L${ex} ${ey}` : "");
    }
  }

  function layout() {
    const X = attr(xk), Y = attr(yk), sx = lin(0, X.max, L, R), sy = lin(0, Y.max, B, T);
    const grid = stage < 2, big = sized() && !grid, blue = stage >= 3;
    const look = `${grid}${big}${blue}`, place = `${grid}${xk}${yk}`;
    if (look !== looked) {
      for (let i = 0; i < n; i++) {
        const c = dots[i], near = !!pareto[i] && blue;
        c.setAttribute("r", grid ? 0.9 : big ? 0.8 + 2 * Math.sqrt(d.coverage[i] / attr("coverage").max) : near ? 2 : 1.3);
        c.classList.toggle("rx-mute", !near);
        c.classList.toggle("mb-m", near);
      }
    }
    if (place !== placed) {
      for (let i = 0; i < n; i++) {
        px[i] = grid ? gx(d.id[i]) : sx(d[xk][i]);
        py[i] = grid ? gy(d.id[i]) : sy(d[yk][i]);
        dots[i].style.transform = `translate(${px[i]}px, ${py[i]}px)`;
      }
      if (!grid) { axisMarks(X, Y, sx, sy); tags(); }
    }
    looked = look;
    placed = place;
    return { X, Y };
  }

  function go(i) {
    stage = i;
    sel = null;
    draw();
  }

  function draw() {
    const { X, Y } = layout();
    svg.setAttribute("class", `mb-design-funnel-s${stage}`);
    steps.forEach((b, i) => b.setAttribute("aria-pressed", i === stage));
    if (stage < 2) sel = null;
    pickIn.value = sel !== null && ringed[sel] ? d.id[sel] : "";

    guide.replaceChildren();
    if (sel !== null) {
      guide.append(
        s("path", { d: `M${L} ${py[sel]}H${px[sel]}V${B}`, class: "rx-none rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "2 2" }),
        s("circle", { cx: px[sel], cy: py[sel], r: 2.4, class: "rx-ink" }));
      const [E, C, M, P] = ATTRS.map((a) => `${a.name} ${amount(a, d[a.key][sel])}`);
      told.textContent = `Design ${d.id[sel]} (${sensors(d.id[sel])}) has ${E}, ${C}, ${M} and ${P}.`;
    }
    account.replaceChildren(sel === null ? SAY[stage] : told);

    const view = `${count(n)} feasible sensor-suite designs by ${X.name} and ${Y.name}`;
    svg.setAttribute("aria-label", [
      `The sensor library: ${KINDS.map((k) => `${k.n} ${k.plural}`).join(", ")}.`,
      `${count(all)} dots, one for every subset of the ${BITS} sensors.`,
      `${view}.`,
      `${view}, the Pareto-optimal designs in blue.`,
      `${view}, the Pareto-optimal designs in blue and the approximate Pareto frontier designs sent to simulation ringed: ${SEVEN.join(", ")}.`,
    ][stage]);
  }

  draw();
}
