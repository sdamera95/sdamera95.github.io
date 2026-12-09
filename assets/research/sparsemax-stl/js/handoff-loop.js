// The hold-up of paper 2 in closed loop on the rigid-body simulation, replayed
// sample by sample: both arms in the hand-off zone, beside the samples at
// which each arm is inside each cell, the window and exact robustness of every
// until constraint, and the time of every control period of both controllers.
//
// The JSON holds, with lengths in mm and samples h apart:
//   first, n           the replayed samples, first to first + n - 1
//   lead               the timeline starts this many samples before first
//   sphereRadius       the 52 collision spheres, right arm 0 to 25, left arm 26 to 51
//   chains             per arm the spheres in their order along the arm, from the shoulder
//   links              per arm the spheres of each link, from the shoulder, in
//                      their order along the link; the finger spheres last
//   hand               per arm the sphere whose centre is the hand point
//   cells, cellRadius  the five cells of the hand-off zone
//   motions            [executed motion, plan that ignores the hold-up], each with
//                      spheres (n x 52 x 3), out per cell and arm (the outside
//                      predicate x 1000, from first - lead) and clear (0.1 mm)
//   until              the until instances decided in the run: cell, visiting arm,
//                      anchor sample, window in samples, exact robustness on both motions
//   periods            the median time of each control period (s), as in paper 2 Fig. 2 (a)
//   q                  per motion the joint positions (rad, 14 per sample, right arm first)
//   kin                the forward kinematics: joint origins, axes, the shoulder
//                      placements and the hand's mount, lengths in mm
//
// The scene and the timeline share one cursor, the sample t of the run, which
// a replay in real time advances. The arms are the robot's own link meshes
// (arms.bin) posed with the forward kinematics, on a WebGL canvas under the
// drawing's marks; until the meshes arrive, and where WebGL is missing, they
// are one capsule per link, the sweep of its collision spheres.

import { h, s, uid, reducedMotion, watch, fmt, load } from "../../common/js/base.js";

const ARM = ["right arm", "left arm"];
const FILL = ["sm-p", "sm-g"];
const LINE = ["sm-s-p", "sm-s-g"];
const SIDE = ["sm-handoff-loop-r", "sm-handoff-loop-l"];
const MOTION = ["re-planned in closed loop", "plan that ignores the hold-up"];
const WIDE = 820; // root width from which the scene and the timeline sit side by side
const GUT = 46; // left gutter of the timeline, for the row labels
const TRAIL = 60; // samples of the hand's path drawn behind it
const CHUNK = 10; // samples per step of the trail's fade

// A fixed orthographic view from in front of the arms, above and to their left.
const AZ = (16 * Math.PI) / 180, EL = (20 * Math.PI) / 180;
const CAM = [Math.cos(EL) * Math.cos(AZ), Math.cos(EL) * Math.sin(AZ), Math.sin(EL)];
const RIGHT = [-Math.sin(AZ), Math.cos(AZ), 0];
const UP = [-Math.sin(EL) * Math.cos(AZ), -Math.sin(EL) * Math.sin(AZ), Math.cos(EL)];
const dot = (a, i, b) => a[i] * b[0] + a[i + 1] * b[1] + a[i + 2] * b[2];

export function mount(root) {
  load("handoff.json", import.meta.url)
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

// Maximal runs of samples where at(i) holds: [start, end) pairs.
function spans(n, at) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (!at(i)) continue;
    let j = i;
    while (j < n && at(j)) j++;
    out.push([i, j]);
    i = j;
  }
  return out;
}

