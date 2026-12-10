// A ROS 2 fragment of the ground robot, each element with the SysML v2
// construct the library gives it (arXiv 2610.33362: the mapping of Table 1,
// Listing 1 for the message, Sections 3.4, 3.5 and 3.8 for the sentence
// beside each definition). Choosing an element shows the library's definition
// of it, as an excerpt of release 0.1.2 of the library in which a cut is a
// "..." line, and the ROS 2 source that the definition's own doc comment names.
//
// The JSON holds, per element:
//   key         which drawn element it is
//   construct   the keyword that opens the definition
//   package     the library package that holds the definition
//   mirrors     the ROS 2 source the definition answers to
//   text        the excerpt

import { h, s, load } from "../../common/js/base.js";
import { listing } from "./listing.js";

// the fragment: the lidar driver of the ground robot, one reader of its scan and the
// lidar's frame (arXiv 2610.33362, Listing 2 and the node table and frames of Section S7)
const NODE = "lidar", SPACE = "/sensors", TOPIC = "/scan", MESSAGE = "LaserScan", QOS = "sensorDataQoS";
const READER = "obstacle_detector", READER_SPACE = "/perception", STATE = "active";
const FRAME = "lidar_link", PARENT = "base_link";

const NAME = { node: "node", state: "lifecycle state", publisher: "publisher", topic: "topic", message: "message", subscriber: "subscriber", qos: "QoS profile", frame: "coordinate frame", transform: "transform" };
// what arXiv 2610.33362 states of each definition
const TOLD = {
  // Section 3.5
  node: "A managed node specializes Node and exhibits the lifecycle state machine.",
  // Section 3.5: the states and transitions that rcl_lifecycle registers
  state: "LifecycleStates has the 4 primary states, 6 transition states and 25 transitions of rcl_lifecycle.",
  // Section 3.4, and the six port definitions of Section 4.1
  publisher: "One port definition for each of the six endpoint kinds; a publisher's message is an out item.",
  subscriber: "One port definition for each of the six endpoint kinds; a subscriber's message is an in item.",
  // Section 3.4
  topic: "A topic connection joins one publisher port to one subscriber port.",
  // Section 3.8: 88 of the 120 message types of eight packages, 311 fields compared, parity on each
  message: "In eight ROS 2 packages, 88 of 120 message types are modeled; all 311 fields match the sources.",
  // Section 3.4
  qos: "The profile has the fields and the policy enumerations of the ROS 2 client libraries.",
  // Section 3.5
  frame: "A frame is a part with a frame identifier; map, odom and base_link specialize it.",
  transform: "Static and dynamic transforms are typed connections between two frames.",
};
const W = 560, H = 158;
const N1 = { x: 4, y: 16, w: 148, h: 70 }, N2 = { x: 408, y: 16, w: 148, h: 70 }; // the two nodes
const LINE = 51, ROW = 134; // the topic's line, and the row of the frames
const NARROW = 520; // stage width below which the drawing keeps its size and the definition stacks

