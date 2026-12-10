// The round trip on the generated ground robot (arXiv 2610.33362, Section 6
// and Fig. 5): the topic graph of the package generated from the model, the
// record of the lidar publisher as the model states it and as the running
// graph has it, and the lines the generated conformance monitor printed for
// the package as generated and for three changes to the lidar driver's
// developer-owned file.
//
// The JSON holds:
//   nodes   per node: its full name, the archetype it specializes, what it
//           publishes (topic, message type, QoS preset) and the topics of the
//           connections it subscribes on
//   runs    per run: the monitor's lines as printed, which of them name the
//           departure (counted from 1), and what the changed file publishes

import { h, s, load } from "../../common/js/base.js";
import { listing } from "./listing.js";

const W = 560, H = 163;
const ROW = [18, 61, 103, 145]; // centre of each row of nodes
const BH = 16, PAD = 5; // height of a node box, and a frame's margin around its boxes
const CH = 5.72; // advance of the 9.5 unit monospace type
const LEFT = 8, LEFT_W = 118, MID = 237, RIGHT = 538; // the three columns
const FORK = 221, MAP_X = 524, VEL_X = 485, PLAN_X = 551; // where /scan branches and where the vertical lines run
const LIDAR = "/sensors/lidar";
const TABLE = [92, 162, 232]; // columns of the publisher's record: topic, message type, QoS

// column and row of each node, as arXiv Fig. 5 arranges them
const PLACE = {
  "/sensors/camera": ["left", 1], "/sensors/lidar": ["left", 2], "/sensors/imu": ["left", 3],
  "/perception/obstacle_detector": ["mid", 1], "/safety/collision_guard": ["mid", 2], "/estimation/ekf_localizer": ["mid", 3],
  "/planning/path_planner": ["right", 1], "/safety/velocity_smoother": ["right", 2], "/control/trajectory_tracker": ["right", 3],
  "/map_server": ["right", 0], "/mission_coordinator": ["top", 0],
};

// The four runs. `at` is the coordinate of the lidar publisher's record that
// the changed file departs in; `mark` is the monitor's finding at the publisher
// end, in the words of arXiv Table 3.
const RUNS = [
  { id: "generated", button: "as generated", name: "as generated" },
  { id: "topic", button: "another topic", name: "on another topic", at: 0, mark: (topic) => `not on ${topic}` },
  { id: "type", button: "another message type", name: "with another message type", at: 1, mark: () => "type mismatch" },
  { id: "qos", button: "another QoS", name: "with another QoS", at: 2, mark: () => "policy mismatch" },
];