function build(root, d) {
  const n = d.n, hz = 1 / d.h;
  const M = d.motions.map((m) => {
    const xyz = m.spheres, k = xyz.length / 3;
    const X = new Float32Array(k), Y = new Float32Array(k), Z = new Float32Array(k);
    for (let i = 0; i < k; i++) {
      X[i] = dot(xyz, 3 * i, RIGHT);
      Y[i] = -dot(xyz, 3 * i, UP);
      Z[i] = dot(xyz, 3 * i, CAM);
    }
    return { X, Y, Z, out: m.out, clear: m.clear };
  });
  // inside a cell: the outside predicate below zero; index by sample of the run
  const inside = (m, z, a, t) => M[m].out[z][a][d.lead + t] < 0;

  let m = 0, tick = 0;

  const sel = h("select", { "aria-label": "Motion", onchange: () => {
    m = +sel.value;
    draw();
  } }, ...MOTION.map((name, i) => h("option", { value: i, text: name })));
  const play = h("button", { class: "rx-btn", type: "button", onclick: () => toggle() });
  const scrub = h("input", { type: "range", class: "sm-handoff-loop-scrub", min: 0, max: n - 1, step: 1, value: 0, "aria-label": "Time in the run", oninput: () => setTick(+scrub.value) });
  const readout = h("div", { class: "rx-readout" });

  const scene = drawing(d, M);
  const chart = timeline(d, M, (t) => setTick(t));
  const view = h("div", { class: "sm-handoff-loop-view" }, scene.under, scene.el);

  // ------------------------------------------------------------------
  // playback in real time from the wall clock; it rests while the figure is
  // off screen, and holds the last sample a second before it starts again

  let want = !reducedMotion(), onScreen = false, timer = null, last = 0, acc = 0, hold = 0;

  const step = () => {
    const now = performance.now(), dt = Math.min(now - last, 200); // a longer gap is a hidden tab
    last = now;
    acc += dt;
    const k = Math.floor((acc * hz) / 1000);
    acc -= (k * 1000) / hz;
    if (tick < n - 1) setTick(Math.min(n - 1, tick + k));
    else if ((hold += dt) >= 1000) { hold = 0; setTick(0); }
  };

  function sync() {
    const run = want && onScreen;
    if (run && timer === null) { last = performance.now(); timer = setInterval(step, 1000 / hz); }
    if (!run && timer !== null) { clearInterval(timer); timer = null; }
    play.textContent = want ? "Pause" : "Play";
    play.setAttribute("aria-label", `${want ? "Pause" : "Play"} the replay`);
  }

  function toggle() {
    want = !want;
    sync();
  }

  const key = h("div", { class: "rx-key" },
    h("span", { class: "kp", text: ARM[0] }), h("span", { class: "kg", text: ARM[1] }),
    h("span", { class: "kq", text: "sparsemax, whole control period" }),
    h("span", { class: "kl", text: "sound LSE in CasADi and IPOPT, solve alone" }),
    h("span", { class: "sm-handoff-loop-dash", text: "control period" }));
  const left = h("div", { class: "sm-handoff-loop-left" }, view, h("div", { class: "rx-controls" }, sel, play, scrub), readout);
  const right = h("div", { class: "sm-handoff-loop-right" }, chart.el);
  const grid = h("div", { class: "sm-handoff-loop" }, left, right);
  root.append(grid, key);

  // ------------------------------------------------------------------
  // layout: side by side when the root is wide; the timeline then takes the
  // height of the scene column

  let wide = null, W = 0, H = 0;
  function layout(force) {
    const w = root.clientWidth >= WIDE;
    if (w !== wide) { grid.classList.toggle("sm-handoff-loop-wide", w); wide = w; force = true; }
    scene.size(left.clientWidth);
    const cw = right.clientWidth, ch = wide ? left.offsetHeight : 0;
    if (force || cw !== W || ch !== H) { W = cw; H = ch; draw(); }
  }
  let queued = false;
  new ResizeObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; layout(false); });
  }).observe(root);

  function draw() {
    chart.draw(W, H, m);
    paintTick();
  }

  function setTick(t) {
    tick = t;
    paintTick();
  }

  const dim = (text) => h("span", { class: "rx-dim", text });
  function paintTick() {
    const t = tick;
    scene.paint(t, m);
    chart.paint(t);
    scrub.value = t;
    scrub.setAttribute("aria-valuetext", `${fmt(t / hz, 2)} s`);
    // an arm can be inside several cells at once, since the cells overlap
    const parts = [];
    for (const a of [0, 1]) {
      const z = d.cells.map((c, i) => i).filter((c) => inside(m, c, a, t));
      if (z.length) parts.push(dim(` · ${a ? "left" : "right"} in cell${z.length > 1 ? "s" : ""} `), z.join(", "));
    }
    readout.replaceChildren(`${fmt(t / hz, 2)} s`, ...(parts.length ? parts : [dim(" · no arm in a cell")]),
      dim(" · clearance "), `${fmt(M[m].clear[t] / 10, 0)} mm`);
  }

  layout(true);
  watch(root, (v) => { onScreen = v; sync(); });
  scene.load(() => paintTick());
}

// ------------------------------------------------------------------
// the scene: the arms on a canvas beneath the drawing, which holds the
// trails, cells and labels; until the meshes are drawn, one capsule per link
// in the drawing, the sweep of the link's collision spheres, back to front

const LIGHT = [-0.5, -0.87]; // the lit side of a capsule: the upper left, as the meshes are lit

