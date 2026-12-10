// The recorded mission of the co-design paper: sixteen satellites on the ring
// graph, 524 control cycles of 65 s, steered by a coordinator that computes on
// ciphertexts at the 128-bit setting. The scene draws the encrypted loop's own
// trajectory in the orbital frame, over an Earth at its true size and distance.
// Beside it are the cycle's uploads as ciphertexts: each satellite's recorded
// position is encrypted here under CKKS on a small ring. Below, on one clock,
// the largest deviation from the loop in exact arithmetic and the levels left
// in the ciphertext the coordinator retains.

import { h, s, uid, watch, reducedMotion, clamp, lin, path, fmt, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";
import { scheme } from "./ckks.js";

const RE = 6378, EARTH_RATE = 7.292e-5, INCL = 0.9, LON0 = 2.2; // km, rad/s, rad
const PACE = 3;      // cycles per second of replay
const WINDOW = 45;   // cycles shown on the scope
const TRAIL = 70;    // cycles of path behind each satellite

// the camera in the orbital frame (radial, along-track, cross-track), km
const CAM = [58, -38, -240], PITCH = 0.335, YAW = 0.135;
const F = [-Math.sin(PITCH), Math.sin(YAW) * Math.cos(PITCH), Math.cos(YAW) * Math.cos(PITCH)];
const R = [0, Math.cos(YAW), -Math.sin(YAW)];
const U = [Math.cos(PITCH), Math.sin(YAW) * Math.sin(PITCH), Math.cos(YAW) * Math.sin(PITCH)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((v) => v / Math.hypot(...a));

export function mount(root) {
  Promise.all([load("mission.json", import.meta.url), load("coast.json", import.meta.url)])
    .then(([d, coast]) => build(root, d, coast))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, d, coast) {
  const { M, K } = d, orbit = (2 * Math.PI) / d.omega / d.h; // cycles per orbit
  const at = (a, k, i) => {
    const j = Math.min(Math.floor(k), K - 1), u = k - j;
    return a[j * M + i] * (1 - u) + a[(j + 1) * M + i] * u;
  };
  const worst = Array.from({ length: K + 1 }, (_, k) => Math.max(...d.dev.slice(k * M, (k + 1) * M)));
  const shore = coast.map((l) => {
    const out = [];
    for (let j = 0; j < l.length; j += 2) {
      const lo = (l[j] * Math.PI) / 18000, la = (l[j + 1] * Math.PI) / 18000;
      out.push([RE * Math.cos(la) * Math.cos(lo), RE * Math.cos(la) * Math.sin(lo), RE * Math.sin(la)]);
    }
    return out;
  });
  const stars = Array.from({ length: 150 }, (_, j) => [(j * 0.6180339) % 1, (j * 0.7548777) % 1, 0.4 + 0.9 * ((j * 0.5698403) % 1)]);
  const ckks = scheme({ N: 32, levels: 1 });

  // ------------------------------------------------------------------
  // the page elements

  const scene = h("canvas", { role: "img", "aria-label": "Sixteen satellites in a line on a low orbit above the Earth, closing their spacing from 20 to 10 km." });
  const ct = h("canvas", { role: "img", "aria-label": "Sixteen rows of ciphertext coefficients, one row per satellite, uniformly random." });
  const svg = s("svg", { role: "img", "aria-label": "Deviation of the encrypted loop from the exact loop under the certified envelope, and the levels left in the retained ciphertext." });
  const range = h("input", { type: "range", min: 1, max: K, step: 1, "aria-label": "Control cycle", oninput: () => { set(false); k = +range.value; draw(); } });
  const btn = h("button", { class: "rx-btn", type: "button", onclick: () => set(!playing) });
  const account = h("p", { class: "rx-account" });
  const phase = (name, a, b) => h("span", { style: `flex: ${b - a} 1 0`, text: name });
  root.append(h("div", { class: "fc-tm" },
    h("div", { class: "fc-tm-top" },
      h("div", {},
        h("p", { class: "fc-tm-head" }, h("span", { text: "Satellites" }), h("span", { text: "altitude 500 km" })),
        h("div", { class: "fc-tm-scene" }, scene)),
      h("div", {},
        h("p", { class: "fc-tm-head" }, h("span", { text: "Uploads" }), h("span", {}, math("[\\![y_i(k)]\\!]"))),
        h("div", { class: "fc-tm-ct" }, ct))),
    h("div", { class: "fc-tm-scope" }, svg),
    h("div", { class: "fc-tm-ctl" },
      h("div", { class: "rx-controls" }, btn),
      h("div", {}, range,
        h("div", { class: "fc-tm-phases" }, phase("hold at 20 km", 0, d.phases[0]), phase("contract, three orbits", d.phases[0], d.phases[1]), phase("hold at 10 km", d.phases[1], K)))),
    account));

  // ------------------------------------------------------------------
  // the scene

  let col = {};
  const colours = () => {
    const c = getComputedStyle(root), v = (n) => c.getPropertyValue(n).trim();
    col = { space: v("--fc-tm-space"), earth: v("--fc-tm-earth"), coast: v("--fc-tm-coast"), glow: v("--fc-tm-glow"), star: v("--fc-tm-star"), p: v("--fc-p"), c: v("--fc-c"), ink: v("--global-text-color"), mute: v("--global-text-color-light"), surface: v("--global-card-bg-color") };
  };

  function fit(canvas) {
    const r = devicePixelRatio || 1, w = canvas.clientWidth, t = canvas.clientHeight;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(t * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(t * r); }
    const g = canvas.getContext("2d");
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, t);
    return [g, w, t];
  }

  function drawScene() {
    const [g, w, t] = fit(scene), f = w * 0.755;
    // a point of the orbital frame, relative to the camera, to pixels and depth
    const project = (q) => { const z = dot(q, F); return [w / 2 + (f * dot(q, R)) / z, t * 0.47 - (f * dot(q, U)) / z, z]; };
    g.fillStyle = col.space;
    g.fillRect(0, 0, w, t);
    if (col.star !== "transparent") {
      g.fillStyle = col.star;
      stars.forEach(([x, y, r]) => { g.globalAlpha = 0.25 + 0.4 * r; g.fillRect(x * w, y * t * 0.8, r, r); });
    }

    // the Earth's silhouette from the camera, and shells above it for the air's glow
    const C = [d.R0 + CAM[0], CAM[1], CAM[2]], cc = Math.hypot(...C), n = C.map((v) => v / cc);
    const fn = dot(F, n), ahead = unit(F.map((v, j) => v - fn * n[j])), side = [n[1] * ahead[2] - n[2] * ahead[1], n[2] * ahead[0] - n[0] * ahead[2], n[0] * ahead[1] - n[1] * ahead[0]];
    const limb = (rad) => {
      const m = (rad * rad) / cc, rr = rad * Math.sqrt(1 - (rad / cc) ** 2), pts = [];
      for (let a = -1; a <= 1; a += 0.02) pts.push(project([0, 1, 2].map((j) => n[j] * m + rr * (Math.cos(a) * ahead[j] + Math.sin(a) * side[j]) - C[j])));
      return pts.sort((x, y) => x[0] - y[0]);
    };
    const below = (pts) => { g.beginPath(); g.moveTo(-10, t + 10); pts.forEach((p) => g.lineTo(p[0], p[1])); g.lineTo(w + 10, t + 10); g.closePath(); };
    for (const [a, o] of [[95, 0.05], [70, 0.07], [48, 0.09], [30, 0.12], [15, 0.18]]) { g.globalAlpha = o; g.fillStyle = col.glow; below(limb(RE + a)); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = col.earth;
    below(limb(RE));
    g.fill();

    // coastlines, carried past by the orbit and the Earth's own rotation
    const th = (2 * Math.PI * k) / orbit, e = EARTH_RATE * k * d.h + LON0;
    const r0 = [Math.cos(th), Math.sin(th) * Math.cos(INCL), Math.sin(th) * Math.sin(INCL)];
    const t0 = [-Math.sin(th), Math.cos(th) * Math.cos(INCL), Math.cos(th) * Math.sin(INCL)];
    const n0 = [0, -Math.sin(INCL), Math.cos(INCL)], ce = Math.cos(e), se = Math.sin(e);
    g.strokeStyle = col.coast;
    g.lineWidth = 1;
    g.beginPath();
    for (const l of shore) {
      let pen = false;
      for (const p of l) {
        const v = [p[0] * ce - p[1] * se, p[0] * se + p[1] * ce, p[2]], q = [dot(v, r0), dot(v, t0), dot(v, n0)];
        const rel = [q[0] - C[0], q[1] - C[1], q[2] - C[2]];
        if (dot(q, C) < RE * RE || dot(rel, F) < 50) { pen = false; continue; }
        const [x, y] = project(rel);
        if (pen) g.lineTo(x, y); else g.moveTo(x, y);
        pen = true;
      }
    }
    g.stroke();

    // the train: its paths in the orbital frame, the ring's links and the satellites
    const pos = (j, i) => project([at(d.radial, j, i) / 1000 - CAM[0], at(d.along, j, i) / 1000 - CAM[1], at(d.cross, j, i) / 1000 - CAM[2]]);
    g.strokeStyle = col.p;
    g.lineWidth = 1.2;
    const from = Math.max(0, k - TRAIL);
    for (let i = 0; i < M; i++) {
      for (let part = 0; part < 5; part++) {
        const a = from + ((k - from) * part) / 5, b = from + ((k - from) * (part + 1)) / 5;
        g.globalAlpha = 0.08 + 0.1 * part;
        g.beginPath();
        for (let m = 0; m <= 8; m++) { const [x, y] = pos(a + ((b - a) * m) / 8, i); if (m) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
    }
    const P = Array.from({ length: M }, (_, i) => pos(k, i));
    g.globalAlpha = 0.6;
    g.setLineDash([2, 3]);
    g.beginPath();
    P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    P.map((p, i) => [p, i]).sort((a, b) => b[0][2] - a[0][2]).forEach(([p, i]) => {
      const z = clamp((w / 900) * (250 / p[2]), 0.55, 1.5), a = Math.atan2(P[Math.min(i + 1, M - 1)][1] - P[Math.max(i - 1, 0)][1], P[Math.min(i + 1, M - 1)][0] - P[Math.max(i - 1, 0)][0]);
      g.save();
      g.translate(p[0], p[1]);
      g.rotate(a);
      g.scale(z, z);
      g.fillStyle = col.p;
      g.strokeStyle = col.space;
      g.lineWidth = 1;
      for (const y of [-15, 5]) { g.fillRect(-3.5, y, 7, 10); g.strokeRect(-3.5, y, 7, 10); g.beginPath(); g.moveTo(-3.5, y + 5); g.lineTo(3.5, y + 5); g.stroke(); }
      g.fillStyle = col.ink;
      g.fillRect(-4.5, -4, 9, 8);
      g.restore();
    });

    // the spacing at the train's middle
    const [a, b] = [P[M / 2 - 1], P[M / 2]], y = Math.min(a[1], b[1]) - 34 * clamp(w / 900, 0.6, 1);
    g.strokeStyle = g.fillStyle = col.ink;
    g.lineWidth = 1;
    g.beginPath();
    for (const p of [a, b]) { g.moveTo(p[0], y - 4); g.lineTo(p[0], y + 4); }
    g.moveTo(a[0], y);
    g.lineTo(b[0], y);
    g.stroke();
    g.font = `500 13px ${getComputedStyle(root).fontFamily}`;
    g.textAlign = "center";
    g.fillText(`${fmt(spacing(), 1)} km`, (a[0] + b[0]) / 2, y - 9);
  }
  const spacing = () => (at(d.along, k, M - 1) - at(d.along, k, 0)) / 1000 / (M - 1);

  // ------------------------------------------------------------------
  // the uploads of the cycle, encrypted

  let shown = -1;
  function drawUploads() {
    const c = Math.floor(k);
    if (c === shown) return;
    shown = c;
    const [g, w, t] = fit(ct), gap = 2, rowH = t / M;
    for (let i = 0; i < M; i++) {
      const j = c * M + i, cells = ckks.picture(ckks.encrypt([d.radial[j] / 1e5, d.along[j] / 1e5, d.cross[j] / 1e5])), cw = w / cells.length;
      g.fillStyle = col.c;
      cells.forEach((v, m) => { g.globalAlpha = 0.06 + 0.94 * v; g.fillRect(m * cw, i * rowH, Math.max(1, cw - 0.6), rowH - gap); });
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------
  // the scope: both systems on one clock

  const clip = uid("fc-tm");
  function drawScope() {
    const W = Math.max(320, svg.parentElement.clientWidth), H = 148, L = 34, X1 = W - 14, wide = W > 620;
    const span = wide ? WINDOW : 20, k1 = Math.max(k, span), k0 = k1 - span;
    const x = lin(k0, k1, L, X1), yd = lin(0, 2.1, 62, 14), top = k0 < 9 ? d.levels : 19, yl = lin(0, top, 138, 86); // the fresh ciphertext starts higher than any refresh returns it
    const cyc = [];
    for (let j = Math.max(1, Math.ceil(k0)); j <= Math.floor(k); j++) cyc.push(j);
    const line = (a, y) => {
      const p = cyc.map((j) => [x(j), y(a(j))]);
      if (k0 > 1) p.unshift([x(k0), y(a(Math.floor(k0)) * (1 - (k0 % 1)) + a(Math.ceil(k0)) * (k0 % 1))]);
      if (k < K && k % 1 > 0) p.push([x(k), y(a(Math.floor(k)) * (1 - (k % 1)) + a(Math.ceil(k)) * (k % 1))]);
      return path(p);
    };
    // the retained ciphertext: a step down at each update, and back up at a refresh
    const stair = [], up = [], left = (j) => d.levels - d.spent[j - 1];
    for (let j = Math.max(1, Math.floor(k0)); j <= Math.floor(k); j++) {
      const a = x(j), b = Math.min(x(j + 1), x(k));
      if (d.refreshed[j - 1]) {
        const m = Math.min(a + 0.25 * (x(1) - x(0)), b), back = left(j) + 15;
        stair.push(`M${a} ${yl(left(j))}H${m}`);
        if (b > m) up.push(`M${m} ${yl(left(j))}L${b} ${yl(left(j) + (back - left(j)) * clamp((b - m) / (0.75 * (x(1) - x(0))), 0, 1))}`);
      } else stair.push(`M${a} ${yl(left(j))}H${b}`);
      if (j < Math.floor(k)) stair.push(`M${x(j + 1)} ${yl(d.refreshed[j - 1] ? left(j) + 15 : left(j))}V${yl(left(j + 1))}`);
    }
    const text = (tx, ty, str, cls = "rx-mute rx-label", anchor = "start") => s("text", { x: tx, y: ty, class: cls, "text-anchor": anchor, text: str });
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.replaceChildren(
      ...[[yd(0), 0], [yd(1), 1], [yd(2), 2], [yl(0), 0], [yl(18), 18], ...(top > 19 ? [[yl(top), top]] : [])].map(([y, v]) => s("g", {}, s("line", { x1: L, x2: X1, y1: y, y2: y, class: "rx-s-line", "stroke-width": 1, opacity: v ? 0.35 : 1 }), text(L - 6, y + 4, v, "rx-mute rx-small", "end"))),
      s("path", { d: line((j) => d.envelope[j - 1], yd), class: "rx-none rx-s-ink", "stroke-width": 1.5, "stroke-dasharray": "5 4" }),
      s("path", { d: line((j) => worst[j], yd), class: "rx-none fc-s-p", "stroke-width": 2, "stroke-linejoin": "round" }),
      s("clipPath", { id: clip }, s("rect", { x: L, y: 0, width: X1 - L + 6, height: H })),
      s("g", { "clip-path": `url(#${clip})` },
        s("path", { d: stair.join(""), class: "rx-none fc-s-c", "stroke-width": 2 }),
        s("path", { d: up.join(""), class: "rx-none fc-s-r", "stroke-width": 2.5 })),
      s("circle", { cx: x(k), cy: yd(worst[Math.floor(k)] * (1 - (k % 1)) + worst[Math.min(K, Math.ceil(k))] * (k % 1)), r: 4, class: "fc-p" }),
      s("circle", { cx: x(k), cy: yl(left(Math.floor(k))), r: 4, class: "fc-c", opacity: d.refreshed[Math.floor(k) - 1] && k % 1 > 0.25 ? 0 : 1 }),
      text(L, 8, wide ? "Plant: largest deviation from the exact loop (m), under the certified envelope" : "Plant: deviation from the exact loop (m)", "rx-ink rx-label"),
      text(L, 78, wide ? "Ciphertext: levels left in the retained estimate, restored by each refresh" : "Ciphertext: levels left", "rx-ink rx-label"),
    );
  }

  // ------------------------------------------------------------------
  // the clock

  let k = reducedMotion() ? 213 : 190, playing = !reducedMotion(), onScreen = false, last = 0, frame = null;
  function draw() {
    k = clamp(k, 1, K);
    range.value = Math.floor(k);
    drawScene();
    drawUploads();
    drawScope();
    const c = Math.floor(k);
    account.textContent = `In orbit ${Math.min(6, Math.floor(k / orbit) + 1)} of 6 the satellites are ${fmt(spacing(), 1)} km apart, and the encrypted loop is within ${fmt(worst[c], 2)} m of the exact one.`;
  }
  function tick(now) {
    frame = null;
    k += (PACE * Math.min(now - last, 100)) / 1000;
    last = now;
    if (k >= K) k = 1;
    draw();
    sync();
  }
  function sync() {
    if (playing && onScreen && frame === null) { frame = requestAnimationFrame(tick); }
    if (!(playing && onScreen) && frame !== null) { cancelAnimationFrame(frame); frame = null; }
  }
  function set(p) {
    playing = p;
    last = performance.now();
    btn.textContent = p ? "Pause" : "Play";
    btn.setAttribute("aria-label", `${btn.textContent} the mission`);
    sync();
  }
  const redraw = () => { shown = -1; colours(); draw(); };
  new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  new ResizeObserver(redraw).observe(root);
  watch(root, (v) => { onScreen = v; last = performance.now(); sync(); });
  colours();
  set(playing);
}
