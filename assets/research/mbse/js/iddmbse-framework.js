// The IDDMBSE process flow over the MBSE V-process (arXiv 2606.06727, the
// framework figure), with the figure's own labels, tool marks and photos. The
// flow runs left to right along one line. The data loop stands above the
// modeling hub, and each block's tools stand under it.

import { s, uid } from "../../common/js/base.js";

const W = 680, H = 338;
const YM = 195; // the line the flow runs along
const BW = 84, BH = 64; // a block of the flow
const TOP = YM - BH / 2;
const COL = { use: 2, stack: 116, map: 252, hub: 366, dse: 480, vv: 594 }; // left edge of each station
const STACK_W = 106, STORE_W = 88, STORE_H = 74, STORE_GAP = 6; // the dashed group and the model stores in it
const ROW = [235, 269, 303], ROW_H = 30; // the rows of tool marks under the blocks
const ENV = [45, 90, 135], TILE = 36; // centre line of each environment and of its photo
const PHOTO_W = 84, PHOTO_H = 42;

const NAME = "mb-iddmbse-framework-name", NOTE = "mb-iddmbse-framework-note";

const FLOW = "A flow from use case modeling through autonomy stack modeling of requirements, structural models and behavioral models, to behavior mapping and requirements allocation, to the IDDMBSE modeling hub, which exchanges data with simulation and testbed runs of the autonomy stack, on to design space exploration and trade-off analysis and to verification and validation, with feedback arrows to refine the architecture and to check design feasibility.";

// each mark: its file and the width and height it is drawn at
const MARK = {
  ros: ["ros.png", 37.6, 10],
  ros2: ["ros2.jpg", 45.5, 10],
  isaac: ["nvidia-isaac.jpg", 30, 29.5],
  gazebo: ["gazebo.jpg", 21.1, 30],
  sysml: ["sysml.jpg", 66.7, 40],
  python: ["python.png", 24.7, 25],
  redis: ["redis.png", 25, 25],
  rest: ["rest-api.png", 75.3, 23],
  sqlite: ["sqlite.png", 40, 18.5],
  flask: ["flask.jpg", 26.4, 24],
  cplex: ["ibm-cplex.jpg", 22, 19.7],
  optcad: ["consol-optcad.jpg", 22, 22.9],
  jump: ["jump.jpg", 22, 21.5],
  gurobi: ["gurobi.jpg", 76, 22.1],
  matlab: ["matlab-simulink.jpg", 65.8, 23],
  prism: ["prism.png", 63.6, 23],
  uppaal: ["uppaal.jpg", 77.4, 30],
};

const media = (name) => new URL(`../media/iddmbse/${name}`, import.meta.url).href;

export function mount(root) {
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": FLOW, class: "mb-iddmbse-framework", style: "--rx-minw: 640px" });
  svg.append(...feedback(), ...flow(), ...dataLoop(), ...tools());
  root.append(svg);
}

// ------------------------------------------------------------------
// text, lines and arrows

const label = (x, y, text, cls, anchor = "middle") => s("text", { x, y, "text-anchor": anchor, "dominant-baseline": "central", class: cls, text });

// the rows of one label, centred on (x, y)
const rows = (x, y, lines, cls, pitch) => lines.map((t, i) => label(x, y + (i - (lines.length - 1) / 2) * pitch, t, cls));

const unit = ([x1, y1], [x2, y2]) => {
  const n = Math.hypot(x2 - x1, y2 - y1);
  return [(x2 - x1) / n, (y2 - y1) / n];
};

// The d attribute of a line through pts with its corners rounded by r.
function route(pts, r) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i], a = unit(pts[i - 1], pts[i]), b = unit(pts[i], pts[i + 1]);
    d += `L${px - a[0] * r} ${py - a[1] * r}Q${px} ${py} ${px + b[0] * r} ${py + b[1] * r}`;
  }
  const [ex, ey] = pts[pts.length - 1];
  return `${d}L${ex} ${ey}`;
}

// An arrow through pts, its head at the last point and, with both, at the first as well.
function arrow(pts, { ink = "ink", width = 2.2, len = 7.5, r = 0, both = false } = {}) {
  const p = pts.map((q) => q.slice()), n = p.length;
  const tip = pts[n - 1], tail = pts[0], u = unit(pts[n - 2], tip), v = unit(pts[1], tail);
  // the line stops inside the head, so that the tip stays sharp
  p[n - 1] = [tip[0] - u[0] * len * 0.8, tip[1] - u[1] * len * 0.8];
  if (both) p[0] = [tail[0] - v[0] * len * 0.8, tail[1] - v[1] * len * 0.8];
  const head = ([x, y], [ux, uy]) => {
    const bx = x - ux * len, by = y - uy * len, hw = len * 0.5;
    return `M${x} ${y}L${bx - uy * hw} ${by + ux * hw}L${bx + uy * hw} ${by - ux * hw}Z`;
  };
  return [
    s("path", { d: route(p, r), class: `rx-none rx-s-${ink}`, "stroke-width": width }),
    s("path", { d: head(tip, u) + (both ? head(tail, v) : ""), class: `rx-${ink}` }),
  ];
}

