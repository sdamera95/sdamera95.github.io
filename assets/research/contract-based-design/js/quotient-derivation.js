// The controller's requirement computed from the system requirement and the
// fixed components' contracts (paper 1, Section 4.2): the quotient of the
// system contract by the composition of the selected components, read as a
// pair. Each clause of the result is traced to its source by tree equality,
// so a required clause is either the system's guarantee (the mission) or a
// fixed component's assumption (a preservation obligation).

import { h, fmt, load } from "../../common/js/base.js";
import { contract, constant, compose, quotient, desaturate, absorb, restrict, conjuncts, saturate, same } from "./kernel.js";
import { build } from "./study.js";
import { texParts, setMath, symbol } from "./tex.js";

const SHOWN = { perception: "perception", localization: "localization", plant: "drive" };

// each clause's name in paper 1, Table 2
const NAME = {
  clearance_until_docked: "clearance to dock", speed: "speed",
  approach: "approach", approach_to_next_tick: "approach to next tick", blind_side: "blind side",
  blind_side_to_next_tick: "blind side to next tick", frames: "frames", walk_population: "walk",
  perception_turn_in_view: "yaw in view", freshness: "report age", person_error: "report error",
  localization_turn_before_stop: "turn before stop", localization_position: "position at rest",
  localization_rest_yaw: "heading at rest", localization_settling: "settling", localization_moving: "position moving",
  plant_yaw_max: "yaw rate", plant_tracking: "tracking", plant_tracking_to_next_tick: "tracking to next tick",
  plant_yaw_floor: "yaw floor", plant_yaw_following: "yaw following",
};

const atoms = (e) => (e.k === "atom" ? [e] : e.t ? e.t.flatMap(atoms) : e.c ? atoms(e.c) : []);

