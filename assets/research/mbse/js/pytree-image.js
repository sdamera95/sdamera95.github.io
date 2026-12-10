// The pytree image of a SysML v2 model, along one part of it (manuscript
// "Robot architecture as analysis", the definition of the pytree image):
// the model's tree, its image as a tree of modules, and the gradient of a
// mission metric, which comes back as a tree of the same shape. The three
// trees share their rows, so an attribute, its field and its sensitivity sit
// at one height, on the path the three share.
//
// The JSON holds:
//   metric   the derived attribute that is differentiated
//   rows     per drawn element, in the model's order: what it maps to (module,
//            leaf, static, function), its path, its own words in the model
//            and, for a field, the kind of its attribute; and after the drawn
//            children of a module one row (more) for its elements that are
//            not drawn, with how many modules and leaves they are

import { h, s, load } from "../../common/js/base.js";
import { math, setMath } from "../../common/js/math.js";

const W = 560, TOP = 33, PITCH = 21; // the first row's centre, and the distance between rows
const X = [4, 258, 414]; // left edge of the model's tree, of the module tree, of the gradient tree
const IN = 13; // indent per level of a tree
const CH = 5.72; // advance of the 9.5 unit monospace type
const TAG = 372; // where the module tree names the kind of each field
const HEAD = ["SysML v2 model", "pytree image: modules", "gradient ∇"];

