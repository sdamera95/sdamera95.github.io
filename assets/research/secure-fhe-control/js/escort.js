// A day of the escort: 196 agents around a convoy on a 3.6 km lap, 48 laps a
// day, and the decryption budget of the fleet's key on two graphs. The route
// is drawn as wide as the key wears there, the close views ride with the
// convoy and with the detachment at one fixed scale, and the budget of each
// key is the running sum of its wear since the last re-key.
// Geometry, wear and re-keys: re-keying paper, Section 6 and the appendix on
// the mission.

import { h, s, uid, loop, playButton, fmt, clamp, path, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

const STEP_MS = 33, STEP = 24; // cycles per step: a lap of 18,000 cycles in 25 s
const START = [16, 9400]; // laps and cycles: a morning lap, the detachment on its way to the contact
const VIEW = 40, STRIP = 7; // sides of the close views, m
const NEW = 700; // cycles for which a fresh key is announced, a second of playback
const WIDE = 560; // units across a desktop column
const GRAPHS = ["torus", "ring"];
// where the fleet is, one entry per segment of the lap
const PLACE = [
  "Around the obstacle", "Where the route widens", "In open water", "Where the route narrows", "In the east turn",
  "As the detachment leaves", "With the detachment at the contact", "As the detachment returns", "In the west turn",
];

const turn = (a, b, u) => a + u * Math.atan2(Math.sin(b - a), Math.cos(b - a));
const life = (min) => (min < 100 ? `${Math.round(min)} min` : `${fmt(min / 60, 1)} h`);

export async function mount(root) {
  const d = await load("escort.json", import.meta.url);
  const per = d.frames.length, day = d.laps * d.lap;
  const starts = d.segments.map((_, i) => d.segments.slice(0, i).reduce((a, g) => a + g.n, 0));
  const segment = (t) => starts.findLastIndex((a) => a <= t % d.lap);

  // ------------------------------------------------------------------
  // the key's budget over the day

  // spent[f] is the share spent when frame f of the day begins
  const keys = GRAPHS.map((name) => {
    const { wear, rekeys } = d.graphs[name];
    const fresh = new Set(rekeys.map((k) => (k - 1) / d.every)); // a key is new at the start of cycle k
    const spent = new Float64Array(per * d.laps), saw = [[0, 1]];
    let L = 0;
    for (let f = 0; f < spent.length; f++) {
      if (fresh.has(f)) { saw.push([f * d.every, 1 - L], [f * d.every, 1]); L = 0; }
      else if (wear[f % per] !== wear[(f + per - 1) % per]) saw.push([f * d.every, 1 - L]);
      spent[f] = L;
      L += wear[f % per] * d.every;
    }
    saw.push([day, 1 - L]);
    return {
      name, wear, saw, n: rekeys.length,
      left(t) { const f = Math.floor(t / d.every); return 1 - spent[f] - wear[f % per] * (t - f * d.every); },
      isNew: (t) => rekeys.some((k) => t >= k - 1 && t < k - 1 + NEW),
      // minutes a key lasts at the rate of segment i
      life(i) { return d.dt / 60 / wear[Math.floor((starts[i] + d.segments[i].n / 2) / d.every)]; },
    };
  });

  // ------------------------------------------------------------------
  // the fleet

  // convoy centre, heading and spacing, then the same for the detachment
  function pose(t) {
    const q = (t % d.lap) / d.every, i = Math.floor(q), u = q - i, a = d.frames[i], b = d.frames[(i + 1) % per];
    return a.map((v, c) => (c === 2 || c === 6 ? turn(v, b[c], u) : v + u * (b[c] - v)));
  }

  const mid = (d.side + 1) / 2;
  const site = (v) => [mid - ((v % d.side) + 1), mid - (Math.floor(v / d.side) + 1)];
  const nMain = d.M - d.det, detRow = (site(nMain)[1] + site(d.M - 1)[1]) / 2;

  // agent positions in world axes, the detachment last
  function agents([cx, cy, a, sp, dx, dy, da, ds]) {
    return Array.from({ length: d.M }, (_, v) => {
      const [i, j] = site(v), out = v >= nMain;
      const [x, y, c, e, r] = out ? [dx, dy, Math.cos(da), Math.sin(da), ds] : [cx, cy, Math.cos(a), Math.sin(a), sp];
      const p = r * i, q = r * (out ? j - detRow : j);
      return [x + c * p - e * q, y + e * p + c * q];
    });
  }

  // ------------------------------------------------------------------
  // elements

  let t = START[0] * d.lap + START[1], box = null, colour = {};
  const ctl = loop(root, () => { t = (t + STEP) % day; draw(); }, STEP_MS);
  const play = playButton(ctl, "the escort");
  const rest = () => { if (ctl.playing) play.click(); }; // a chosen time stays
  const plan = s("svg", { role: "img", style: "--rx-minw: 0" });
  const canvas = h("canvas", { role: "img", class: "fc-escort-fleet" });
  const ledger = s("svg", { role: "img", style: "--rx-minw: 0", class: "fc-escort-ledger" });
  const lapIn = h("input", { type: "range", min: 1, max: d.laps, step: 1, "aria-label": "Lap", oninput: () => { rest(); t = (lapIn.value - 1) * d.lap + (t % d.lap); draw(); } });
  const timeIn = h("input", { type: "range", min: 0, max: d.lap - d.every, step: d.every, "aria-label": "Time in the lap", oninput: () => { rest(); t = t - (t % d.lap) + +timeIn.value; draw(); } });
  const lapOut = h("span"), timeOut = h("span");
  const place = h("span"), spec = h("span"), lives = h("span");

  root.append(
    h("div", { class: "fc-escort-plan" }, plan, canvas),
    ledger,
    h("div", { class: "rx-controls fc-escort-controls" }, play,
      h("label", {}, timeOut, timeIn), h("label", {}, lapOut, lapIn)),
    h("p", { class: "rx-account fc-escort-account" }, place, " specification ", math("\\rho_{\\mathrm{spec}}"), " is ", spec, lives));

  ledger.addEventListener("click", seek);
  ledger.addEventListener("pointermove", (e) => { if (e.buttons && e.pointerType === "mouse") seek(e); });
  function seek(e) {
    rest();
    const r = ledger.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * box.W;
    t = clamp((x - box.l0) / (box.l1 - box.l0), 0, 0.9999) * day;
    draw();
  }

  const text = (x, y, cls, str, anchor = "start") => s("text", { x, y, class: cls, "text-anchor": anchor, text: str });

  // ------------------------------------------------------------------
  // what stays still: the route, the frames of the close views, the day

  // On a phone the close views go under the map. Lengths are in units of the
  // viewBox, which is as wide as the column there.
  function layout(W) {
    const wide = W === WIDE, k = wide ? 0.229 : (W - 26) / 1570;
    const v = wide ? 156 : (W - 12) / 2, z = v / VIEW, mapH = 942 * k + 25;
    const x0 = 13 + 785 * k, y0 = 7 + 672 * k;
    const main = wide ? { x: W - v - 1, y: 14, w: v, h: v } : { x: 1, y: mapH + 26, w: v, h: v };
    const det = wide ? { x: main.x, y: main.y + v + 18, w: v, h: STRIP * z } : { x: W - v - 1, y: main.y, w: v, h: v };
    return { W, wide, k, z, main, det, H: wide ? mapH : main.y + v + 2, X: (x) => x0 + x * k, Y: (y) => y0 - y * k, l0: wide ? 66 : 4, l1: W - 6 };
  }

  function ribbon(wear, max) {
    const side = (sgn) => d.frames.flatMap(([x, y, a], i) => {
      const b = d.frames[(i + 1) % per], r = (sgn * max * wear[i]) / Math.max(...wear) / 2;
      return [[x, y, a], b].map(([px, py, pa]) => [box.X(px) - r * Math.sin(pa), box.Y(py) - r * Math.cos(pa)]);
    });
    return `${path(side(1))}Z${path(side(-1).reverse())}Z`;
  }

  let gauges = [], cursor, past, titles;

  function still() {
    const { W, wide, k, X, Y, main, det } = box, torus = keys[0];
    plan.setAttribute("viewBox", `0 0 ${W} ${box.H}`);
    const split = d.frames.filter((_, i) => d.segments[segment(i * d.every)].split);
    const low = Y(-270) + 16; // clear of the fleet's ring as it passes
    const frame = (b) => s("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 4, class: "rx-none rx-s-line" });
    titles = [text(main.x, main.y - 5, "rx-ink rx-small", ""), text(det.x, det.y - 5, "rx-ink rx-small", "")];

    plan.replaceChildren(
      ...d.obstacles.map(([x, y, r]) => s("circle", { cx: X(x), cy: Y(y), r: r * k, class: "fc-shade-strong" })),
      s("path", { d: path(split.map((f) => [X(f[4]), Y(f[5])])), class: "rx-none fc-s-p", "stroke-width": 1, opacity: 0.6 }),
      s("path", { d: ribbon(torus.wear, wide ? 9 : 7), class: "fc-k", "fill-rule": "evenodd" }),
      s("circle", { cx: X(d.contact[0]), cy: Y(d.contact[1]), r: 2.2, class: "rx-ink" }),
      text(X(40) + 12, Y(d.contact[1]) + 3, "rx-mute rx-small", "contact"),
      text(X(0), Y(350) + 10, "rx-mute rx-small", "obstacle", "middle"),
      text(X(d.obstacles[0][0]), low, "rx-ink rx-small", `a key lasts ${life(torus.life(0))}`, "middle"),
      text(X(194), low, "rx-ink rx-small", `${life(torus.life(2))} in open water`, "middle"),
      text(X(300), Y(200) - 14, "rx-ink rx-small", life(torus.life(5)), "middle"),
      text(2, 13, "rx-mute rx-small", "route width: key wear"),
      text(2, 25, "rx-mute rx-small", "on the torus"),
      frame(main), frame(det), ...titles,
      s("rect", { x: main.x + main.w - 43, y: main.y - 11, width: 10, height: 5, class: "fc-shade-strong" }),
      text(main.x + main.w, main.y - 5, "rx-mute rx-small", "convoy", "end"));

    const bw = wide ? 120 : 100, bx = X(0) - bw / 2, gy = Y(0) - 9;
    plan.append(text(X(0), gy - 8, "rx-ink rx-small", "key budget left", "middle"));
    gauges = keys.map((g, i) => {
      const y = gy + i * 15, fill = s("rect", { x: bx, y, width: bw, height: 9, rx: 2, class: "fc-k" }), pct = text(bx + bw + 6, y + 8, "rx-ink rx-small", "");
      plan.append(text(bx - 6, y + 8, "rx-ink rx-small", g.name, "end"), s("rect", { x: bx, y, width: bw, height: 9, rx: 2, class: "fc-k-tint" }), fill, pct);
      return { fill, pct, bw };
    });

    plan.setAttribute("aria-label", `The lap of the escort, its route as wide as the key wears there. On the torus a key lasts ${life(torus.life(0))} where the route is confined and ${life(torus.life(2))} in open water. A detour takes ${d.det} agents to a contact behind an obstacle.`);
    ledgers();
  }

  function ledgers() {
    const { W, wide, l0, l1 } = box, rh = 23, pitch = wide ? 30 : 39, top = 15, id = uid("fc-escort");
    const x = (c) => l0 + (c / day) * (l1 - l0), base = top + pitch * (keys.length - 1) + rh;
    ledger.setAttribute("viewBox", `0 0 ${W} ${base + 14}`);
    past = s("rect", { x: 0, y: 0, height: base + 1 });
    cursor = s("line", { y1: top - 3, y2: base + 3, class: "rx-s-ink", "stroke-width": 1.2 });
    ledger.replaceChildren(s("clipPath", { id }, past), text(l1, 9, "rx-mute rx-small", "key budget left", "end"));
    keys.forEach((g, i) => {
      const y0 = top + i * pitch, y = (v) => y0 + (1 - v) * rh;
      const area = `${path(g.saw.map(([c, v]) => [x(c), y(v)]))}L${x(day)} ${y(0)}L${x(0)} ${y(0)}Z`;
      ledger.append(
        s("path", { d: area, class: "fc-k-tint fc-s-k", "stroke-width": 0.6 }),
        s("path", { d: area, class: "fc-k", "clip-path": `url(#${id})` }),
        s("line", { x1: l0, x2: l1, y1: y(0), y2: y(0), class: "rx-s-line" }),
        ...(wide ? [text(2, y0 + 11, "rx-ink rx-label", g.name), text(2, y0 + 23, "rx-ink rx-small", `${g.n} new keys`)]
          : [text(l0, y0 - 4, "rx-ink rx-small", `${g.name}, ${g.n} new keys`)]));
    });
    for (const hr of [0, 6, 12, 18, 24]) ledger.append(text(x((hr / 24) * day), base + 12, "rx-mute rx-small", hr === 24 ? "24 h" : hr, hr === 24 ? "end" : hr ? "middle" : "start"));
    ledger.append(cursor);
    ledger.setAttribute("aria-label", `The share of the key's budget left over 24 hours. The torus takes ${keys[0].n} new keys and the ring ${keys[1].n}.`);
  }

  // ------------------------------------------------------------------
  // what moves

  function fleet(p) {
    const { W, k, z, X, Y, main, det } = box, g = canvas.getContext("2d"), u = canvas.width / W;
    const all = agents(p), split = d.segments[segment(t)].split;
    g.setTransform(u, 0, 0, u, 0, 0);
    g.clearRect(0, 0, W, box.H);

    // on the map the fleet rides in a ring, its block a little over its size
    const block = (x, y, a, sp, rows) => {
      const l = 1.4 * k * d.side * sp, w = Math.max(1.4 * k * rows * sp, 2);
      g.save();
      g.translate(X(x), Y(y));
      g.rotate(-a);
      g.beginPath();
      g.arc(0, 0, rows > 2 ? 9.5 : 8, 0, 7);
      g.fillStyle = colour.surface;
      g.strokeStyle = colour.p;
      g.lineWidth = 1.5;
      g.fill();
      g.stroke();
      g.fillStyle = colour.p;
      g.fillRect(-l / 2, -w / 2, l, w);
      g.restore();
    };
    const [cx, cy, a, sp, dx, dy, da, ds] = p;
    if (split) block(dx, dy, da, ds, 2);
    block(cx, cy, a, sp, split ? d.side - 2 : d.side);

    // a close view in the body axes of (x, y, heading): bow to the right, port up
    const view = (b, x, y, head) => {
      const c = Math.cos(head), e = Math.sin(head);
      g.save();
      g.beginPath();
      g.roundRect(b.x, b.y, b.w, b.h, 4);
      g.clip();
      g.translate(b.x + b.w / 2, b.y + b.h / 2);
      const at = (px, py) => [z * (c * (px - x) + e * (py - y)), z * (e * (px - x) - c * (py - y))];
      // the convoy: three vehicles of 4 m by 1.6 m, 5 m apart, as in the mission figure
      const [vx, vy] = at(cx, cy);
      g.save();
      g.translate(vx, vy);
      g.rotate(head - a);
      g.fillStyle = colour.mute;
      g.globalAlpha = 0.45;
      for (const o of [-5, 0, 5]) g.fillRect(z * (o - 2), z * -0.8, z * 4, z * 1.6);
      g.restore();
      all.forEach(([px, py], v) => {
        const [ax, ay] = at(px, py), hollow = v >= nMain;
        g.beginPath();
        g.arc(ax, ay, hollow ? 1.3 : 1.5, 0, 7);
        g.fillStyle = g.strokeStyle = colour.p;
        g.lineWidth = 0.8;
        if (hollow) g.stroke(); else g.fill();
      });
      g.restore();
    };
    view(main, cx, cy, a);
    view(det, dx, dy, da);
  }

  function draw() {
    if (!box) return;
    const i = segment(t), seg = d.segments[i], p = pose(t), lap = Math.floor(t / d.lap), min = Math.floor(((t % d.lap) * d.dt) / 60);
    fleet(p);
    gauges.forEach(({ fill, pct, bw }, n) => {
      const v = keys[n].left(t);
      fill.setAttribute("width", bw * v);
      pct.textContent = keys[n].isNew(t) ? "new key" : `${Math.round(100 * v)}%`;
    });
    titles[0].textContent = `${seg.split ? nMain : d.M} agents, ${fmt(p[3], 1)} m apart`;
    titles[1].textContent = `detachment of ${d.det}, ${fmt(p[7], 1)} m apart`;
    canvas.setAttribute("aria-label", `${PLACE[i]}: ${titles[0].textContent}; ${titles[1].textContent}.`);
    const x = box.l0 + (t / day) * (box.l1 - box.l0);
    past.setAttribute("width", x);
    cursor.setAttribute("x1", x);
    cursor.setAttribute("x2", x);

    lapIn.value = lap + 1;
    timeIn.value = t % d.lap;
    lapOut.textContent = `Lap ${lap + 1}`;
    timeOut.textContent = `Minute ${min}`;
    timeIn.setAttribute("aria-valuetext", timeOut.textContent);
    place.textContent = `${PLACE[i]}, the ${seg.split ? "main body's" : "fleet's"}`;
    spec.textContent = `${fmt(seg.spec)} m`;
    lives.textContent = `, and a key lasts ${keys.map((g) => `${life(g.life(i))} on the ${g.name}`).join(" and ")}.`;
  }

  // ------------------------------------------------------------------
  // size and theme

  function tint() {
    const css = getComputedStyle(root), get = (v) => css.getPropertyValue(v).trim();
    colour = { p: get("--fc-p"), mute: get("--rx-mute"), surface: get("--rx-surface") };
  }

  new ResizeObserver(() => {
    const w = root.clientWidth, W = w < 500 ? w : WIDE;
    if (!w) return;
    if (box?.W !== W) { box = layout(W); still(); }
    canvas.width = Math.round(w * devicePixelRatio);
    canvas.height = Math.round((w * box.H / W) * devicePixelRatio);
    draw();
  }).observe(root);
  new MutationObserver(() => { tint(); draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  tint();
}