export function mount(root) {
  // arXiv 2610.33362, supplement Section S7: the node table, and the monitor's
  // lines for the baseline run and for each of the three departures
  load("round-trip.json", import.meta.url)
    .then((d) => panel(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function boxes(nodes) {
  const B = {};
  for (const n of nodes) {
    const [col, row] = PLACE[n.node], cut = n.node.lastIndexOf("/"), name = n.node.slice(cut + 1);
    const w = col === "left" ? LEFT_W : name.length * CH + 10, hh = n.node === LIDAR ? 44 : BH;
    const x = col === "left" ? LEFT : col === "mid" ? MID : RIGHT - w;
    B[n.node] = { name, ns: n.node.slice(0, cut) || "/", x, y: ROW[row] - hh / 2, w, h: hh, cy: ROW[row] };
  }
  // the coordinator stands left of the map server in the root frame
  B["/mission_coordinator"].x = B["/map_server"].x - 12 - B["/mission_coordinator"].w;
  for (const b of Object.values(B)) b.r = b.x + b.w;
  return B;
}

// The corners of a connection's line, with its arrow at the last one, and
// where the topic's name is written: [x, y, anchor].
function wire(P, S, topic) {
  const [y1, y2, y3] = ROW.slice(1);
  switch (topic) {
    case "/camera/image": return { pts: [[P.r, y1 - 4], [S.x, y1 - 4]], tag: [P.r + 6, y1 - 8, "start"] };
    case "/imu/data": return { pts: [[P.r, y3 + 4], [S.x, y3 + 4]], tag: [P.r + 6, y3 + 14, "start"] };
    case "/scan": {
      const y = S.cy + 4 * Math.sign(y2 - S.cy);
      return { pts: y === y2 ? [[P.r, y2], [S.x, y2]] : [[P.r, y2], [FORK, y2], [FORK, y], [S.x, y]], tag: [P.r + 20, y2 - 4, "start"] };
    }
    case "/map": return { pts: [[MAP_X, P.y + P.h], [MAP_X, S.y]], tag: [MAP_X + 5, (P.y + P.h + S.y) / 2 + 3, "start"] };
    case "/plan": return { pts: [[P.r, y1], [PLAN_X, y1], [PLAN_X, y3], [S.r, y3]], tag: [PLAN_X - 4, y1 + 24.5, "end"] };
    case "/cmd_vel": return { pts: [[VEL_X, P.y], [VEL_X, S.y + S.h]], tag: [VEL_X + 5, (P.y + S.y + S.h) / 2 + 3, "start"] };
    case "/cmd_vel_smooth": return { pts: [[P.x, y2], [S.r, y2]], tag: [(P.x + S.r) / 2 + 3, y2 - 4, "middle"] };
    default: return { pts: [[P.r, P.cy], [S.x, S.cy]], tag: [(P.r + S.x) / 2, P.cy - 4, "middle"] };
  }
}

const line = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

// an arrow head at the end of a line, pointing along its last segment
function head(pts) {
  const [x0, y0] = pts[pts.length - 2], [x, y] = pts[pts.length - 1];
  const d = Math.hypot(x - x0, y - y0), ux = (x - x0) / d, uy = (y - y0) / d;
  const bx = x - 6 * ux, by = y - 6 * uy;
  return s("path", { d: `M${x} ${y}L${(bx - 3 * uy).toFixed(1)} ${(by + 3 * ux).toFixed(1)}L${(bx + 3 * uy).toFixed(1)} ${(by - 3 * ux).toFixed(1)}Z`, class: "rx-ink" });
}

const cross = (x, y, r = 3.5) => s("path", { d: `M${x - r} ${y - r}L${x + r} ${y + r}M${x - r} ${y + r}L${x + r} ${y - r}`, class: "mb-s-x" });
const id = (x, y, text, cls = "rx-ink", anchor = "start") => s("text", { x, y, "text-anchor": anchor, class: `${cls} mb-round-trip-id`, text });
const small = (x, y, text, cls = "rx-ink") => s("text", { x, y, class: `${cls} rx-small`, text });

function panel(root, d) {
  const B = boxes(d.nodes);
  const owner = Object.fromEntries(d.nodes.map((n) => [n.publishes[0], n.node]));
  const links = d.nodes.flatMap((n) => n.subscribes.map((topic) => ({ pub: owner[topic], sub: n.node, topic })));
  const lidar = d.nodes.find((n) => n.node === LIDAR), scan = lidar.publishes[0];
  const runs = RUNS.map((r) => Object.assign({}, r, d.runs.find((x) => x.run === r.id)));
  let sel = 0;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", style: "--rx-minw: 560px" });
  const log = h("div", { class: "mb-round-trip-log" });
  const account = h("p", { class: "rx-account mb-round-trip-account" });
  const picks = runs.map((r, i) => h("button", { class: "rx-btn", type: "button", "aria-pressed": "false", text: r.button, "aria-label": `The lidar driver publishes ${r.name}`, onclick: () => { sel = i; draw(); } }));

  root.append(
    h("p", { class: "rx-lede" }, "The generated ground robot's ", h("span", { class: "mb-round-trip-sw" }), "nodes and topics, and the lines its conformance monitor printed."),
    h("div", { class: "rx-controls mb-round-trip-ctl", role: "group", "aria-label": "What the lidar driver's developer-owned file publishes" }, h("span", { class: "mb-round-trip-ask", text: "Lidar driver publishes" }), ...picks),
    h("div", { class: "mb-round-trip-scroll" }, svg),
    log, account);

  // ------------------------------------------------------------------
  // the graph: frames by namespace, nodes, connections

  function frames() {
    const out = [];
    for (const ns of new Set(Object.values(B).map((b) => b.ns))) {
      const bs = Object.values(B).filter((b) => b.ns === ns);
      const x0 = Math.min(...bs.map((b) => b.x)) - PAD, x1 = Math.max(...bs.map((b) => b.r)) + PAD;
      const y0 = Math.min(...bs.map((b) => b.y)) - PAD, y1 = Math.max(...bs.map((b) => b.y + b.h)) + PAD;
      out.push(
        s("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 2, class: "rx-none rx-s-mute", "stroke-width": 0.7 }),
        // the namespace is written on the frame's top edge
        s("rect", { x: x0 + 4, y: y0 - 5, width: ns.length * CH + 5, height: 10, class: "rx-surface" }),
        s("text", { x: x0 + 6.5, y: y0, "dominant-baseline": "central", class: "rx-mute mb-round-trip-id", text: ns }));
    }
    return out;
  }

  function node(n, run) {
    const b = B[n.node], [topic, type, preset] = n.publishes;
    const g = s("g", {},
      s("title", { text: `${n.node}, ${n.specializes}. Publishes ${topic}, ${type}, QoS preset: ${preset}.` }),
      s("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 2, class: "mb-s-tint mb-s-s", "stroke-width": 1 }),
      s("text", { x: b.x + 5, y: b.y + BH / 2 + 0.5, "dominant-baseline": "central", class: "rx-ink mb-round-trip-id", text: b.name }));
    if (n.node !== LIDAR) return g;
    // the generation gap: the base file is rewritten on every run, the derived
    // file is written once and is the developer's (arXiv Fig. 4, supplement Section S4)
    const y = [b.y + 22, b.y + 34];
    g.append(
      s("rect", { x: b.x + 5, y: y[0] - 3, width: 6, height: 6, class: "mb-s" }),
      small(b.x + 14, y[0] + 3.3, "generated base file"),
      s("rect", { x: b.x + 5, y: y[1] - 3, width: 6, height: 6, class: "rx-mute" }),
      small(b.x + 14, y[1] + 3.3, "developer-owned file"));
    if (run.publishes) g.append(s("rect", { x: b.x + 2, y: y[1] - 6, width: b.w - 4, height: 12, rx: 2, class: "rx-none rx-s-ink", "stroke-width": 1.1 }, s("title", { text: "changed in this run" })));
    return g;
  }

  function connections(run) {
    const out = [], named = new Set();
    for (const l of links) {
      const { pts, tag } = wire(B[l.pub], B[l.sub], l.topic);
      // a connection whose publisher is not on the topic is broken
      const broken = run.at === 0 && l.pub === LIDAR;
      out.push(s("path", { d: line(pts), class: "rx-none rx-s-ink", "stroke-width": 1.2, "stroke-linejoin": "round", "stroke-dasharray": broken ? "3 2.5" : null }), head(pts));
      if (!named.has(l.topic)) out.push(id(tag[0], tag[1], l.topic, "rx-ink", tag[2]));
      named.add(l.topic);
    }
    out.push(s("circle", { cx: FORK, cy: ROW[2], r: 1.9, class: "rx-ink" }));
    return out;
  }

  // ------------------------------------------------------------------
  // the lidar publisher's record: what the model states, what the running graph has

  function record(run) {
    const model = lidar.publishes, seen = model.map((v, k) => (k === run.at ? run.publishes : v));
    const out = [small(3, 9, "lidar publisher"), ...["topic", "message type", "QoS"].map((t, k) => small(TABLE[k], 9, t, "rx-mute"))];
    [["model", "mb-m", model], ["running graph", "mb-d", seen]].forEach(([name, sw, vals], j) => {
      const y = 20.5 + 11.5 * j;
      out.push(s("rect", { x: 3, y: y - 6.3, width: 6, height: 6, class: sw }), small(12, y, name));
      vals.forEach((v, k) => out.push(k < 2 ? id(TABLE[k], y, v) : small(TABLE[k], y, v)));
      if (j && run.publishes) out.push(cross(TABLE[run.at] - 6, y - 3.3, 2.8));
    });
    return out;
  }

  function draw() {
    const run = runs[sel];
    picks.forEach((b, i) => b.setAttribute("aria-pressed", String(i === sel)));
    const P = B[LIDAR], y = ROW[2];
    svg.replaceChildren(...frames(), ...connections(run), ...d.nodes.map((n) => node(n, run)), ...record(run));
    if (run.publishes) svg.append(cross(P.r + 10, y), small(P.r + 6, y + 12.5, run.mark(scan)));
    svg.setAttribute("aria-label", `Topic graph of the generated ground robot: ${d.nodes.length} nodes in their namespaces, joined by ${links.length} topic connections. The lidar driver publishes ${run.name}`
      + (run.publishes ? `: ${run.publishes} where the model states ${lidar.publishes[run.at]}. A cross marks the lidar publisher's end of the ${scan} connections, ${run.mark(scan)}.` : "."));

    const text = listing(run.lines.join("\n"), { lang: "text", label: `Lines of the conformance monitor, lidar driver ${run.name}` });
    for (const k of run.named) text.mark(k, k, "mb-hl-e");
    log.replaceChildren(text.el);
    account.textContent = say(run);
  }

  // what the monitor reported, in the terms of arXiv Section 5 (keys,
  // coordinates, structural conformance) and with the levels of Table 3
  function say(run) {
    const key = `the lidar publisher's key on ${scan}`;
    if (run.id === "topic") return `A departure from structural conformance: ${key} has no observed record, so the three scan connections are reported broken, at error level.`;
    if (run.id === "type") return `A departure from structural conformance: at ${key} the message type coordinate differs, ${lidar.publishes[1]} expected, at error level.`;
    if (run.id === "qos") return `A departure from structural conformance: at ${key} the reliability and durability coordinates differ from the preset, at warning level.`;
    return `All ${d.nodes.length} modeled nodes and ${links.length} connections are present and the message types at their ${2 * links.length} ends agree; the warning level reports the map service, the three actions and the transform topics as absent.`;
  }

  draw();
}