export function mount(root) {
  load("pytree-image.json", import.meta.url)
    .then((d) => panel(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

// Per row: its depth in the tree and the row of the module it is under.
function shape(rows) {
  const at = new Map();
  rows.forEach((r, i) => { if (r.is === "module") at.set(r.path.join("."), i); });
  return rows.map((r) => {
    const up = r.is === "more" ? r.under : r.path.slice(0, -1);
    return { depth: up.length, parent: up.length ? at.get(up.join(".")) : null };
  });
}

const count = (n, one, many) => (n ? `${n} ${n > 1 ? many : one}` : "");
const id = (x, y, text, cls = "rx-ink") => s("text", { x, y, "dominant-baseline": "central", class: `${cls} mb-pytree-image-id`, text });
const small = (x, y, text, cls = "rx-mute") => s("text", { x, y, "dominant-baseline": "central", class: `${cls} rx-small`, text });

function panel(root, d) {
  const rows = d.rows, T = shape(rows), H = TOP + (rows.length - 1) * PITCH + 12;
  const y = (i) => TOP + i * PITCH, x = (t, i) => X[t] + T[i].depth * IN;
  const name = (r) => r.path[r.path.length - 1];
  const tex = (r) => `\\partial f/\\partial\\,\\mathtt{${name(r)}}`;
  const picks = rows.map((r, i) => (["leaf", "static", "function"].includes(r.is) ? i : -1)).filter((i) => i >= 0);
  // a derived attribute is an element of the model's tree alone: in the image it is a function over the tree
  const member = (t, i) => T[i].parent !== null && (t === 0 || rows[i].is !== "function");
  const link = (t, i) => `M${x(t, T[i].parent) + 6} ${y(T[i].parent) + 8}V${y(i)}H${x(t, i) - 1}`;
  let sel = picks.find((i) => rows[i].is === "leaf");

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", style: "--rx-minw: 0px" });
  // MathJax cannot typeset inside SVG text, so each entry of the gradient tree
  // is HTML laid over the drawing at the drawing's own coordinates
  const place = (px, py) => `left: ${(100 * px) / W}%; top: ${(100 * py) / H}%`;
  const entries = rows.map((r, i) => (r.is === "leaf" ? h("span", { class: "mb-pytree-image-entry", style: place(x(2, i) + 2, y(i)) }, math(tex(r))) : null));
  const kind = (r) => (r.is === "leaf" ? "dynamic leaf" : r.is === "static" ? "static field" : "derived attribute");
  const buttons = picks.map((i) => h("button", { type: "button", "aria-pressed": "false", "aria-label": `${rows[i].path.join(".")}, ${kind(rows[i])}`,
    style: `top: ${(100 * (y(i) - PITCH / 2)) / H}%; height: ${(100 * PITCH) / H}%`, onclick: () => select(i), onfocus: () => select(i), onpointerenter: () => select(i) }));

  const pathEl = h("span", { class: "mb-pytree-image-path" }), before = h("span"), sym = h("span", { class: "rx-math" }), after = h("span");
  root.append(
    h("p", { class: "rx-lede", text: "A SysML v2 model, its pytree image and a mission metric's gradient. Point at an attribute." }),
    h("div", { class: "mb-pytree-image-scroll" },
      h("div", { class: "mb-pytree-image-draw" }, svg, ...entries,
        h("div", { class: "rx-controls mb-pytree-image-rows", role: "group", "aria-label": "Attributes of the model" }, ...buttons))),
    h("p", { class: "rx-account mb-pytree-image-account" }, pathEl, before, sym, after));

  // ------------------------------------------------------------------
  // one tree: 0 the model's, 1 its image as modules, 2 the gradient

  function tree(t, chain, mark) {
    const out = [];
    rows.forEach((r, i) => {
      if (member(t, i)) out.push(s("path", { d: link(t, i), class: "rx-none rx-s-mute", "stroke-width": 1, "stroke-dasharray": r.is === "more" ? "1.5 2.5" : null }));
    });
    // the selected path, from the root down, over the plain links
    if (member(t, sel)) for (const i of chain.slice(0, -1)) out.push(s("path", { d: link(t, i), class: `rx-none ${mark}`, "stroke-width": 1.9, "stroke-linejoin": "round" }));

    rows.forEach((r, i) => {
      const px = x(t, i), py = y(i);
      if (r.is === "module") {
        const label = t === 0 ? r.text : name(r), on = member(t, sel) && chain.includes(i);
        out.push(
          s("rect", { x: px, y: py - 7.5, width: label.length * CH + 8, height: 15, rx: 2, class: `${t === 0 ? "mb-m-tint" : "mb-shade"} ${on ? mark : t === 0 ? "mb-s-m" : "rx-s-mute"}`, "stroke-width": on ? 1.6 : 1 }),
          id(px + 4, py, label));
      } else if (r.is === "more") {
        out.push(small(px + 2, py, t === 1 ? `+${[count(r.modules, "module", "modules"), count(r.leaves, "leaf", "leaves")].filter(Boolean).join(", ")}` : "…"));
      } else if (t === 0) {
        out.push(id(px + 2, py, r.text));
      } else if (r.is === "function" && t === 1) {
        const f = name(r) === d.metric;
        out.push(s("text", { x: px + 2, y: py, "dominant-baseline": "central", class: "rx-mute rx-small" }, f ? "the function " : "a function over the tree", f ? s("tspan", { "font-style": "italic", text: "f" }) : null, f ? s("tspan", { dx: 3, text: "over the tree" }) : null));
      } else if (t === 1) {
        out.push(id(px + 2, py, name(r)),
          s("rect", { x: TAG, y: py - 3, width: 6, height: 6, class: r.is === "leaf" ? "mb-a" : "rx-none rx-s-mute", "stroke-width": 1 }),
          small(TAG + 9, py, r.is));
      } else if (r.is === "static") {
        // where a static field stands in the gradient tree: a slot left empty
        out.push(s("rect", { x: px + 2, y: py - 5.5, width: 64, height: 11, rx: 2, class: "rx-none rx-s-mute", "stroke-width": 1, "stroke-dasharray": "3 2" }));
      }
    });
    return out;
  }

  function draw() {
    const r = rows[sel], leaf = r.is === "leaf", mark = leaf ? "mb-s-a" : "rx-s-ink";
    const chain = [];
    for (let i = sel; i !== null; i = T[i].parent) chain.push(i);
    svg.replaceChildren(
      s("rect", { x: 0, y: y(sel) - PITCH / 2, width: W, height: PITCH, rx: 2, class: leaf ? "mb-a-tint" : "mb-shade" }),
      ...HEAD.map((t, k) => s("text", { x: X[k], y: 11, class: "rx-ink rx-label" }, t, k === 2 ? s("tspan", { "font-style": "italic", text: "f" }) : null)),
      small(X[1] - 13, 7.5, "→"), small(X[2] - 13, 7.5, "→"),
      ...[0, 1, 2].flatMap((t) => tree(t, chain, mark)));
    const fields = (k) => rows.filter((q) => q.is === k).map(name).join(", ");
    svg.setAttribute("aria-label", `Three trees with the same rows. The model's tree: ${rows.filter((q) => q.text).map((q) => q.text).join("; ")}. Its pytree image, a tree of the modules ${rows.filter((q) => q.is === "module").map(name).join(", ")}, with the leaves ${fields("leaf")} and the static field ${fields("static")}. The gradient of the mission metric ${d.metric}, a tree of the same shape with one partial derivative at each leaf and an empty slot at the static field. Marked in all three: ${r.path.join(".")}, a ${kind(r)}.`);
  }

  function select(i) {
    if (i === sel && pathEl.textContent) return;
    sel = i;
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(picks[k] === i)));
    draw();

    const r = rows[i], f = name(r) === d.metric;
    pathEl.textContent = r.path.join(".");
    sym.hidden = !(r.is === "leaf" || f);
    if (r.is === "leaf") {
      before.textContent = ` is a ${r.of}-valued attribute and so a dynamic leaf: its sensitivity `;
      setMath(sym, tex(r));
      after.textContent = " comes back at the same path of the gradient tree.";
    } else if (r.is === "static") {
      before.textContent = ` is an ${r.of} attribute and so a static field: it lives in the treedef, as part of the tree's structure, and receives no derivative.`;
      after.textContent = "";
    } else {
      before.textContent = f ? " is a derived attribute: it denotes the function " : " is a derived attribute: it denotes a function over the tree, mirroring the model's expression.";
      if (f) setMath(sym, "f");
      after.textContent = f ? " over the tree, the mission metric that is differentiated." : "";
    }
  }

  select(sel);
}