// ------------------------------------------------------------------
// blocks, stores, marks and photos

function block(x, lines, family) {
  return s("g", { class: `mb-iddmbse-framework-${family}` },
    s("rect", { x, y: TOP, width: BW, height: BH, rx: 4, class: "mb-iddmbse-framework-face" }),
    ...rows(x + BW / 2, YM, lines, `rx-ink ${NAME}`, 13.4));
}

// A store drawn as a cylinder, from its top left corner; ry is the half height of its lid.
function store(x, y, w, hh, ry, family) {
  const r = w / 2;
  return s("g", { class: `mb-iddmbse-framework-${family}` },
    s("path", { d: `M${x} ${y + ry}V${y + hh - ry}A${r} ${ry} 0 0 0 ${x + w} ${y + hh - ry}V${y + ry}`, class: "mb-iddmbse-framework-face" }),
    s("ellipse", { cx: x + r, cy: y + ry, rx: r, ry, class: "mb-iddmbse-framework-lid" }));
}

const chip = (x, y, w, hh) => s("rect", { x, y, width: w, height: hh, rx: 3, class: "mb-iddmbse-framework-chip" });

function clipped(el, x, y, w, hh, r) {
  const id = uid("mb-iddmbse-framework-clip");
  return [s("clipPath", { id }, s("rect", { x, y, width: w, height: hh, rx: r })), s("g", { "clip-path": `url(#${id})` }, el)];
}

// The image of a mark, centred on (cx, cy). A mark whose file has a white
// ground is multiplied onto the chip under it.
function image(key, cx, cy) {
  const [file, w, hh] = MARK[key];
  return s("image", { href: media(file), x: cx - w / 2, y: cy - hh / 2, width: w, height: hh, class: file.endsWith(".jpg") ? "mb-iddmbse-framework-white" : null });
}

// a mark on its chip, in the cell from (x, y)
const mark = (key, x, y, w, hh = ROW_H) => [chip(x, y, w, hh), image(key, x + w / 2, y + hh / 2)];

function photo(file, x, y) {
  return [
    ...clipped(s("image", { href: media(file), x, y, width: PHOTO_W, height: PHOTO_H, preserveAspectRatio: "xMidYMid slice" }), x, y, PHOTO_W, PHOTO_H, 2),
    s("rect", { x, y, width: PHOTO_W, height: PHOTO_H, rx: 2, class: "rx-none rx-s-mute", "stroke-width": 0.75 }),
  ];
}

// ------------------------------------------------------------------
// the flow along the line

function flow() {
  const sx = COL.stack + (STACK_W - STORE_W) / 2, pitch = STORE_H + STORE_GAP, ry = 8;
  const y0 = YM - STORE_H / 2 - pitch; // top of the first store; the second is centred on the line
  const stores = [["req", ["Requirements"]], ["str", ["Structural", "Models"]], ["beh", ["Behavioral", "Models"]]];
  const ends = [COL.use + BW, COL.stack + STACK_W, COL.map + BW, COL.hub + BW, COL.dse + BW];
  const starts = [COL.stack, COL.map, COL.hub, COL.dse, COL.vv];
  return [
    block(COL.use, ["Use Case", "Modeling"], "neu"),
    s("rect", { x: COL.stack, y: y0 - 9, width: STACK_W, height: 3 * STORE_H + 2 * STORE_GAP + 18, rx: 10, class: "rx-none rx-s-mute", "stroke-width": 1, "stroke-dasharray": "4 3" }),
    // the three stores stand as one stack
    ...[sx, sx + STORE_W].map((x) => s("path", { d: `M${x} ${y0 + ry}V${y0 + 2 * pitch + ry}`, class: "rx-none rx-s-mute", "stroke-width": 0.8 })),
    ...stores.flatMap(([family, lines], i) => [
      store(sx, y0 + i * pitch, STORE_W, STORE_H, ry, family),
      ...rows(sx + STORE_W / 2, y0 + i * pitch + ry + STORE_H / 2, lines, `rx-ink ${NAME}`, 13.4),
    ]),
    label(COL.stack + STACK_W / 2, y0 + 3 * pitch + 12, "Autonomy Stack Modeling", `rx-ink ${NAME}`),
    block(COL.map, ["Behavior", "Mapping,", "Requirements", "Allocation"], "neu"),
    block(COL.hub, ["IDDMBSE", "Modeling Hub"], "dat"),
    block(COL.dse, ["Design Space", "Exploration", "and Trade-off", "Analysis"], "tra"),
    block(COL.vv, ["Verification", "and", "Validation"], "ver"),
    ...ends.flatMap((x, i) => arrow([[x + 2, YM], [starts[i] - 2, YM]])),
  ];
}