function drawing(d, M) {
  const NS = d.sphereRadius.length, R = d.sphereRadius, cr = d.cellRadius;
  const svg = s("svg", { role: "img", class: "sm-handoff-loop-scene", style: "--rx-minw: 0px" });
  const defs = s("defs");
  const capsules = s("g"), trails = s("g", { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }), cellsG = s("g"), labels = s("g");
  svg.append(defs, capsules, trails, cellsG, labels);

  // a link's spheres share one radius, so a round line through their centres
  // of that width is their sweep; a gradient across it shades it as a cylinder
  const arm = (i) => (i < NS / 2 ? 0 : 1);
  const round = { "stroke-linecap": "round", "stroke-linejoin": "round" };
  const B = d.links.flat().map((idx) => {
    const a = arm(idx[0]), id = uid("sm-handoff-link");
    const grad = s("linearGradient", { id, class: SIDE[a], gradientUnits: "userSpaceOnUse" },
      ...[0, 0.3, 0.72, 1].map((o, j) => s("stop", { offset: o, class: `sm-handoff-loop-k${j}` })));
    defs.append(grad);
    const edge = s("polyline", Object.assign({ class: `rx-none sm-handoff-loop-edge ${SIDE[a]}` }, round));
    const body = s("polyline", Object.assign({ class: "rx-none", stroke: `url(#${id})` }, round));
    return { idx, r: Math.max(...idx.map((i) => R[i])), grad, edge, body, g: s("g", {}, edge, body) };
  });

  // the trail: chunks of the hand's recent path, fainter with age
  const nch = TRAIL / CHUNK;
  const trail = [0, 1].map((a) => Array.from({ length: nch }, (_, j) => {
    const p = s("polyline", { class: LINE[a], "stroke-width": 2, "stroke-opacity": ((j + 1) / nch).toFixed(2) });
    trails.append(p);
    return p;
  }));

  const cells = d.cells.map((c) => ({ x: dot(c, 0, RIGHT), y: -dot(c, 0, UP) }));
  // an occupied cell's outline gets a rim of the card colour beneath it, so that
  // it stands out against the arm of the same colour
  const rim = cells.map(() => s("circle", { class: "rx-none sm-handoff-loop-rim" }));
  const ring = cells.map(() => s("circle", { class: "rx-none" }));
  const pip = cells.map(() => s("circle", { class: "rx-mute" }));
  cellsG.append(...rim, ...ring, ...pip);

  // the drawing's extent over every sample of both motions
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const P of M) {
    for (let i = 0; i < P.X.length; i++) {
      const r = R[i % NS];
      x0 = Math.min(x0, P.X[i] - r); x1 = Math.max(x1, P.X[i] + r);
      y0 = Math.min(y0, P.Y[i] - r); y1 = Math.max(y1, P.Y[i] + r);
    }
  }

  let k = 1, ox = 0, oy = 0, W = 0, Hs = 0;
  const PAD = 4, DROP = 24; // the cell labels sit DROP below the lowest cell
  const cellLow = Math.max(...cells.map((c) => c.y)) + cr;

  function size(w) {
    if (w === W || w < 50) return;
    W = w;
    k = (W - 2 * PAD) / (x1 - x0);
    Hs = Math.round(Math.max((y1 - y0) * k, (cellLow - y0) * k + DROP + 8) + 2 * PAD);
    ox = PAD - x0 * k;
    oy = PAD - y0 * k;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hs}`);
    svg.setAttribute("width", W);
    svg.setAttribute("height", Hs);
    place();
    painted = -1;
  }

  // fixed labels: each arm beside its shoulder on the outer side, the cells
  // fanned out below the zone on leader lines
  function place() {
    const out = [];
    const halo = (attrs) => s("text", Object.assign({ class: "rx-ink rx-small sm-handoff-loop-halo", "dominant-baseline": "central" }, attrs));
    const mid = (x0 + x1) / 2;
    for (const a of [0, 1]) {
      const sh = d.chains[a].slice(0, 3);
      let lo = Infinity, hi = -Infinity, top = Infinity, sum = 0, cnt = 0;
      for (const P of M) for (let t = 0; t < P.X.length / NS; t++) for (const i of sh) {
        const xi = P.X[t * NS + i];
        lo = Math.min(lo, xi - R[i]); hi = Math.max(hi, xi + R[i]);
        top = Math.min(top, P.Y[t * NS + i] - R[i]);
        sum += xi; cnt++;
      }
      const outer = sum / cnt < mid;
      out.push(halo({ x: ox + (outer ? lo : hi) * k + (outer ? -5 : 5), y: oy + top * k + 10, "text-anchor": outer ? "end" : "start", text: ARM[a] }));
    }
    const order = cells.map((c, i) => i).sort((i, j) => cells[i].x - cells[j].x);
    const cx = cells.reduce((a, c) => a + c.x, 0) / cells.length;
    const gap = 40, ly = oy + cellLow * k + DROP;
    order.forEach((i, j) => {
      const c = cells[i], lx = ox + cx * k + (j - (order.length - 1) / 2) * gap;
      out.push(s("line", { x1: ox + c.x * k, y1: oy + c.y * k + cr * k, x2: lx, y2: ly - 7, class: "rx-s-mute", "stroke-width": 0.7 }),
        halo({ x: lx, y: ly, "text-anchor": "middle", text: `cell ${i}` }));
    });
    labels.replaceChildren(...out);
    cells.forEach((c, i) => {
      for (const [el, r] of [[rim[i], cr * k], [ring[i], cr * k], [pip[i], 1.2]]) {
        el.setAttribute("cx", (ox + c.x * k).toFixed(1));
        el.setAttribute("cy", (oy + c.y * k).toFixed(1));
        el.setAttribute("r", r.toFixed(1));
      }
    });
  }

  let painted = -1, at = 0, am = 0;
  function paint(t, m) {
    if (!W || painted === t * 2 + m) return;
    painted = t * 2 + m;
    at = t;
    am = m;
    const P = M[m], b = t * NS;
    const px = (i) => (ox + P.X[b + i] * k).toFixed(1), py = (i) => (oy + P.Y[b + i] * k).toFixed(1);
    if (mesh) glPaint();
    else {
      for (const l of B) l.z = l.idx.reduce((z, i) => z + P.Z[b + i], 0) / l.idx.length;
      B.sort((u, v) => u.z - v.z);
      for (const l of B) {
        const i0 = l.idx[0], i1 = l.idx[l.idx.length - 1], r = l.r * k;
        const x0 = ox + P.X[b + i0] * k, y0 = oy + P.Y[b + i0] * k, x1 = ox + P.X[b + i1] * k, y1 = oy + P.Y[b + i1] * k;
        const len = Math.hypot(x1 - x0, y1 - y0);
        // the normal of the link's axis on the lit side; a link seen end on takes the light's direction
        let nx = len > 1e-3 ? -(y1 - y0) / len : LIGHT[0], ny = len > 1e-3 ? (x1 - x0) / len : LIGHT[1];
        if (nx * LIGHT[0] + ny * LIGHT[1] < 0) { nx = -nx; ny = -ny; }
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        l.grad.setAttribute("x1", (mx + nx * r).toFixed(1)); l.grad.setAttribute("y1", (my + ny * r).toFixed(1));
        l.grad.setAttribute("x2", (mx - nx * r).toFixed(1)); l.grad.setAttribute("y2", (my - ny * r).toFixed(1));
        const pts = l.idx.map((i) => `${px(i)},${py(i)}`).join(" ");
        l.edge.setAttribute("points", pts); l.edge.setAttribute("stroke-width", (2 * r + 1.6).toFixed(1));
        l.body.setAttribute("points", pts); l.body.setAttribute("stroke-width", (2 * r).toFixed(1));
        capsules.append(l.g);
      }
    }
    for (const a of [0, 1]) {
      const hi = d.hand[a];
      for (let j = 0; j < nch; j++) {
        const lo = Math.max(0, t - TRAIL + j * CHUNK), up = Math.max(0, t - TRAIL + (j + 1) * CHUNK);
        const pts = [];
        for (let q = lo; q <= up; q++) pts.push(`${(ox + P.X[q * NS + hi] * k).toFixed(1)},${(oy + P.Y[q * NS + hi] * k).toFixed(1)}`);
        trail[a][j].setAttribute("points", up > lo ? pts.join(" ") : "");
      }
    }
    cells.forEach((c, z) => {
      const by = [0, 1].filter((a) => P.out[z][a][d.lead + t] < 0);
      const w = by.length === 2 ? 2.6 : by.length ? 2.2 : 0.9;
      ring[z].setAttribute("class", `rx-none ${by.length === 2 ? "rx-s-ink" : by.length ? LINE[by[0]] : "rx-s-mute"}`);
      ring[z].setAttribute("stroke-width", w);
      rim[z].setAttribute("stroke-width", by.length ? w + 2.4 : 0);
    });
    const how = mesh ? "from the robot's link meshes" : "link by link from their collision spheres";
    svg.setAttribute("aria-label", `The two arms drawn ${how} and the five cells of the hand-off zone at ${fmt(t * d.h, 2)} s of the ${MOTION[m]}, with the recent path of each hand.`);
  }

  // The link meshes go on a canvas under the drawing, on the drawing's own
  // box, and are mapped as the drawing's viewBox is fitted into that box.
  const canvas = h("canvas");
  let mesh = null, cw = 0, ch = 0, pw = 0, ph = 0;
  // the base fades out from below the shoulders (a shoulder sphere's radius
  // under their placement) to the top of the cells, so its housings stay solid
  const sh = (d.kin.placement[0][2] + d.kin.placement[1][2]) / 2 - R[0];
  const fadeY = [-dot([0, 0, sh], 0, UP), Math.min(...cells.map((c) => c.y)) - cr];
  function glPaint() {
    if (!mesh || !W || !cw) return;
    const sc = Math.min(cw / W, ch / Hs);
    mesh.draw(at, am, sc * k, (cw - W * sc) / 2 + sc * ox, (ch - Hs * sc) / 2 + sc * oy, cw, ch, fadeY[0], fadeY[1]);
  }
  const ro = new ResizeObserver((es) => {
    // the box in device pixels, as the browser snaps it where it reports one
    // that agrees with the pixel ratio (an emulated ratio is not reported)
    const e = es[es.length - 1], dp = e.devicePixelContentBoxSize, r = devicePixelRatio;
    cw = e.contentRect.width;
    ch = e.contentRect.height;
    const ok = dp && Math.abs(dp[0].inlineSize - cw * r) < 1.5 && Math.abs(dp[0].blockSize - ch * r) < 1.5;
    pw = ok ? dp[0].inlineSize : Math.round(cw * r);
    ph = ok ? dp[0].blockSize : Math.round(ch * r);
    if (mesh) { mesh.size(pw, ph); glPaint(); }
  });
  try { ro.observe(canvas, { box: "device-pixel-content-box" }); } catch (e) { ro.observe(canvas); }

  // Loaded after the panel is up; until then, and where WebGL is missing or
  // its context is lost, the capsules stay.
  function load(ready) {
    fetched().then((buf) => {
      if (!buf) return;
      let g = null;
      try {
        // a lost context leaves the browser's placeholder on the canvas, so the canvas goes
        g = meshes(canvas, buf, d, () => { mesh = null; canvas.hidden = true; painted = -1; ready(); });
      } catch (e) {
        g = null;
      }
      if (!g) return;
      mesh = g;
      mesh.size(pw, ph);
      capsules.replaceChildren();
      painted = -1;
      ready();
      new MutationObserver(() => { if (mesh) { mesh.colours(); glPaint(); } })
        .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    });
  }

  return { el: svg, under: canvas, size, paint, load };
}

// ------------------------------------------------------------------
// the link meshes: the robot's own meshes in the frames of its links, one
// draw per link, posed with the forward kinematics of the arms

const MESHES = new URL("../data/arms.bin", import.meta.url);
let pending = null; // one fetch for every figure on the page; null in place of the file when it fails
const fetched = () => pending || (pending = fetch(MESHES).then((r) => (r.ok ? r.arrayBuffer() : null), () => null));
const KEY = new Float32Array([-0.466, 0.807, 0.362]); // towards the light in view space: the upper left, as the capsules are lit
const DEPTH = 2000; // mm of depth on each side of the base's origin

// The link frames of both arms at the joint positions q[o] to q[o + 13], right
// arm first, with the constants of kin in mm: link l of arm a (1 to 7, the hand
// as 8) at 96 a + 12 (l - 1), its rotation row by row, then its origin.
const ROT = new Float64Array(9);
export function frames(kin, q, o, out) {
  const R = ROT;
  for (let a = 0; a < 2; a++) {
    R.fill(0);
    R[0] = R[4] = R[8] = 1;
    const pl = kin.placement[a];
    let px = pl[0], py = pl[1], pz = pl[2];
    for (let j = 0; j < 7; j++) {
      const c = kin.origin[a][j], ax = kin.axis[a][j];
      px += R[0] * c[0] + R[1] * c[1] + R[2] * c[2];
      py += R[3] * c[0] + R[4] * c[1] + R[5] * c[2];
      pz += R[6] * c[0] + R[7] * c[1] + R[8] * c[2];
      // R times the rotation by q about the unit axis (x, y, z): I + sin K + (1 - cos) K K
      const x = ax[0], y = ax[1], z = ax[2], th = q[o + 7 * a + j], sn = Math.sin(th), v = 1 - Math.cos(th);
      const m00 = 1 - v * (y * y + z * z), m01 = -sn * z + v * x * y, m02 = sn * y + v * x * z;
      const m10 = sn * z + v * x * y, m11 = 1 - v * (x * x + z * z), m12 = -sn * x + v * y * z;
      const m20 = -sn * y + v * x * z, m21 = sn * x + v * y * z, m22 = 1 - v * (x * x + y * y);
      for (let i = 0; i < 9; i += 3) {
        const r0 = R[i], r1 = R[i + 1], r2 = R[i + 2];
        R[i] = r0 * m00 + r1 * m10 + r2 * m20;
        R[i + 1] = r0 * m01 + r1 * m11 + r2 * m21;
        R[i + 2] = r0 * m02 + r1 * m12 + r2 * m22;
      }
      const b = 96 * a + 12 * j;
      for (let i = 0; i < 9; i++) out[b + i] = R[i];
      out[b + 9] = px; out[b + 10] = py; out[b + 11] = pz;
    }
    // the hand: the mount's offset and rotation on link 7
    const c = kin.mountPos, U = kin.mountRot, b = 96 * a + 84;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) out[b + 3 * i + j] = R[3 * i] * U[0][j] + R[3 * i + 1] * U[1][j] + R[3 * i + 2] * U[2][j];
      out[b + 9 + i] = (i === 0 ? px : i === 1 ? py : pz) + R[3 * i] * c[0] + R[3 * i + 1] * c[1] + R[3 * i + 2] * c[2];
    }
  }
  return out;
}

const VS = `#version 300 es
layout(location = 0) in vec3 p;
layout(location = 1) in vec3 n;
layout(location = 2) in float tone;
uniform mat4 M;
uniform mat3 N;
out vec3 vn;
out float vt;
void main() {
  gl_Position = M * vec4(p, 1.0);
  vn = N * n;
  vt = tone;
}`;

// The asset's own tones about the material of its links (sRGB 0.35): its
// lighter parts lighter, its darker parts darker, in the colour of the body;
// then lit as the capsules are, lighter towards the light and darker away and
// at the silhouette. The base fades out downwards between two heights of the
// window (fade, device pixels from the bottom), so that the cells stay clear.
const FS = `#version 300 es
precision highp float;
in vec3 vn;
in float vt;
uniform vec3 base;
uniform vec3 key;
uniform vec2 fade;
out vec4 o;
void main() {
  vec3 n = normalize(vn);
  if (n.z < 0.0) n = -n;
  float u = clamp((vt - 0.35) / 0.42, -1.0, 1.0);
  vec3 a = mix(base, vec3(step(0.0, u)), 0.32 * abs(u));
  float l = dot(n, key);
  vec3 c = a * mix(0.55, 1.0, smoothstep(-0.4, 0.6, l)) * mix(0.72, 1.0, smoothstep(0.0, 0.4, n.z));
  c = mix(c, vec3(1.0), 0.28 * smoothstep(0.45, 1.0, l));
  float al = clamp((gl_FragCoord.y - fade.y) / (fade.x - fade.y), 0.0, 1.0);
  o = vec4(c * al, al);
}`;

function program(gl) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

// A colour of a custom property, in hex or rgb() notation, into out (0 to 1).
function rgb(v, out) {
  v = v.trim();
  const hex = v[0] === "#" ? (v.length === 4 ? v.slice(1).replace(/./g, "$&$&") : v.slice(1, 7)) : null;
  const num = hex ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) : (v.match(/[\d.]+/g) || []).map(Number);
  for (let i = 0; i < 3; i++) out[i] = num[i] / 255;
}

// The file arms.bin: a header with, per link, its arm (0 right, 1 left, 2 the
// base), link, vertex and index counts, and the box of its quantized
// positions (mm); then the vertices of every link (10 bytes: uint16 x3
// position, int8 x3 normal, uint8 tone), then their triangles (uint16).
function meshes(canvas, buf, d, lost) {
  const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = program(gl);
  if (!prog) return null;
  const dv = new DataView(buf), G = dv.getUint32(0, true);
  let nv = 0;
  for (let g = 0; g < G; g++) nv += dv.getUint32(12 + 40 * g, true);
  const v0 = 4 + 40 * G, i0 = v0 + 10 * nv;
  const vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, v0, 10 * nv), gl.STATIC_DRAW);
  const parts = [];
  let vo = 0, io = 0;
  for (let g = 0; g < G; g++) {
    const b = 4 + 40 * g, f = (j) => dv.getFloat32(b + 16 + 4 * j, true);
    const part = { arm: dv.getUint32(b, true), link: dv.getUint32(b + 4, true), count: dv.getUint32(b + 12, true), offset: io,
      lo: [f(0), f(1), f(2)], size: [f(3), f(4), f(5)], vao: gl.createVertexArray() };
    gl.bindVertexArray(part.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 10, vo);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 10, vo + 6);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, true, 10, vo + 9);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    vo += 10 * dv.getUint32(b + 8, true);
    io += 2 * part.count;
    parts.push(part);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, i0, io), gl.STATIC_DRAW);
  const loc = {};
  for (const u of ["M", "N", "base", "key", "fade"]) loc[u] = gl.getUniformLocation(prog, u);
  canvas.addEventListener("webglcontextlost", () => lost());

  // the right arm in its series colour, the left in its, the base in the
  // muted text colour taken part of the way to the card, so that it recedes
  const col = [new Float32Array(3), new Float32Array(3), new Float32Array(3)], card = new Float32Array(3);
  function colours() {
    const css = getComputedStyle(canvas);
    rgb(css.getPropertyValue("--sm-p"), col[0]);
    rgb(css.getPropertyValue("--sm-g"), col[1]);
    rgb(css.getPropertyValue("--rx-mute"), col[2]);
    rgb(css.getPropertyValue("--rx-surface"), card);
    for (let i = 0; i < 3; i++) col[2][i] += 0.4 * (card[i] - col[2][i]);
  }
  colours();

  const F = new Float64Array(192), T = new Float64Array(12), Mx = new Float32Array(16), Nx = new Float32Array(9);
  const ROWS = [RIGHT, UP, CAM], sc = new Float64Array(3), ex = new Float64Array(3);
  // sk, bx, by: the drawing's scale and offsets in CSS pixels of the canvas box
  // (cw x ch); y0, y1: the drawing's heights (mm) between which the base fades out
  function draw(t, m, sk, bx, by, cw, ch, y0, y1) {
    frames(d.kin, d.q[m], 14 * t, F);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog);
    gl.uniform3fv(loc.key, KEY);
    const dy = canvas.height / ch;
    // clip coordinates of a point p of the base frame (mm): x = 2 sk / cw RIGHT . p + ex,
    // y = 2 sk / ch UP . p + ey, z = -CAM . p / DEPTH
    sc[0] = 2 * sk / cw; sc[1] = 2 * sk / ch; sc[2] = -1 / DEPTH;
    ex[0] = 2 * bx / cw - 1; ex[1] = 1 - 2 * by / ch; ex[2] = 0;
    for (let g = 0; g < parts.length; g++) {
      const pt = parts[g], o = pt.arm < 2 ? 96 * pt.arm + 12 * (pt.link - 1) : -1;
      for (let i = 0; i < 12; i++) T[i] = o < 0 ? +(i === 0 || i === 4 || i === 8) : F[o + i];
      for (let r = 0; r < 3; r++) {
        const v = ROWS[r], s0 = sc[r];
        const w0 = v[0] * T[0] + v[1] * T[3] + v[2] * T[6], w1 = v[0] * T[1] + v[1] * T[4] + v[2] * T[7], w2 = v[0] * T[2] + v[1] * T[5] + v[2] * T[8];
        Nx[r] = w0; Nx[3 + r] = w1; Nx[6 + r] = w2;
        Mx[r] = s0 * w0 * pt.size[0]; Mx[4 + r] = s0 * w1 * pt.size[1]; Mx[8 + r] = s0 * w2 * pt.size[2];
        Mx[12 + r] = s0 * (w0 * pt.lo[0] + w1 * pt.lo[1] + w2 * pt.lo[2] + v[0] * T[9] + v[1] * T[10] + v[2] * T[11]) + ex[r];
      }
      Mx[15] = 1;
      gl.uniformMatrix4fv(loc.M, false, Mx);
      gl.uniformMatrix3fv(loc.N, false, Nx);
      gl.uniform3fv(loc.base, col[Math.min(pt.arm, 2)]);
      if (pt.arm < 2) gl.uniform2f(loc.fade, -1, -2);
      else gl.uniform2f(loc.fade, (ch - by - sk * y0) * dy, (ch - by - sk * y1) * dy);
      gl.bindVertexArray(pt.vao);
      gl.drawElements(gl.TRIANGLES, pt.count, gl.UNSIGNED_SHORT, pt.offset);
    }
    gl.bindVertexArray(null);
  }

  function size(w, hh) {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== hh) canvas.height = hh;
  }

  return { draw, size, colours };
}

// ------------------------------------------------------------------
// the timeline: cells and until windows, until robustness, control periods

function timeline(d, M, pickTick) {
  const n = d.n, L = d.lead, hz = 1 / d.h, ps = d.periods;
  const per = Math.round(ps.control * hz); // samples per control period
  const svg = s("svg", { role: "img", class: "sm-handoff-loop-plot", style: "--rx-minw: 0px" });
  const base = s("g"), cursor = s("g", { "pointer-events": "none" });
  svg.append(base, cursor);

  // one robustness axis for both motions
  const rho = d.until.flatMap((u) => u.rho);
  const rlo = Math.min(0, ...rho), rhi = Math.max(...rho);
  // paper 2, Fig. 2 (a) plots the control periods after the first
  const tmax = Math.max(...ps.ours.slice(1), ...ps.lse.slice(1));

  let X0 = GUT, X1 = 400, top = 0, bottom = 0;
  const x = (smp) => X0 + ((smp - (d.first - L)) * (X1 - X0)) / (n + L); // a sample of the episode
  const xt = (t) => x(d.first + t + 0.5); // the middle of sample t of the run

  function draw(W, H, m) {
    X1 = Math.max(W, 300) - 4;
    // heights: axis 22, three headings of 16, lanes 5 x lh + 4 x 3, panels hr and hp,
    // gaps 2 x 8; the robustness panel gets the larger share, for the marks near zero
    const fixed = 22 + 48 + 12 + 16 + 4;
    const rest = Math.max(300, H || 390) - fixed;
    const lh = Math.max(18, Math.min(22, rest / 15)), hr = 0.55 * (rest - 5 * lh), hp = rest - 5 * lh - hr;
    const g = [];
    const head = (y, text) => s("text", { x: 0, y, "dominant-baseline": "central", class: "rx-mute rx-small", text });
    const gut = (y, text) => s("text", { x: X0 - 6, y, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text });

    // time axis, 0 s at the first sample of the run
    const secs = n / hz;
    g.push(s("line", { x1: X0, y1: 18, x2: X1, y2: 18, class: "rx-s-mute", "stroke-width": 0.8 }));
    for (let q = 0; q <= secs; q++) {
      g.push(s("line", { x1: x(d.first + q * hz), y1: 18, x2: x(d.first + q * hz), y2: q % 2 ? 21 : 23, class: "rx-s-mute", "stroke-width": 0.8 }));
      if (q % 2 === 0) g.push(s("text", { x: x(d.first + q * hz), y: 7, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-mute rx-small", text: `${q} s` }));
    }

    // lanes: per cell a bar per arm where it is inside, the bracket of each until
    // window on its visitor's side, and an ink mark where both arms are inside
    let y = 22 + 9;
    top = y - 4;
    g.push(head(y, "inside each cell, until windows"));
    y += 9;
    const P = M[m];
    for (let z = 0; z < d.cells.length; z++) {
      const bh = 3.5, yb = [y + 5.5, y + lh - 5.5 - bh];
      g.push(gut(y + lh / 2, `cell ${z}`), s("rect", { x: X0, y, width: X1 - X0, height: lh, class: "rx-blank" }));
      for (const a of [0, 1]) {
        for (const [i, j] of spans(n + L, (i) => P.out[z][a][i] < 0)) {
          g.push(s("rect", { x: x(d.first - L + i), y: yb[a], width: x(d.first - L + j) - x(d.first - L + i), height: bh, class: FILL[a] },
            s("title", { text: `${ARM[a]} inside cell ${z}, ${fmt((i - L) / hz, 2)} s to ${fmt((j - L) / hz, 2)} s` })));
        }
      }
      for (const [i, j] of spans(n + L, (i) => P.out[z][0][i] < 0 && P.out[z][1][i] < 0)) {
        const xa = x(d.first - L + i), w = Math.max(3, x(d.first - L + j) - xa);
        g.push(s("rect", { x: xa + (x(d.first - L + j) - xa - w) / 2, y: y + 1.5, width: w, height: lh - 3, class: "rx-ink" },
          s("title", { text: `both arms inside cell ${z}, ${fmt((i - L) / hz, 2)} s to ${fmt((j - L) / hz, 2)} s` })));
      }
      for (const u of d.until.filter((u) => u.cell === z)) {
        const a = u.arm, xa = x(u.anchor), xb = x(u.anchor + u.window), yl = a ? y + lh - 1.5 : y + 1.5, dy = a ? -3 : 3;
        g.push(s("path", { d: `M${xa.toFixed(1)} ${(yl + dy).toFixed(1)}V${yl.toFixed(1)}H${xb.toFixed(1)}V${(yl + dy).toFixed(1)}`, class: `rx-none ${LINE[a]}`, "stroke-width": 1.2 },
          s("title", { text: `until window of a visit by the ${ARM[a]}, ${fmt((u.anchor - d.first) / hz, 2)} s to ${fmt((u.anchor + u.window - 1 - d.first) / hz, 2)} s` })));
      }
      y += lh + 3;
    }

    // exact robustness of each until constraint at its anchor
    y += 8 - 3 + 8;
    g.push(head(y, "exact robustness of the until constraints"));
    y += 9;
    const ry = (v) => y + 4 + ((rhi - v) * (hr - 8)) / (rhi - rlo);
    for (let v = 0; v <= rhi; v += 2) {
      g.push(s("line", { x1: X0, y1: ry(v), x2: X1, y2: ry(v), class: v ? "rx-s-line" : "rx-s-ink", "stroke-width": v ? 0.7 : 0.9 }), gut(ry(v), fmt(v, 0)));
    }
    for (const u of d.until) {
      const v = u.rho[m], xa = x(u.anchor);
      g.push(s("g", {},
        s("line", { x1: xa, y1: ry(0), x2: xa, y2: ry(v), class: "rx-s-ink", "stroke-width": 1 }),
        s("circle", { cx: xa, cy: ry(v), r: 2.6, class: "rx-ink" }),
        s("title", { text: `cell ${u.cell}, visit by the ${ARM[u.arm]} from ${fmt((u.anchor - d.first) / hz, 2)} s: ρ = ${fmt(v, 2)}` })));
    }
    y += hr;

    // time of each control period, over the samples the period covers; the
    // controllers re-plan the executed motion, so the panel recedes for the plan
    y += 8 + 8;
    const q = [head(y, "time per control period (s)")];
    y += 9;
    const tmx = Math.ceil(tmax * 10) / 10;
    const py = (v) => y + hp - 2 - (v * (hp - 6)) / tmx;
    for (let v = 0; v <= tmx + 1e-9; v += 0.5) q.push(gut(py(v), fmt(v, 1)));
    q.push(s("line", { x1: X0, y1: py(0), x2: X1, y2: py(0), class: "rx-s-mute", "stroke-width": 0.8 }));
    ps.ours.forEach((v, p) => {
      if (!p) return;
      const a = x(d.first + p * per), b = x(d.first + (p + 1) * per), w = (b - a) * 0.36, c = (a + b) / 2;
      q.push(s("g", {},
        s("rect", { x: c - w - 0.5, y: py(v), width: w, height: py(0) - py(v), class: "sm-q" }),
        s("rect", { x: c + 0.5, y: py(ps.lse[p]), width: w, height: py(0) - py(ps.lse[p]), class: "sm-l" }),
        s("title", { text: `control period ${p}: sparsemax ${fmt(v, 2)} s, sound LSE ${fmt(ps.lse[p], 2)} s` })));
    });
    q.push(s("line", { x1: X0, y1: py(ps.control), x2: X1, y2: py(ps.control), class: "rx-s-ink", "stroke-width": 1, "stroke-dasharray": "4 3" }));
    g.push(s("g", { opacity: m ? 0.35 : null }, ...q));
    y += hp;
    bottom = y;

    base.replaceChildren(...g);
    cursor.replaceChildren(s("path", { d: "M-4.5 12 h9 l-4.5 6 z", class: "rx-accent" }),
      s("line", { x1: 0, y1: 18, x2: 0, y2: bottom, class: "rx-s-accent", "stroke-width": 1.3 }));
    svg.setAttribute("viewBox", `0 0 ${X1 + 4} ${bottom + 2}`);
    svg.setAttribute("aria-label", `Over the ${fmt(n / hz, 1)} s of the ${MOTION[m]}: the samples at which each arm is inside each cell with the window of every until constraint, the exact robustness of the ${d.until.length} until constraints at their anchors, and the time of each control period after the first for both controllers, with a cursor at the current sample.`);
  }

  function paint(t) {
    cursor.setAttribute("transform", `translate(${xt(t).toFixed(2)} 0)`);
  }

  // Pointer on the timeline moves the cursor; a mouse can drag it, a touch
  // moves it with a tap, so that a swipe still scrolls the page.
  const pick = (e) => {
    const b = svg.getBoundingClientRect(), vx = ((e.clientX - b.left) / b.width) * (X1 + 4);
    if (vx < X0 - 4 || vx > X1 + 4) return;
    const smp = Math.floor(((vx - X0) / (X1 - X0)) * (n + L)) - L;
    pickTick(Math.max(0, Math.min(n - 1, smp)));
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    pick(e);
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) pick(e); });
  svg.addEventListener("lostpointercapture", () => { dragging = false; });
  svg.addEventListener("click", (e) => { if (e.pointerType !== "mouse") pick(e); });

  return { el: svg, draw, paint };
}
