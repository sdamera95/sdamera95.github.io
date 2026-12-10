// One design variable of the quadruped study: where it sits on the robot, and
// its binding (Robot architecture as analysis, the definitions of the design
// space and of a binding, and the property of binding faithfulness). The robot
// is the physics scene's own geometry in the plant's standing pose, its feet
// on the ground plane, seen from its right side. The quoted lines are lines of
// the model and of the binding table that the generator emits with the scene.

import { h, s, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";
import { listing } from "./listing.js";

const VARIABLES = {
  payload: {
    label: "payload mass",
    drives: "The payload mass drives one slot,",
    layers: [["ka", "declared and marked in the analysis layer"]],
  },
  knee: {
    label: "knee flat torque",
    drives: "The knee's flat torque drives one slot,",
    layers: [["ka", "declared and marked in the analysis layer"]],
  },
  delay: {
    label: "joint-target delay",
    drives: "The joint-target delay drives one slot,",
    layers: [["ks", "declared in the software layer"], ["ka", "marked in the analysis layer"]],
  },
};
const ROLE = { a: "mb-hl-a", s: "mb-hl-s" };
// the software node of the model that drives the joints, in plain words
const NODES = { jointInterface: "joint interface" };
const W = 270, H = 236, PAD = 9, FLOOR = 222;

// ------------------------------------------------------------------
// quoted lines

// a name that the line shares with the next artifact is set in bold
function embolden(line, name) {
  for (const node of line.childNodes) {
    const at = node.nodeType === 3 ? node.data.indexOf(name) : -1;
    if (at < 0) continue;
    const hit = node.splitText(at);
    hit.splitText(name.length);
    hit.replaceWith(h("b", { class: "mb-attribute-to-slot-name", text: name }));
    return;
  }
}

// a long qualified name may wrap after a separator; the text stays as written
function soften(el) {
  for (const node of [...el.childNodes]) {
    if (node.nodeType !== 3) { soften(node); continue; }
    const parts = node.data.split("::");
    if (parts.length > 1) node.replaceWith(...parts.flatMap((p, i) => (i < parts.length - 1 ? [`${p}::`, h("wbr")] : [p])));
  }
}

function quote(ex, label, name) {
  const c = listing(ex.text, { lang: ex.lang, label });
  c.el.classList.add("mb-attribute-to-slot-code");
  // the text keeps the file's indentation; the line is shifted left by it
  c.el.style.setProperty("--mb-attribute-to-slot-in", ex.indent);
  if (ex.role) c.mark(1, 1, ROLE[ex.role]);
  if (name) embolden(c.lines[0], name);
  soften(c.lines[0]);
  return c.el;
}

// the heading of a box: its member of the triple, its name, and what its marked lines are
const head = (tex, title, ...marked) => h("p", { class: "mb-cap mb-attribute-to-slot-cap" }, math(tex, "mb-attribute-to-slot-sym"), title,
  marked.length ? h("span", { class: "rx-key mb-attribute-to-slot-key" }, marked.map(([k, text]) => h("span", { class: k, text }))) : null);

// ------------------------------------------------------------------
// the robot

// the outline of a capsule seen from the side: its axis a to b, widened by its radius
function capsule([ax, ay], [bx, by], r) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 1e-6) return `M${ax - r} ${ay}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const nx = (-(by - ay) / len) * r, ny = ((bx - ax) / len) * r;
  return `M${ax + nx} ${ay + ny}A${r} ${r} 0 0 1 ${ax - nx} ${ay - ny}L${bx - nx} ${by - ny}A${r} ${r} 0 0 1 ${bx + nx} ${by + ny}Z`;
}

function drawRobot(svg, robot, v) {
  const xs = robot.geoms.flatMap((g) => (g.shape === "capsule" ? [g.a[0] - g.r, g.a[0] + g.r, g.b[0] - g.r, g.b[0] + g.r] : g.points.map((p) => p[0])));
  const x0 = Math.min(...xs), k = (W - 2 * PAD) / (Math.max(...xs) - x0);
  const at = ([x, z]) => [PAD + (x - x0) * k, FLOOR - (z - robot.ground) * k];
  const outline = (g) => (g.shape === "capsule" ? capsule(at(g.a), at(g.b), g.r * k) : `M${g.points.map((p) => at(p).join(" ")).join("L")}Z`);
  const text = (x, y, t, anchor = "start", cls = "rx-ink rx-label") => s("text", { x, y, "text-anchor": anchor, class: cls, text: t });
  const lead = (d) => s("path", { d, class: "rx-none rx-s-ink", "stroke-width": 0.8 });

  svg.replaceChildren(s("path", { d: `M${PAD - 5} ${FLOOR}H${W - PAD + 5}`, class: "rx-none rx-s-mute", "stroke-width": 1.2 }));
  // the far legs first, so that the near ones lie over them
  for (const g of [...robot.geoms].sort((a, b) => b.y - a.y)) {
    const on = g.body === v.on.body;
    svg.append(s("path", { d: outline(g), class: on ? "mb-a mb-s-a" : "rx-surface rx-s-ink", "stroke-width": 1.1, "stroke-linejoin": "round" }));
  }
  const spots = (js) => [...new Map(js.map((j) => [at(j.at).map((c) => Math.round(c)).join(), at(j.at)])).values()];
  for (const [x, y] of spots(robot.joints)) svg.append(s("circle", { cx: x, cy: y, r: 1.8, class: "rx-ink" }));

  if (v.on.body) {
    const mine = robot.geoms.filter((g) => g.body === v.on.body), top = Math.min(...mine.flatMap((g) => g.points.map((p) => at(p)[1])));
    const x = Math.min(...mine.flatMap((g) => g.points.map((p) => at(p)[0])));
    svg.append(lead(`M${x - 3} ${top + 4}L${x - 16} ${top - 8}`), text(x - 19, top - 10, `${mine[0].part}, body ${v.on.body}`, "end"));
    return `the body ${v.on.body} of the ${mine[0].part} is marked`;
  }
  if (v.on.group) {
    const mine = robot.joints.filter((j) => j.group === v.on.group), rings = spots(mine);
    const lx = (rings[0][0] + rings[rings.length - 1][0]) / 2 + 8, ly = Math.max(...rings.map((p) => p[1])) + 34;
    for (const [x, y] of rings) {
      const side = Math.sign(x - lx);
      svg.append(s("circle", { cx: x, cy: y, r: 7.5, class: "rx-none mb-s-a", "stroke-width": 2.4 }),
        lead(`M${lx + side * 34} ${ly - 11}L${x - side * 8} ${y + 8}`));
    }
    svg.append(text(lx, ly, `${v.on.group} group, ${mine.length} joints`, "middle"));
    return `the ${mine.length} joints of the ${v.on.group} group are marked`;
  }
  // a software node drives the joints: its box stands over the trunk, the targets fan out to the joints
  const mine = robot.joints.filter((j) => j.node === v.on.node), bx = PAD + 6, by = 14, bw = 92, bh = 20;
  for (const [x, y] of spots(mine)) {
    svg.append(s("path", { d: `M${bx + bw / 2} ${by + bh}L${x} ${y}`, class: "rx-none mb-s-a", "stroke-width": 1.6 }),
      s("circle", { cx: x, cy: y, r: 3.4, class: "mb-a" }));
  }
  svg.append(s("rect", { x: bx, y: by, width: bw, height: bh, rx: 3, class: "mb-s-tint mb-s-s", "stroke-width": 1.2 }),
    text(bx + bw / 2, by + 14, NODES[v.on.node], "middle"),
    text(bx + bw + 8, by + 14, `targets of ${mine.length} joints`));
  return `the path of the joint targets from the ${NODES[v.on.node]} to ${mine.length} joints is marked`;
}

// ------------------------------------------------------------------

export async function mount(root) {
  const { variables, robot } = await load("attribute-to-slot.json", import.meta.url);
  let pick = variables[0].key;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  // the three variables lie over each other, so the figure keeps the height of the tallest
  const stack = h("div", { class: "mb-attribute-to-slot-stack" });
  const views = {};
  for (const v of variables) {
    const V = VARIABLES[v.key], name = v.attribute.split("::").pop(), target = v.on.body || v.on.group || v.on.node;
    views[v.key] = h("div", {},
      h("div", { class: "mb-attribute-to-slot-box" },
        head("a_i", "model attribute", ...V.layers),
        quote(v.declared, `Declaration of the ${V.label} in the model`, name),
        quote(v.marked, `Marking of the ${V.label} as a design variable, with its bounds`, name)),
      h("div", { class: "mb-attribute-to-slot-link" }),
      h("p", { class: "mb-cap mb-attribute-to-slot-cap mb-attribute-to-slot-row", text: "binding row, emitted with the scene" }),
      h("div", { class: "mb-attribute-to-slot-box" },
        head("\\pi_i", "twin slot", ["ka", "marked on the robot"]),
        quote(v.row[0], `Slot of the ${V.label} in its binding row`, target)),
      // shown only where the binding row names a unit
      v.units && h("div", { class: "mb-attribute-to-slot-box" },
        head("\\mathrm{unit}_i", "unit of the transfer"),
        quote(v.row[1], `Unit of the ${V.label} in its binding row`)));
    stack.append(views[v.key]);
  }

  const buttons = variables.map((v) => h("button", { class: "rx-btn", type: "button", text: VARIABLES[v.key].label, onclick: () => { pick = v.key; draw(); } }));
  const account = h("p", { class: "rx-account" });

  root.append(
    h("p", { class: "rx-lede", text: "The quadruped in side view and the binding of one design variable." }),
    h("div", { class: "rx-controls mb-attribute-to-slot-pick", role: "group", "aria-label": "Design variable" }, buttons),
    h("div", { class: "rx-split mb-attribute-to-slot-main" },
      h("div", { class: "mb-attribute-to-slot-robot" }, svg),
      h("div", {},
        h("p", { class: "mb-cap mb-attribute-to-slot-cap" }, "binding triple ", math("(a_i,\\ \\pi_i,\\ \\mathrm{unit}_i)"), ": attribute, slot, unit"),
        stack)),
    account);

  function draw() {
    const v = variables.find((x) => x.key === pick), V = VARIABLES[pick];
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(variables[i].key === pick)));
    for (const [k, el] of Object.entries(views)) el.classList.toggle("mb-attribute-to-slot-off", k !== pick);
    const marked = drawRobot(svg, robot, v);
    svg.setAttribute("aria-label", `Side view of the quadruped in its standing pose. For the ${V.label}, ${marked}.`);
    account.replaceChildren(`${V.drives} `, h("span", { class: "mb-attribute-to-slot-slot", text: v.slot }), v.units ? `, in ${v.units}.` : ".");
  }

  draw();
}