export function mount(root) {
  load("ros2-vocabulary.json", import.meta.url)
    .then((d) => panel(root, d.elements))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function panel(root, els) {
  const at = (key) => els.findIndex((e) => e.key === key);
  let pin = at("message"), cur = pin;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", class: "mb-ros2-vocabulary-svg",
    "aria-label": `A ROS 2 fragment: node ${NODE} in ${SPACE}, in the ${STATE} state, publishes ${MESSAGE} on ${TOPIC} with the profile ${QOS} to node ${READER} in ${READER_SPACE}; a static transform joins frame ${PARENT} to frame ${FRAME}. Each element is labelled with its SysML v2 construct: ${els.map((e) => `${NAME[e.key]}, ${e.construct}`).join("; ")}.` });
  const groups = els.map(() => s("g", { class: "mb-ros2-vocabulary-el" }));
  const g = (key) => groups[at(key)];
  const ink = (d, more = {}) => s("path", { d, class: "rx-none rx-s-ink mb-ros2-vocabulary-mark", "stroke-width": 1.3, ...more });
  const hit = (x, y, w, t) => s("rect", { x, y, width: w, height: t, class: "mb-ros2-vocabulary-hit" });
  // the corner where an element's chip goes; it is placed once its width is known
  const chips = [];
  const chip = (key, x, y, anchor = "start") => chips.push({ key, x, y, anchor });
  // a coordinate frame: two short axes from a corner
  const axes = (x, y) => `M${x} ${y - 13} V${y} H${x + 13} M${x - 3} ${y - 9} l3 -4 l3 4 M${x + 9} ${y - 3} l4 3 l-4 3`;

  for (const [n, name, space] of [[N1, NODE, SPACE], [N2, READER, READER_SPACE]]) g("node").append(
    s("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: 5, class: "rx-surface rx-s-ink mb-ros2-vocabulary-mark", "stroke-width": 1.3 }),
    s("text", { x: n.x + 9, y: n.y + 17, class: "rx-ink rx-num", text: name }),
    s("text", { x: n.x + 9, y: n.y + 30, class: "rx-mute rx-small", text: space }));
  chip("node", N1.x + N1.w - 6, N1.y - 8, "end");

  g("state").append(
    hit(N1.x + 6, N1.y + 40, N1.w - 12, 24),
    s("rect", { x: N1.x + 9, y: N1.y + 44, width: 44, height: 16, rx: 8, class: "mb-shade rx-s-ink mb-ros2-vocabulary-mark", "stroke-width": 1.1 }),
    s("text", { x: N1.x + 31, y: N1.y + 55.5, "text-anchor": "middle", class: "rx-ink rx-small", text: STATE }));
  chip("state", N1.x + 58, N1.y + 45);

  g("publisher").append(hit(N1.x + N1.w - 9, LINE - 24, 70, 33), s("rect", { x: N1.x + N1.w - 4.5, y: LINE - 4.5, width: 9, height: 9, class: "rx-ink rx-s-ink mb-ros2-vocabulary-mark" }));
  chip("publisher", N1.x + N1.w + 8, LINE - 22);
  g("subscriber").append(hit(N2.x - 62, LINE - 24, 71, 33), s("rect", { x: N2.x - 4.5, y: LINE - 4.5, width: 9, height: 9, class: "rx-ink rx-s-ink mb-ros2-vocabulary-mark" }));
  chip("subscriber", N2.x - 8, LINE - 22, "end");

  g("topic").append(
    hit(232, LINE - 36, 96, 40),
    ink(`M${N1.x + N1.w + 5} ${LINE} H${N2.x - 6} m-7 -4 l7 4 l-7 4`),
    s("text", { x: 280, y: LINE - 6, "text-anchor": "middle", class: "rx-ink rx-num", text: TOPIC }));
  chip("topic", 280, LINE - 35, "middle");

  g("message").append(
    hit(222, LINE + 7, 150, 18),
    ink(`M226 ${LINE + 10} h15 v10 h-15 z m0 0 l7.5 5.5 l7.5 -5.5`, { "stroke-width": 1.1 }),
    s("text", { x: 246, y: LINE + 19, class: "rx-ink rx-num", text: MESSAGE }));
  chip("message", 308, LINE + 8);

  g("qos").append(
    hit(158, LINE + 30, 180, 18),
    ink(`M${N1.x + N1.w + 9} ${LINE + 5} V${LINE + 28}`, { "stroke-dasharray": "2 2.5" }),
    s("text", { x: 162, y: LINE + 43, class: "rx-ink rx-num", text: QOS }));
  chip("qos", 250, LINE + 32);

  g("frame").append(
    hit(20, ROW - 16, 152, 26),
    ink(`M30 ${N1.y + N1.h + 1} V${ROW - 17}`, { "stroke-dasharray": "2 2.5" }),
    s("text", { x: 36, y: ROW - 26, class: "rx-mute rx-small", text: "frameId" }),
    ink(axes(30, ROW + 5), { "stroke-width": 1.5 }),
    ink(axes(444, ROW + 5), { "stroke-width": 1.5 }),
    s("text", { x: 49, y: ROW + 5, class: "rx-ink rx-num", text: FRAME }),
    s("text", { x: 463, y: ROW + 5, class: "rx-ink rx-num", text: PARENT }));
  chip("frame", 116, ROW - 6);

  g("transform").append(
    hit(182, ROW - 16, 250, 38),
    ink(`M436 ${ROW} H182 m7 -4 l-7 4 l7 4`),
    s("text", { x: 309, y: ROW - 6, "text-anchor": "middle", class: "rx-ink rx-small", text: "static transform" }));
  chip("transform", 309, ROW + 6, "middle");

  // the state and the ports lie on a node: the node goes in first, and they answer the pointer above it
  svg.append(g("node"), ...groups.filter((x) => x !== g("node")));

  const pick = h("select", { onchange: () => { pin = cur = Number(pick.value); paint(); } }, els.map((e, i) => h("option", { value: i, text: NAME[e.key] })));
  const mirrors = h("span", { class: "mb-ros2-vocabulary-source" });
  const views = els.map((e) => listing(e.text, { label: `Library definition of the ${NAME[e.key]}` }).el);
  const from = h("span"), kind = h("span", { class: "mb-ros2-vocabulary-kind" });
  const account = h("p", { class: "rx-account" });

  root.append(
    h("p", { class: "rx-lede", text: "A ROS 2 fragment of a ground robot; each label names the SysML v2 construct of the element." }),
    h("div", { class: "rx-scroll mb-ros2-vocabulary-draw" }, svg),
    h("div", { class: "mb-ros2-vocabulary-below" },
      h("div", { class: "mb-ros2-vocabulary-pane" }, views),
      h("div", { class: "mb-ros2-vocabulary-side" },
        h("div", { class: "rx-controls mb-ros2-vocabulary-pick" }, h("label", {}, "element", pick)),
        h("p", { class: "mb-cap mb-ros2-vocabulary-cap" }, from, kind),
        account)),
    h("p", { class: "mb-ros2-vocabulary-mirrors" }, "mirrors ", mirrors));

  // a chip is as wide as its text in the page's own font, so it is measured in place
  function place() {
    for (const c of chips) {
      const i = at(c.key), old = groups[i].querySelector(".mb-ros2-vocabulary-chip");
      const text = s("text", { y: 10.6, class: "rx-ink rx-small", text: els[i].construct });
      const rect = s("rect", { height: 14, rx: 3, "stroke-width": 1.1 });
      const box = s("g", { class: "mb-ros2-vocabulary-chip" }, rect, text);
      if (old) old.replaceWith(box); else groups[i].append(box);
      const w = (text.getComputedTextLength() || els[i].construct.length * 5.7) + 10;
      rect.setAttribute("width", w.toFixed(1));
      text.setAttribute("x", 5);
      box.setAttribute("transform", `translate(${(c.x - (c.anchor === "end" ? w : c.anchor === "middle" ? w / 2 : 0)).toFixed(1)} ${c.y})`);
    }
  }

  groups.forEach((group, i) => {
    group.dataset.el = els[i].key;
    group.addEventListener("pointerenter", () => { cur = i; paint(); });
    group.addEventListener("pointerleave", () => { cur = pin; paint(); });
    group.addEventListener("click", () => { pin = cur = i; paint(); });
  });

  function paint() {
    const e = els[cur];
    groups.forEach((group, i) => group.classList.toggle("mb-ros2-vocabulary-on", i === cur));
    views.forEach((v, i) => {
      v.classList.toggle("mb-ros2-vocabulary-off", i !== cur);
      v.setAttribute("aria-hidden", String(i !== cur));
    });
    pick.value = cur;
    mirrors.textContent = e.mirrors;
    from.textContent = `ros2-sysmlv2, ${e.package} package`;
    kind.textContent = e.construct;
    account.textContent = TOLD[e.key];
  }

  place();
  paint();
  // the chips are measured again once the page's font has arrived
  document.fonts?.ready.then(place);
  new ResizeObserver(() => root.classList.toggle("mb-ros2-vocabulary-narrow", root.clientWidth < NARROW)).observe(root);
}
