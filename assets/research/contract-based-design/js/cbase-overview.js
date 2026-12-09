// The C-BASE architecture as paper 1 draws it (Figure 1): the orchestrator
// holds the contracts and runs every step of a delegation, from the
// architecture model to the design agent and back.
//
// The cards are HTML so that their formulas are typeset. One SVG layer lies
// over the card faces and carries the arrows, so that the admitted delivery's
// arrow can reach the controller inside the live system. The four marks are
// the paper's own, put into the document as SVG so that a mark drawn in
// currentColor follows the theme.

import { h, s, uid, loop, playButton, watch, reducedMotion } from "../../common/js/base.js";
import { math } from "./tex.js";

// Design width and height in px. Horizontal positions scale with the board,
// which keeps a minimum width; vertical ones are fixed.
const W = 634, H = 280;

// x, y, width, height
const BOX = {
  model: [0, 0, 88, 162],
  bay: [112, 0, 340, 280],
  kernel: [120, 27, 324, 72],
  evaluator: [120, 108, 156, 54],
  harness: [288, 108, 156, 54],
  live: [120, 188, 324, 84],
  order: [464, 32, 44, 52],
  agent: [540, 30, 94, 126],
};

// heights of the horizontal arrows
const Y = { model: 43, order: 58, delivery: 120, cx: 146, result: 135 };

// paper 1, Figure 1 and its caption: the steps of a delegation in order. The
// step's cards are emphasised and a token runs along its arrow.
const STEPS = [
  { on: ["kernel"], arrow: "model", name: "contract kernel",
    line: "The contract kernel computes the quotient of the system requirement by the fixed components' contracts and strengthens it onto the controller's observables." },
  { on: ["order"], arrow: "write", name: "work order", line: "The result is written as a work order." },
  { on: ["agent"], arrow: "send", name: "to the design agent", line: "The work order goes to the design agent, a local language model." },
  { on: ["agent"], arrow: "deliver", name: "delivery", line: "The agent returns a delivery." },
  { on: ["harness"], arrow: "cx", name: "unit harness",
    line: "A unit harness gates the delivery with the fixed components mocked. Each failing conjunct returns a counterexample, up to six rounds per form." },
  { on: ["live", "controller"], arrow: "admit", name: "live system", line: "An admitted delivery runs live in the slot beside the fixed components." },
  { on: ["evaluator"], arrow: "score", name: "evaluator", line: "The evaluator scores the episodes against the system requirement, from ground truth." },
  { on: ["result"], arrow: "result", name: "result items", line: "The verdicts are written back into the architecture model as result items." },
];

// what each arrow carries: the work order and the delivery made under it are
// the dispatched requirement's, in its green; the rest is in the ink
const TONE = { model: "ink", write: "q", send: "q", deliver: "q", cx: "ink", admit: "q", score: "ink", result: "ink" };

const pct = (x) => `${(x / W) * 100}%`;
const place = ([x, y, w, hh]) => `left: ${pct(x)}; top: ${y}px; width: ${pct(w)}; height: ${hh}px`;

// an arrow along one axis from a to b: the shaft, and a chevron whose tip stops on b's edge
function chevron(a, b) {
  const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
  const x = b[0] - dx * 0.8, y = b[1] - dy * 0.8;
  return { shaft: `M${a[0]} ${a[1]}L${x} ${y}`, head: `M${x - dx * 5 - dy * 3.2} ${y - dy * 5 + dx * 3.2}L${x} ${y}L${x - dx * 5 + dy * 3.2} ${y - dy * 5 - dx * 3.2}` };
}

// A mark's own SVG, inserted into the slot. Its ids are made unique in the
// page, and its accessible name is the slot's, so its inner title is dropped.
function mark(slot, file) {
  fetch(new URL(`../media/logos/${file}.svg`, import.meta.url))
    .then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.text(); })
    .then((text) => {
      const svg = document.importNode(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, true);
      svg.querySelector("title")?.remove();
      for (const el of svg.querySelectorAll("[id]")) {
        const old = `url(#${el.id})`, id = uid("cb-cbase-overview-mark");
        el.id = id;
        for (const ref of svg.querySelectorAll("*")) for (const a of [...ref.attributes]) if (a.value.includes(old)) ref.setAttribute(a.name, a.value.replace(old, `url(#${id})`));
      }
      svg.removeAttribute("role");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      slot.append(svg);
    })
    .catch((e) => console.error(e));
}