export async function mount(root) {
  const [study, glossary] = await Promise.all([load("study.json", import.meta.url), load("glossary.json", import.meta.url)]);
  const N = study.names, T = study.tables;
  // the system requirement's deadline at the study's tick, both ends counted,
  // so that the until's window is the whole 90 s
  const ticks = Math.round(study.thresholds.dock_deadline_s / study.period_s) + 1;
  const opts = { ticks, dt: study.period_s, booleans: new Set(study.variables.filter((v) => v[1] === "boolean").map((v) => v[0])) };
  const tex = (e) => texParts(e, N, opts);

  // perception's bound on the yaw rate while a person is in view: the atom of
  // its assumption that reads w, -w + b >= 0
  const wi = N.indexOf("w");
  const yawAtom = (table) => table.flatMap((c) => atoms(c.inner)).find((a) => a.w[wi] !== 0);
  const a0 = yawAtom(T.perception_assumption);
  let bound = a0.b / -a0.w[wi];
  const on = Object.fromEntries(study.siblings.map((k) => [k, true]));
  let showing = "requires";

  // ------------------------------------------------------------------
  // rows: one typeset clause each, kept across redraws so that an unchanged
  // formula is not typeset again; the clause's plain sentence is its title

  const all = [];
  function row(clause = null) {
    const r = h("div", { class: "cb-quotient-derivation-row" },
      h("span", { class: "cb-quotient-derivation-body" }, h("span", { class: "cb-quotient-derivation-name" }), h("span", { class: "cb-math" })));
    [r.name, r.formula] = r.firstChild.children;
    if (clause) name(r, NAME[clause.name], glossary.clauses[clause.name]);
    r.partners = [];
    const hot = (v) => [r, ...r.partners].forEach((e) => e.classList.toggle("cb-quotient-derivation-hot", v));
    r.addEventListener("mouseenter", () => hot(true));
    r.addEventListener("mouseleave", () => hot(false));
    all.push(r);
    return r;
  }
  function name(r, label, say) {
    r.name.textContent = label;
    r.title = say;
  }
  function set(r, tree, role) {
    r.tree = tree;
    r.className = `cb-quotient-derivation-row cb-quotient-derivation-${role}`;
    setMath(r.formula, tex(tree));
    r.setAttribute("aria-label", r.title || "");
    return r;
  }
  function tag(r, text, role) {
    r.querySelector(".cb-quotient-derivation-tag")?.remove();
    if (text) r.append(h("span", { class: `cb-quotient-derivation-tag cb-quotient-derivation-k${role}`, text }));
  }
  // derived rows come from a pool, reused by position
  const pool = (n, list) => {
    while (list.length < n) list.push(row(null));
    return list.slice(0, n);
  };

  // ------------------------------------------------------------------
  // the three columns

  const rows = (table) => T[table].map((c) => row(c));
  const sysG = rows("system_guarantee"), sysA = rows("environment");
  const blocks = {};
  const boundOut = h("span", { class: "cb-math cb-quotient-derivation-val" });
  const boundIn = h("input", { type: "range", min: 0.4, max: 1.2, step: 0.05, value: bound,
    "aria-label": "Perception's bound on the yaw rate while a person is in view, rad/s",
    oninput: () => { bound = +boundIn.value; draw(); } });
  for (const k of study.siblings) {
    const box = h("input", { type: "checkbox", checked: true, onchange: () => { on[k] = box.checked; draw(); } });
    const a = rows(`${k}_assumption`), g = rows(`${k}_guarantee`);
    blocks[k] = { a, g, el: h("div", { class: "cb-quotient-derivation-block" },
      h("div", { class: "rx-controls cb-quotient-derivation-head" }, h("label", {}, box, SHOWN[k]),
        k === "perception" ? h("label", { class: "cb-quotient-derivation-slider" }, boundIn, boundOut) : null),
      h("div", {}, ...a), h("div", { class: "cb-quotient-derivation-promises" }, ...g)) };
  }
  const outG = h("div", {}), outA = h("div", {});
  const gRows = [], aRows = [];
  const views = ["requires", "assumes"].map((v) => h("button", { class: "rx-btn", type: "button", text: v,
    onclick: () => { showing = v; draw(); } }));
  const readout = h("div", { class: "rx-readout cb-quotient-derivation-readout" });

  const col = (title, ...kids) => h("div", { class: "cb-quotient-derivation-col" }, h("div", { class: "cb-quotient-derivation-title", text: title }), ...kids);
  const sub = (t) => h("div", { class: "cb-quotient-derivation-sub", text: t });
  root.append(
    h("div", { class: "cb-quotient-derivation-lede", text: "The controller's requirement, computed from the system requirement and the fixed components' contracts." }),
    h("div", { class: "cb-quotient-derivation-grid" },
      col("system requirement", sub("requires"), h("div", {}, ...sysG), sub("assumes"), h("div", {}, ...sysA)),
      col("fixed components", ...study.siblings.map((k) => blocks[k].el)),
      h("div", { class: "cb-quotient-derivation-col" },
        h("div", { class: "cb-quotient-derivation-title" }, "derived requirement", h("span", { class: "cb-quotient-derivation-dim", text: " controller" })),
        h("div", { class: "rx-controls cb-quotient-derivation-switch", role: "group", "aria-label": "List of the derived requirement" }, ...views),
        outG, outA)),
    h("div", { class: "rx-key cb-quotient-derivation-key" },
      h("span", { class: "ka", text: "assumed" }),
      h("span", { class: "kg", text: "guaranteed" }),
      h("span", { class: "kq", text: "required of the controller" })),
    readout);

  // ------------------------------------------------------------------
  // derivation

  function derive() {
    const table = structuredClone(T.perception_assumption);
    const a = yawAtom(table);
    a.b = -a.w[wi] * bound;
    const c = build({ ...study, tables: { ...T, perception_assumption: table } }, ticks);
    const sel = study.siblings.filter((k) => on[k]);
    // the composition of no component is the unit contract (true, true)
    const env = sel.length ? sel.map((k) => c[k]).reduce(compose) : contract(constant(true), constant(true), N);
    const d = restrict(absorb(desaturate(quotient(c.system, env))));
    return { c, sel, a: conjuncts(d.a), g: conjuncts(d.g) };
  }

  // required: the source becomes a clause the controller must guarantee, and is marked
  const link = (out, src, required) => {
    out.partners = src;
    for (const e of src) {
      e.partners.push(out);
      if (required) e.classList.add("cb-quotient-derivation-carried");
    }
  };

  function draw() {
    const { c, sel, a, g } = derive();
    for (const r of all) r.partners = [];
    conjuncts(c.system.g).forEach((t, i) => set(sysG[i], t, "g"));
    conjuncts(c.system.a).forEach((t, i) => set(sysA[i], t, "a"));
    for (const k of study.siblings) {
      conjuncts(c[k].a).forEach((t, i) => set(blocks[k].a[i], t, "a"));
      conjuncts(c[k].g).forEach((t, i) => set(blocks[k].g[i], t, "g"));
      blocks[k].el.classList.toggle("cb-quotient-derivation-off", !on[k]);
    }

    let obligations = 0;
    const gs = pool(g.length, gRows);
    g.forEach((t, i) => {
      const r = set(gs[i], t, "q");
      const m = sysG.find((x) => same(t, x.tree));
      const k = m ? null : sel.find((x) => blocks[x].a.some((y) => same(t, y.tree)));
      const src = m ?? (k ? blocks[k].a.find((y) => same(t, y.tree)) : null);
      name(r, src ? src.name.textContent : "", src ? src.title : "");
      r.setAttribute("aria-label", r.title);
      tag(r, m ? "mission" : k ? SHOWN[k] : "", m ? "g" : "a");
      if (src) link(r, [src], true);
      if (k) obligations++;
    });
    const as = pool(a.length, aRows);
    a.forEach((t, i) => {
      const r = set(as[i], t, "a");
      tag(r, "", "a");
      const m = sysA.find((x) => same(t, x.tree));
      // a fixed component enters the assumption as its saturated guarantee, G or not A
      const k = m ? null : sel.find((x) => same(t, saturate(c[x]).g));
      if (m) name(r, m.name.textContent, m.title);
      else if (k) name(r, `${SHOWN[k]} contract`, `${glossary.components[k]}: ${blocks[k].g.map((y) => y.title).join("; ")}, if ${blocks[k].a[0].title}`);
      else name(r, "", "");
      // a contract carries the component's guarantees, set one step smaller as they are
      r.classList.toggle("cb-quotient-derivation-small", !!k);
      r.setAttribute("aria-label", r.title);
      if (m) link(r, [m], false);
      else if (k) link(r, [...blocks[k].a, ...blocks[k].g], false);
    });
    outG.replaceChildren(...gs);
    outA.replaceChildren(...as);

    views.forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === showing)));
    outG.hidden = showing !== "requires";
    outA.hidden = showing !== "assumes";
    boundIn.value = bound;
    setMath(boundOut, `${symbol("w")} \\le ${fmt(bound)}`);
    const owed = obligations === 0 ? "none of them a preservation obligation" : obligations === 1 ? "1 of them a preservation obligation" : `${obligations} of them preservation obligations`;
    readout.textContent = `requires ${g.length} clauses, ${owed}; assumes ${a.length}`;
  }

  draw();
}