// The two feedback loops: from behavior mapping back into autonomy stack
// modeling, and from trade-off analysis back to use case modeling.
function feedback() {
  const mid = (key) => COL[key] + BW / 2, join = (COL.use + BW + COL.stack) / 2;
  const thin = { ink: "mute", width: 1.2, len: 6.5, r: 5 };
  return [
    ...arrow([[mid("map"), TOP], [mid("map"), 49], [join, 49], [join, YM - 1.4]], thin),
    label(join + 8, 42, "Refine Architecture/Behavior as required", `rx-ink ${NOTE}`, "start"),
    ...arrow([[mid("dse"), TOP], [mid("dse"), 17], [mid("use"), 17], [mid("use"), TOP - 1]], thin),
    label(mid("use") + 8, 10, "Design Feasibility Check, Make Adjustments, Iterate.", `rx-ink ${NOTE}`, "start"),
  ];
}

// ------------------------------------------------------------------
// the data loop above the hub

function dataLoop() {
  const cx = COL.hub + BW / 2, sw = 92, sy = 52, sh = 76; // the data store, centred over the hub
  const ex = cx + sw / 2 + 13, ew = TILE + 12; // the tray of environments
  const px = COL.vv; // the photos stand over the last block
  const rosW = MARK.ros[1], ros2W = MARK.ros2[1], gap = 7, marksW = rosW + gap + ros2W, cw = marksW + 12;
  return [
    chip(cx - cw / 2, 26, cw, 18),
    image("ros", cx - marksW / 2 + rosW / 2, 35),
    image("ros2", cx + marksW / 2 - ros2W / 2, 35),
    store(cx - sw / 2, sy, sw, sh, 7, "dat"),
    label(cx, sy + 28, "Autonomy Stack:", `rx-ink ${NOTE} mb-iddmbse-framework-strong`),
    label(cx - 37, sy + 41, "• Simulation Runs", "rx-ink rx-small", "start"),
    label(cx - 37, sy + 53, "• Testbed Runs", "rx-ink rx-small", "start"),
    ...arrow([[cx, sy + sh + 3], [cx, TOP - 3]], { both: true }),
    label(cx + 9, (sy + sh + TOP) / 2, "Data", `rx-ink ${NAME}`, "start"),
    s("path", { d: `M${ex - 10} ${ENV[1]}h7m-3.5 -3.5v7`, class: "rx-none rx-s-ink", "stroke-width": 1.6 }),
    s("rect", { x: ex, y: ENV[0] - TILE / 2 - 3, width: ew, height: ENV[2] - ENV[0] + TILE + 6, rx: 6, class: "mb-iddmbse-framework-tray" }),
    ...ENV.map((y) => s("path", { d: `M${ex + ew + 2} ${y}H${px - 3}`, class: "rx-none rx-s-mute", "stroke-width": 1.4, "stroke-dasharray": "0.1 3.2", "stroke-linecap": "round" })),
    ...ENV.map((y) => chip(ex + 6, y - TILE / 2, TILE, TILE)),
    ...rows(ex + ew / 2, ENV[0], ["Real", "World"], `mb-iddmbse-framework-on-chip ${NOTE}`, 12),
    image("isaac", ex + ew / 2, ENV[1]),
    image("gazebo", ex + ew / 2, ENV[2]),
    ...photo("photo-real-world.jpg", px, ENV[0] - PHOTO_H / 2),
    ...photo("photo-isaac.jpg", px, ENV[1] - PHOTO_H / 2),
    ...photo("photo-gazebo.jpg", px, ENV[2] - PHOTO_H / 2),
  ];
}

// ------------------------------------------------------------------
// the tool marks under the blocks

function tools() {
  const [r1, r2, r3] = ROW, { map, hub, dse, vv } = COL, third = (BW - 8) / 3;
  const uw = MARK.uppaal[1], uh = MARK.uppaal[2], ux = vv + (BW - uw) / 2;
  return [
    ...mark("sysml", map, r1, BW, 46),
    ...mark("python", hub, r1, 40), ...mark("redis", hub + 44, r1, 40),
    ...mark("rest", hub, r2, BW),
    ...mark("sqlite", hub, r3, 48), ...mark("flask", hub + 52, r3, 32),
    ...["cplex", "optcad", "jump"].flatMap((key, i) => mark(key, dse + i * (third + 4), r1, third)),
    ...mark("gurobi", dse, r2, BW),
    ...mark("matlab", vv, r1, BW),
    ...mark("prism", vv, r2, BW),
    // this mark has a ground of its own, which stands in for the chip
    ...clipped(s("image", { href: media(MARK.uppaal[0]), x: ux, y: r3, width: uw, height: uh }), ux, r3, uw, uh, 3),
  ];
}
