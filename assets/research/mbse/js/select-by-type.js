// Selection by type on elements of the ground-robot model (arXiv 2610.33362,
// Fig. 1, Section 4.1 and Eq. 1). The box holds elements of the model and the
// library beneath it types some of them. An element is selected when its type
// specializes one of the fourteen library definitions that head the kinds a
// ROS 2 tool reads. The column an element stands in, its colour, its kind and
// the graph are computed from its type, the specialization edges and the
// fourteen heads of the data file. The line under the drawing is the line of
// the model that declares the chosen element.
//
// The JSON holds:
//   groups     the groups of the drawing, in order
//   elements   per element its group, name, type and the model line that
//              declares it; a port or a parameter names the node that owns
//              it, a connection its two ports, a publisher its topic, a
//              frame its identifier
//   above      for a definition, the definition it specializes
//   heads      the fourteen library definitions

import { h, s, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";
import { listing } from "./listing.js";

// Eq. 1
const PROJECTION = "\\pi_{\\mathrm{ROS2}}(U) = \\{\\, x \\in U : \\exists\\, t \\in T(x),\\ \\exists\\, r \\in R,\\ t \\preceq r \\,\\}";
const KIND = { Node: "node", TopicPublisher: "publisher port", TopicSubscriber: "subscriber port", TopicConnection: "topic connection", CoordinateFrame: "coordinate frame", DeclaredParameter: "parameter" };
const W = 560, TOP = 21; // TOP: where the groups start under the box's title
const BOX = { x: 1, w: 348 }, COLS = [{ x: 9, w: 124 }, { x: 146, w: 195 }]; // the model, and its two columns
const SIDE = { x: 378, w: 181 }; // the selection
const CHIP = 14;
const NARROW = 520; // stage width below which the drawing keeps its size and scrolls in its own box

// t ⪯ r: specialization, reflexive and at any depth
function specializes(t, r, above) {
  for (let u = t; u; u = above[u]) if (u === r) return true;
  return false;
}

// the definitions from t up to r as a chain of the relation, in pieces a narrow page may break between
function chain(t, r, above) {
  const out = [];
  for (let u = t; u; u = above[u]) {
    out.push(`${out.length ? "\\preceq " : ""}\\texttt{${u}}`);
    if (u === r) break;
  }
  return out;
}

export function mount(root) {
  load("select-by-type.json", import.meta.url)
    .then((d) => panel(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function panel(root, d) {
  // the projection: an element is in it when its type specializes a head
  const els = d.elements.map((e) => ({ ...e, label: e.name ?? e.text.split(" ")[0], head: e.type && d.heads.find((r) => specializes(e.type, r, d.above)) }));
  const named = (name) => els.findIndex((e) => e.name === name);
  // a group stands in the library's column when the library types all of it
  const groups = d.groups.map((name) => ({ name, of: els.map((e, i) => (e.group === name ? i : -1)).filter((i) => i >= 0) }));
  const typed = (g) => g.of.every((i) => els[i].head);
  const sides = [groups.filter((g) => !typed(g)), groups.filter(typed)];
  let on = true, pin = els.findIndex((e) => e.head === "Node"), cur = pin, marks = [], head, graph;

  const svg = s("svg", { viewBox: `0 0 ${W} 250`, role: "img", class: "mb-select-by-type-svg" });
  const btn = h("button", { class: "rx-btn", type: "button", text: "Select by library type", onclick: () => { on = !on; paint(); } });
  const pick = h("select", { "aria-label": "Element whose declaration is shown", onchange: () => { pin = cur = Number(pick.value); paint(); } }, els.map((e, i) => h("option", { value: i, text: e.label })));
  const line = h("div", { class: "mb-select-by-type-line" });
  const about = h("span"), by = h("span");
  const account = h("p", { class: "rx-account" }, about, by, ".");

  root.append(
    h("p", { class: "rx-lede", text: "Elements of a ground-robot model in SysML v2, and those a ROS 2 tool selects by type." }),
    h("div", { class: "rx-scroll mb-select-by-type-draw" }, svg),
    h("div", { class: "rx-controls mb-select-by-type-rule" },
      btn,
      h("span", { class: "mb-select-by-type-name", text: "the projection" }),
      math(PROJECTION)),
    h("div", { class: "rx-controls mb-select-by-type-decl" }, pick, line),
    account);

  // an element's marks in the drawing answer the pointer, and a press keeps the element
  function mark(i, g) {
    g.addEventListener("pointerenter", () => { cur = i; paint(); });
    g.addEventListener("pointerleave", () => { cur = pin; paint(); });
    g.addEventListener("click", () => { pin = cur = i; paint(); });
    g.dataset.el = i;
    marks[i].push(g);
    return g;
  }

  // a chip is as wide as its name in the page's own font, so it is measured in place
  function chip(i, x, y, shape = "mb-select-by-type-chip") {
    const text = s("text", { x: 6, y: 10.3, class: "rx-small", text: els[i].label });
    const rect = s("rect", { height: CHIP, rx: 3, "stroke-width": 1.1 });
    const g = mark(i, s("g", { class: shape, transform: `translate(${x} ${y})` }, rect, text));
    svg.append(g);
    const w = (text.getComputedTextLength() || els[i].label.length * 5) + 12;
    rect.setAttribute("width", w.toFixed(1));
    return { g, w };
  }

  function build() {
    svg.replaceChildren();
    marks = els.map(() => []);

    // ------------------------------------------------------------------
    // the model: a column of groups the library leaves in place, and a column it types

    const frame = s("rect", { x: BOX.x, y: 1, width: BOX.w, rx: 5, class: "rx-none rx-s-ink", "stroke-width": 1.1 });
    const inner = s("rect", { x: COLS[1].x - 6, y: TOP - 5, width: COLS[1].w + 12, rx: 4, class: "rx-none rx-s-mute", "stroke-width": 1 });
    svg.append(frame, inner, s("text", { x: COLS[0].x, y: 14, class: "rx-ink rx-label", text: "system model (SysML v2)" }));
    let low = 0;
    sides.forEach((side, k) => {
      let y = TOP;
      for (const g of side) {
        svg.append(s("text", { x: COLS[k].x, y: y + 8, class: "rx-mute rx-small", text: g.name }));
        let x = COLS[k].x, row = y + 11;
        for (const i of g.of) {
          const c = chip(i, x, row);
          if (x > COLS[k].x && x + c.w > COLS[k].x + COLS[k].w) {
            x = COLS[k].x;
            row += CHIP + 3;
            c.g.setAttribute("transform", `translate(${x} ${row})`);
          }
          x += c.w + 4;
        }
        y = row + CHIP + 4;
      }
      low = Math.max(low, y);
    });
    inner.setAttribute("height", low - TOP + 4);
    frame.setAttribute("height", low + 5);

    // the library, joined to the column it types; it names the definition above the chosen element
    const mid = COLS[1].x + COLS[1].w / 2, lib = low + 20;
    head = s("text", { x: BOX.x + BOX.w - 9, y: lib + 16, "text-anchor": "end", class: "rx-ink rx-num" });
    svg.append(
      s("path", { d: `M${mid} ${low - 1} V${lib}`, class: "rx-none rx-s-ink", "stroke-width": 1.1 }),
      s("text", { x: mid + 6, y: low + 15, class: "rx-ink rx-small", text: "types" }),
      s("rect", { x: BOX.x, y: lib, width: BOX.w, height: 24, rx: 5, class: "rx-none rx-s-ink", "stroke-width": 1.1 }),
      s("text", { x: COLS[0].x, y: lib + 16, class: "rx-ink rx-label", text: "domain library ros2-sysmlv2" }),
      head);
    const tall = lib + 25;

    // ------------------------------------------------------------------
    // the selection, as the graph its elements make

    const picked = els.map((e, i) => (e.head ? i : -1)).filter((i) => i >= 0);
    const conn = picked.find((i) => els[i].ends);
    const ports = els[conn].ends.map(named), nodes = ports.map((p) => named(els[p].owner));
    const x = SIDE.x + 14, w = SIDE.w - 28, cx = x + w / 2, yb = [26, 100], tb = [44, 26];
    graph = s("g", {},
      mark(conn, s("g", { class: "mb-select-by-type-wire" },
        s("path", { d: `M${cx} ${yb[0] + tb[0] + 5} V${yb[1] - 6} m-3.5 -6 l3.5 6 l3.5 -6`, class: "rx-none rx-s-ink", "stroke-width": 1.2 }),
        s("rect", { x: cx - 8, y: yb[0] + tb[0] + 6, width: 70, height: yb[1] - yb[0] - tb[0] - 12, class: "mb-select-by-type-hit" }),
        s("text", { x: cx + 9, y: (yb[0] + tb[0] + yb[1]) / 2 + 4, class: "rx-ink rx-num", text: els[ports[0]].topic }))));
    svg.append(
      s("rect", { x: SIDE.x, y: 1, width: SIDE.w, height: low + 5, rx: 5, class: "rx-none rx-s-line", "stroke-width": 1.1 }),
      s("text", { x: SIDE.x + 9, y: 14, class: "rx-ink rx-label", text: "selected by type" }),
      s("path", { d: `M${BOX.x + BOX.w + 4} ${low / 2 + 3} H${SIDE.x - 5} m-6 -3.5 l6 3.5 l-6 3.5`, class: "rx-none rx-s-ink", "stroke-width": 1.2 }),
      graph);
    nodes.forEach((n, k) => {
      const y = yb[k], edge = k ? y : y + tb[k];
      graph.append(mark(n, s("g", { class: "mb-select-by-type-node" },
        s("rect", { x, y, width: w, height: tb[k], rx: 4, class: "mb-s-tint mb-s-s", "stroke-width": 1.2 }),
        s("text", { x: x + 9, y: y + 17, class: "rx-ink rx-label", text: els[n].label }))));
      // the parameters of a node stand inside it
      let px = x + 9;
      for (const i of picked) if (els[i].head === "DeclaredParameter" && els[i].owner === els[n].name) {
        const c = chip(i, px, y + 23, "mb-select-by-type-param");
        graph.append(c.g);
        px += c.w + 4;
      }
      graph.append(mark(ports[k], s("g", { class: "mb-select-by-type-port" },
        s("rect", { x: cx - 9, y: edge - 9, width: 18, height: 18, class: "mb-select-by-type-hit" }),
        s("rect", { x: cx - 4.5, y: edge - 4.5, width: 9, height: 9, class: "mb-s rx-s-ink", "stroke-width": 1 }))));
    });
    // the frames stand under the nodes, each with its identifier
    let fy = yb[1] + tb[1] + 22;
    for (const i of picked) if (els[i].head === "CoordinateFrame") {
      const name = s("text", { x: x + 24, y: fy + 4, class: "rx-ink rx-label", text: els[i].label });
      const g = mark(i, s("g", { class: "mb-select-by-type-frame" },
        s("rect", { x: x - 2, y: fy - 13, width: w, height: 22, class: "mb-select-by-type-hit" }),
        s("path", { d: `M${x + 6} ${fy - 9} V${fy + 3} H${x + 18} M${x + 3} ${fy - 5} l3 -4 l3 4 M${x + 14} ${fy} l4 3 l-4 3`, class: "rx-none mb-s-s", "stroke-width": 1.5 }),
        name));
      graph.append(g);
      g.append(s("text", { x: x + 31 + (name.getComputedTextLength() || 52), y: fy + 4, class: "rx-mute rx-num", text: els[i].frame }));
      fy += 22;
    }

    svg.setAttribute("viewBox", `0 0 ${W} ${tall}`);
    const n = (...heads) => picked.filter((i) => heads.includes(els[i].head)).length;
    svg.setAttribute("aria-label", `A system model in SysML v2 with ${els.length} of its elements in ${groups.length} groups, above the domain library ros2-sysmlv2. Of the elements drawn, the library types ${picked.length}: ${n("Node")} nodes, ${n("TopicPublisher", "TopicSubscriber")} ports, ${n("TopicConnection")} topic connection, ${n("CoordinateFrame")} coordinate frame and ${n("DeclaredParameter")} parameter. Selected by type, they make a graph in which ${els[nodes[0]].label} publishes ${els[ports[0]].topic} to ${els[nodes[1]].label}.`);
    paint();
  }

  function paint() {
    const e = els[cur];
    btn.setAttribute("aria-pressed", String(on));
    els.forEach((el, i) => marks[i].forEach((g) => {
      g.classList.toggle("mb-select-by-type-in", on && !!el.head);
      g.classList.toggle("mb-select-by-type-out", !el.head);
      g.classList.toggle("mb-select-by-type-dim", on && !el.head);
      g.classList.toggle("mb-select-by-type-cur", i === cur);
    }));
    graph.classList.toggle("mb-select-by-type-off", !on);
    head.textContent = on && e.head ? e.head : "";
    pick.value = cur;
    if (line.dataset.of !== String(cur)) line.replaceChildren(listing(e.text, { label: `Declaration of ${e.label} in the model` }).el);
    line.dataset.of = cur;
    if (!on) about.textContent = "The model as written, in ordinary SysML v2";
    else if (e.head) about.textContent = `Selected as a ${KIND[e.head]}, by`;
    else about.textContent = "Not selected: it stays in place";
    const shown = on && e.head ? String(cur) : "";
    if (by.dataset.of !== shown) by.replaceChildren(...(shown ? chain(e.type, e.head, d.above).flatMap((tex) => [" ", math(tex)]) : []));
    by.dataset.of = shown;
  }

  build();
  // the chips are measured again once the page's font has arrived
  document.fonts?.ready.then(build);
  new ResizeObserver(() => root.classList.toggle("mb-select-by-type-narrow", root.clientWidth < NARROW)).observe(root);
}