export function mount(root) {
  const k = (name) => `cb-cbase-overview-${name}`;
  const card = (box, cls, ...kids) => h("div", { class: `${k("card")} ${cls}`, style: place(BOX[box]) }, ...kids);
  const slot = (file, name, size) => {
    const el = h("span", { class: `${k("mark")} ${k(size)}`, role: "img", "aria-label": name });
    mark(el, file);
    return el;
  };

  let cur = 0, raf = 0, pulse = null;
  const ctl = loop(root, () => show((cur + 1) % STEPS.length, true), 2400);
  const play = playButton(ctl, "the eight steps");
  const go = (i) => { if (ctl.playing) play.click(); show(i, true); };
  const badges = STEPS.map((st, i) => h("button", { class: k("badge"), type: "button", "data-step": i + 1, text: String(i + 1),
    "aria-label": `Step ${i + 1}, ${st.name}`, onclick: () => go(i) }));
  const head = (i, title) => h("div", { class: k("head") }, i == null ? null : badges[i], h("span", { class: k("title"), text: title }));
  const text = (t, cls = "") => h("div", { class: `${k("text")} ${cls}`.trim(), text: t });
  const mute = (t) => text(t, k("mute"));

  // ------------------------------------------------------------------
  // the cards

  const result = h("div", { class: k("result"), style: `top: ${Y.result - BOX.model[1]}px`, text: "result items" });
  const model = card("model", k("model"),
    h("div", { class: k("title") }, "SysML v2", h("br"), "architecture", h("br"), "model"),
    slot("ros2-sysmlv2", "ros2-sysmlv2", "cube"), mute("ros2-sysmlv2"), result);

  const bay = card("bay", k("bay"), h("div", { class: k("bayhead") },
    h("span", { class: k("title"), text: "Orchestrator" }),
    h("span", { class: k("by") }, slot("claude", "Claude Code", "tool"), h("span", { text: "Claude Code" }))));

  const kernel = card("kernel", k("kernel"), head(0, "Contract kernel"),
    h("div", { class: k("text") }, "quotient ", math("\\mathcal{C}_{q}=\\mathcal{C}_{\\mathrm{sys}}/\\mathcal{C}_{\\mathrm{sib}}")),
    h("div", { class: k("text") }, "strengthen to ", math("\\mathcal{C}_{\\mathrm{disp}}"), " over observables"),
    text("realizability: a reference passes the harness"));

  const evaluator = card("evaluator", "", head(6, "Evaluator"), mute("verdicts"));
  const gate = h("div", { class: `${k("tag")} ${k("mute")} ${k("up")}`, text: "gate" });
  const harness = card("harness", "", head(4, "Unit harness"));

  const chip = (name, tone) => h("span", { class: `${k("chip")} ${k(tone)}`, text: name });
  const op = () => h("span", { class: k("op"), text: "⊗" });
  const controller = h("span", { class: `${k("chip")} ${k("q")} ${k("two")}` }, h("span", { text: "controller" }), math("\\mathcal{C}_{\\mathrm{disp}}"));
  const live = card("live", "", head(5, "Live system"),
    h("div", { class: k("row") },
      h("div", { class: k("sib") },
        h("div", { class: k("chips") }, chip("perception", "g"), op(), chip("localization", "g"), op(), chip("drive", "g")),
        h("div", { class: k("brace") }, h("span", {}, math("\\mathcal{C}_{\\mathrm{sib}}")))),
      op(), controller));

  const agent = card("agent", k("q"),
    h("div", { class: k("title"), text: "Design agent" }), mute("local model"),
    h("div", { class: k("tools") },
      h("div", {}, slot("qwen", "Qwen", "tool"), text("Qwen")),
      h("div", {}, slot("ollama", "Ollama", "tool"), text("Ollama"))));

  // ------------------------------------------------------------------
  // the arrows, the work order and the labels on the arrows

  const svg = s("svg", { class: k("wires"), role: "img",
    "aria-label": "Arrows of the eight steps: the architecture model into the contract kernel, the kernel to the work order, the work order to the design agent, the delivery to the unit harness, the counterexample back to the agent, the admitted delivery into the live system, the live system to the evaluator, and the verdicts back to the model's result items." });
  const doc = s("path", { class: `${k("doc")} cb-q-tint cb-s-q` });
  const opening = s("rect", { class: "rx-surface", width: 14, height: 2 });
  const posts = s("path", { class: "rx-none rx-s-ink", "stroke-width": 1.2 });
  const wires = {};
  for (const [name, tone] of Object.entries(TONE)) {
    const shaft = s("path", { class: name === "cx" ? k("dash") : "" }), headPath = s("path", {});
    wires[name] = { g: s("g", { class: `${k("arrow")} rx-none ${tone === "q" ? "cb-s-q" : "rx-s-ink"}` }, shaft, headPath), shaft, head: headPath };
  }
  const token = s("circle", { r: 3.4, opacity: 0, class: k("token") });
  svg.append(doc, ...Object.values(wires).map((w) => w.g), opening, posts, token);

  const tag = (cls, ...kids) => h("div", { class: `${k("tag")} ${cls}` }, ...kids);
  const tags = {
    order: tag(k("mid"), h("span", {}, "work", h("br"), "order")),
    two: tag(k("mid"), badges[1]),
    send: tag(k("up"), badges[2]),
    deliver: tag(`${k("up")} ${k("label")}`, badges[3], h("span", { text: "delivery" })),
    cx: tag(k("label"), "counterexample,", h("br"), "six rounds per form"),
    admit: tag(`${k("left")} ${k("label")}`, "admitted"),
    sys: tag(`${k("left")} ${k("label")}`, math("\\mathcal{C}_{\\mathrm{sys}}")),
    truth: tag(`${k("right")} ${k("label")}`, "ground truth"),
    result: tag(k("up"), badges[7]),
  };
  const stepTags = { deliver: [tags.deliver], cx: [tags.cx], admit: [tags.admit], score: [tags.sys, tags.truth] };

  const board = h("div", { class: k("board"), role: "group", style: `height: ${H}px`,
    "aria-label": "The C-BASE architecture: the orchestrator's contract kernel, unit harness, evaluator and live system between the SysML v2 architecture model and the design agent, with the eight steps of a delegation." },
    bay, model, kernel, evaluator, harness, live, agent, svg, gate, ...Object.values(tags));

  const line = h("div", { class: k("line"), "aria-live": "polite" });
  const say = h("div", { class: k("say") }, ...STEPS.map((st) => h("div", { class: k("sizer"), "aria-hidden": "true", text: st.line })), line);
  root.append(
    h("div", { class: k("lede"), text: "The orchestrator's eight steps, from the architecture model to the design agent and back." }),
    h("div", { class: k("scroll") }, board),
    h("div", { class: k("foot") }, h("div", { class: "rx-controls" }, play), say));

  const parts = { kernel, order: doc, agent, harness, live, controller, evaluator, result };

  // ------------------------------------------------------------------
  // layout, from the rendered cards: the controller's width depends on its
  // typeset formula

  const ends = {};
  function layout() {
    const B = board.getBoundingClientRect();
    if (!B.width) return;
    const at = (el) => { const r = el.getBoundingClientRect(); return { l: r.left - B.left, r: r.right - B.left, t: r.top - B.top, b: r.bottom - B.top }; };
    const m = at(model), ba = at(bay), kn = at(kernel), ev = at(evaluator), hs = at(harness), lv = at(live), ag = at(agent), ct = at(controller);
    const sx = B.width / W, [ox, oy, ow, oh] = BOX.order;
    const d = { l: ox * sx, r: (ox + ow) * sx, t: oy, b: oy + oh }, f = 9;
    doc.setAttribute("d", `M${d.l} ${d.t}H${d.r - f}L${d.r} ${d.t + f}V${d.b}H${d.l}ZM${d.r - f} ${d.t}V${d.t + f}H${d.r}`);
    const ax = (ct.l + ct.r) / 2, ex = (ev.l + ev.r) / 2;
    Object.assign(ends, {
      model: [[m.r, Y.model], [kn.l, Y.model]],
      write: [[kn.r, Y.order], [d.l, Y.order]],
      send: [[d.r, Y.order], [ag.l, Y.order]],
      deliver: [[ag.l, Y.delivery], [hs.r, Y.delivery]],
      cx: [[hs.r, Y.cx], [ag.l, Y.cx]],
      admit: [[ax, hs.b], [ax, ct.t]],
      score: [[ex, lv.t], [ex, ev.b]],
      result: [[ev.l, Y.result], [m.r, Y.result]],
    });
    for (const [name, [a, b]] of Object.entries(ends)) {
      const c = chevron(a, b);
      wires[name].shaft.setAttribute("d", c.shaft);
      wires[name].head.setAttribute("d", c.head);
    }
    // the gate: an opening in the harness's lower edge where the admitted delivery leaves
    opening.setAttribute("x", ax - 7);
    opening.setAttribute("y", hs.b - 2);
    posts.setAttribute("d", `M${ax - 7} ${hs.b - 6}V${hs.b}M${ax + 7} ${hs.b - 6}V${hs.b}`);
    const put = (el, x, y) => { el.style.left = `${x}px`; el.style.top = `${y}px`; };
    const gap = (lv.t + hs.b) / 2;
    put(gate, ax, hs.b - 8);
    put(tags.order, (d.l + d.r) / 2 - 2, (d.t + d.b) / 2 + 3);
    put(tags.two, d.l, d.t);
    put(tags.send, (d.r + ag.l) / 2, Y.order - 5);
    put(tags.deliver, (ba.r + ag.l) / 2, Y.delivery - 4);
    put(tags.cx, ba.r + 7, Y.cx + 7);
    put(tags.admit, ax - 6, gap);
    put(tags.sys, ex - 6, gap);
    put(tags.truth, ex + 6, gap);
    put(tags.result, (m.r + ba.l) / 2, Y.result - 5);
  }

  // the controller changes size when its formula is typeset
  new ResizeObserver(layout).observe(board);
  new ResizeObserver(layout).observe(controller);
  document.fonts?.ready.then(layout);

  // ------------------------------------------------------------------
  // the steps

  // a token runs once along the step's arrow; it is never started under reduced motion
  function travel(i) {
    cancelAnimationFrame(raf);
    pulse?.cancel();
    token.setAttribute("opacity", 0);
    if (reducedMotion()) return;
    const name = STEPS[i].arrow;
    token.setAttribute("class", `${k("token")} ${TONE[name] === "q" ? "cb-q" : "rx-ink"}`);
    const t0 = performance.now(), T = 1150;
    const frame = (now) => {
      const u = Math.min(1, (now - t0) / T), e = u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2;
      const [a, b] = ends[name];
      token.setAttribute("cx", a[0] + (b[0] - a[0]) * e);
      token.setAttribute("cy", a[1] + (b[1] - a[1]) * e);
      token.setAttribute("opacity", Math.min(1, u * 8, (1 - u) * 5));
      if (u < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // the counterexample goes back to the agent: its arrow pulses once
    if (name === "cx") pulse = wires.cx.g.animate([{ strokeWidth: "1.8px" }, { strokeWidth: "3.2px" }, { strokeWidth: "1.8px" }], { duration: 900, delay: 250, easing: "ease-in-out" });
  }

  function show(i, move) {
    cur = i;
    const st = STEPS[i];
    for (const [name, el] of Object.entries(parts)) el.classList.toggle(k("on"), st.on.includes(name));
    for (const [name, w] of Object.entries(wires)) w.g.classList.toggle(k("on"), name === st.arrow);
    for (const [name, list] of Object.entries(stepTags)) for (const t of list) t.classList.toggle(k("on"), name === st.arrow);
    gate.classList.toggle(k("on"), st.arrow === "cx");
    badges.forEach((b, j) => (j === i ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    line.textContent = st.line;
    if (move) travel(i);
  }

  show(0, false);
  // step 1's token runs the first time the figure comes into view
  let first = true;
  watch(root, (v) => { if (v && first && ctl.playing) { first = false; travel(cur); } });
}
