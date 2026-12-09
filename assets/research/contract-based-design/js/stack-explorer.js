// The autonomy stack of the system-of-systems study as data flow: the sensors,
// the fixed constituents, the open slot and the drive and dock it commands.
// Edges follow what each constituent reads. Every assumption that a fixed
// constituent places on the policy is drawn as an arrow back to the policy:
// these are the preservation obligations that the policy's computed
// requirement collects from its neighbours' contracts.

import { h, s, load } from "../../common/js/base.js";

const W = 560, H = 136;

// layout in viewBox units, by id: x, y, width, height, and the side of the box
// on which the truth it estimates is marked (-1 above, 1 below)
const BOX = {
  lidar: [0, 28, 76, 24],
  stereo: [0, 90, 76, 32],
  localization: [100, 26, 76, 30, -1],
  grid: [198, 60, 90, 26, -1],
  perception: [198, 92, 90, 30, 1],
  policy: [318, 26, 64, 96],
  drive: [436, 26, 62, 40],
  dock: [436, 84, 62, 38],
};

// orthogonal routes for the data edges, from port to port; the two sensor
// trunks and the localization trunk each feed two boxes
const ROUTE = {
  "lidar>localization": [[76, 36], [100, 36]],
  "stereo>localization": [[76, 96], [83, 96], [83, 50], [100, 50]],
  "lidar>grid": [[76, 46], [91, 46], [91, 79], [198, 79]],
  "lidar>perception": [[76, 46], [91, 46], [91, 107], [198, 107]],
  "stereo>perception": [[76, 116], [198, 116]],
  "localization>grid": [[176, 49], [187, 49], [187, 67], [198, 67]],
  "localization>perception": [[176, 49], [187, 49], [187, 98], [198, 98]],
  "localization>policy": [[176, 33], [318, 33]],
  "grid>policy": [[288, 73], [318, 73]],
  "perception>policy": [[288, 107], [318, 107]],
  "policy>drive": [[382, 31], [436, 31]],
  "policy>dock": [[382, 90], [436, 90]],
  "dock>policy": [[436, 102], [382, 102]],
};

// The system requirement's guaranteed clauses read the simulator's truth. Keyed
// on each clause's leading word: the signal it reads, and the constituent whose
// output stands for that signal in the policy's observation.
const TRUTH = {
  people: { signal: "people's true distances", via: "perception" },
  clutter: { signal: "clutter's true distances", via: "grid" },
  delivery: { signal: "true pose at the station", via: "localization" },
  mating: { signal: "true pose at the dock", via: "localization" },
};

const CLS = { sensor: "rx-s-mute", fixed: "cb-s-g", slot: "cb-s-q" };

// a polyline of axis-parallel segments with rounded corners, ending in a chevron
function arrow(pts, r = 4) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1], [x, y] = pts[i], [x1, y1] = pts[i + 1];
    const a = Math.min(r, Math.hypot(x - x0, y - y0) / 2), b = Math.min(r, Math.hypot(x1 - x, y1 - y) / 2);
    d += `L${x - Math.sign(x - x0) * a} ${y - Math.sign(y - y0) * a}Q${x} ${y} ${x + Math.sign(x1 - x) * b} ${y + Math.sign(y1 - y) * b}`;
  }
  const [xp, yp] = pts[pts.length - 2], [x, y] = pts[pts.length - 1];
  const dx = Math.sign(x - xp), dy = Math.sign(y - yp);
  return `${d}L${x} ${y}M${x - dx * 4.5 - dy * 3} ${y - dy * 4.5 + dx * 3}L${x} ${y}L${x - dx * 4.5 + dy * 3} ${y - dy * 4.5 - dx * 3}`;
}

// one line if it fits the box, else two lines split where they come out most even
function wrap(text, width, perChar) {
  if (text.length * perChar <= width - 8) return [text];
  const words = text.split(" ");
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    if (!best || Math.max(...pair.map((t) => t.length)) < Math.max(...best.map((t) => t.length))) best = pair;
  }
  return best || [text];
}

export function mount(root) {
  load("stack.json", import.meta.url)
    .then((d) => build(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

function build(root, d) {
  const slot = d.slot;
  const parts = [...d.constituents, slot];
  const byId = new Map([
    ...d.sensors.map((x) => [x.id, { ...x, kind: "sensor" }]),
    ...d.constituents.map((x) => [x.id, { ...x, kind: "fixed" }]),
    [slot.id, { ...slot, kind: "slot" }],
  ]);
  const nameOf = (id) => byId.get(id).name;
  const edges = parts.flatMap((p) => p.reads.map((from) => ({ from, to: p.id })));
  const read = new Set(edges.map((e) => e.from));
  const obligations = d.constituents.flatMap((c) => c.assumes.filter((a) => a.on === slot.id).map((a) => ({ c, a })));
  const groups = d.constituents.map((c) => ({ c, items: obligations.filter((o) => o.c === c) })).filter((g) => g.items.length);
  const truths = d.system.guarantees.map((text) => ({ text, ...TRUTH[text.split(":")[0]] }));
  const seenThrough = new Set(truths.map((t) => t.via));

  // opens on the obligations, the figure's point; the plain data flow is one click away
  let view = "obl", back = "obl", sel = null;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", style: "--rx-minw: 540px" });
  const panel = h("div", { class: "cb-stack-explorer-panel", "aria-live": "polite" });
  const oblBtn = h("button", { class: "rx-btn", type: "button", text: "preservation obligations",
    onclick: () => { view = view === "obl" ? "flow" : "obl"; draw(); } });
  const sysBtn = h("button", { class: "rx-btn", type: "button", text: "system requirement",
    onclick: () => { if (view === "sys") view = back; else { back = view; view = "sys"; } draw(); } });
  root.append(svg, h("div", { class: "rx-controls" }, oblBtn, sysBtn), panel);

  // ------------------------------------------------------------------
  // the diagram, built once; draw() switches classes

  const route = (e) => {
    if (ROUTE[`${e.from}>${e.to}`]) return ROUTE[`${e.from}>${e.to}`];
    const [ax, ay, aw, ah] = BOX[e.from], [bx, by, , bh] = BOX[e.to];
    const x0 = ax + aw, y0 = ay + ah / 2, y1 = by + bh / 2, xm = (x0 + bx) / 2;
    return [[x0, y0], [xm, y0], [xm, y1], [bx, y1]];
  };
  const line = (pts, cls, width = 1.2) => s("path", { d: arrow(pts), class: `rx-none ${cls}`, "stroke-width": width, "stroke-linejoin": "round" });
  for (const e of edges) e.el = line(route(e), `cb-stack-explorer-edge ${CLS[byId.get(e.from).kind]}`);

  // a fixed constituent whose output no constituent reads publishes into the world
  const stubs = d.constituents.filter((c) => !read.has(c.id)).map((c) => {
    const [x, y, w, hh] = BOX[c.id], my = y + hh / 2;
    return { from: c.id, to: null, el: s("g", { class: "cb-stack-explorer-edge" },
      line([[x + w, my], [x + w + 24, my]], "cb-s-g"),
      s("text", { x: W, y: my + 13, "text-anchor": "end", class: "rx-mute rx-small", text: c.publishes.join(", ") })) };
  });

  // Obligations of a constituent right of the policy run straight back along the
  // foot of its left side; those of one to its left loop through the lane above
  // or below the boxes, nested so that they never cross.
  const [px, py, pw, ph] = BOX[slot.id], pcx = px + pw / 2;
  function oblRoute(id, k, n) {
    const [x, y, w, hh] = BOX[id], cx = x + w / 2;
    if (x > px) {
      const yy = y + hh - 6 - 5.5 * (n - 1 - k);
      return [[x, yy], [px + pw, yy]];
    }
    const xs = cx - 4 * (n - 1) + 8 * k, xe = pcx + 4 * (n - 1) - 8 * k;
    if (y + hh / 2 < py + ph / 2) {
      const lane = 8 + 7 * k;
      return [[xs, y], [xs, lane], [xe, lane], [xe, py]];
    }
    const lane = H - 8 - 7 * k;
    return [[xs, y + hh], [xs, lane], [xe, lane], [xe, py + ph]];
  }
  for (const g of groups) g.items.forEach((o, k) => {
    o.el = line(oblRoute(g.c.id, k, g.items.length), "cb-stack-explorer-obl cb-s-a", 1.3);
  });

  // in reading order, left to right and top to bottom, which is also the tab order
  const nodes = [...byId.values()].sort((a, b) => BOX[a.id][0] - BOX[b.id][0] || BOX[a.id][1] - BOX[b.id][1]).map((p) => {
    const [x, y, w, hh] = BOX[p.id], cx = x + w / 2, cy = y + hh / 2;
    const small = p.kind === "sensor";
    const lines = wrap(p.name, w, small ? 4.4 : 5.1);
    const lh = small ? 11 : 12.5;
    const sub = p.kind === "slot" ? 1 : 0;
    const y0 = cy - ((lines.length + sub - 1) * lh) / 2;
    const base = p.kind === "slot" ? 1.4 : 1;
    const frame = s("rect", { x, y, width: w, height: hh, rx: 4, "stroke-width": base,
      class: p.kind === "slot" ? "cb-q-tint cb-s-q" : small ? "cb-shade rx-s-line" : "rx-surface rx-s-ink" });
    const label = s("text", { "text-anchor": "middle", "dominant-baseline": "central", class: `rx-ink ${small ? "rx-small" : "rx-label"}` },
      ...lines.map((t, i) => s("tspan", { x: cx, y: y0 + i * lh, text: t })),
      sub ? s("tspan", { x: cx, y: y0 + lines.length * lh, class: "rx-mute rx-small", text: "open slot" }) : null);
    if (small) return { id: p.id, g: s("g", {}, frame, label) };
    const mine = obligations.filter((o) => o.c.id === p.id).length;
    const what = p.kind === "slot" ? p.role : `fixed constituent, ${p.origin}, ${mine} assumption${mine === 1 ? "" : "s"} on the policy`;
    const g = s("g", { class: "cb-stack-explorer-node", role: "button", tabindex: 0, "data-k": p.id, "aria-label": `${p.name}: ${what}` },
      s("rect", { x: x - 3, y: y - 3, width: w + 6, height: hh + 6, rx: 6, class: "rx-none cb-stack-explorer-ring", "stroke-width": 1.5 }),
      frame, label);
    return { id: p.id, g, frame, base };
  });
  const order = nodes.filter((n) => n.frame).map((n) => n.id);

  // the truth each guaranteed clause reads, marked at the constituent that estimates it
  const tags = [];
  for (const id of seenThrough) {
    const [x, y, w, hh, side] = BOX[id], cx = x + w / 2;
    const names = truths.filter((t) => t.via === id).map((t) => t.signal);
    const g = s("g", { class: "cb-stack-explorer-tag" });
    svg.append(g); // in the document, so that the text can be measured for its dot
    const texts = names.map((n, i) => s("text", { y: side < 0 ? y - 6 - (names.length - 1 - i) * 11 : y + hh + 11 + i * 11, class: "rx-ink rx-small", text: n }));
    g.append(...texts);
    // stacked names share one left edge, centred as a block over the box
    const x0 = cx - Math.max(...texts.map((t) => t.getComputedTextLength())) / 2;
    for (const t of texts) {
      t.setAttribute("x", x0 + 3);
      g.append(s("circle", { cx: x0 - 2, cy: +t.getAttribute("y") - 3.2, r: 2.2, class: "rx-ink" }));
    }
    tags.push(g);
  }

  // legend: the guarantee and the open slot always, the third mark by view
  const keyLine = (x, y, cls) => s("line", { x1: x, y1: y, x2: x + 12, y2: y, class: cls, "stroke-width": 2 });
  const keyText = (x, y, text) => s("text", { x, y, "dominant-baseline": "central", class: "rx-mute rx-small", text });
  const keyObl = s("g", { class: "cb-stack-explorer-tag" }, keyLine(444, 17, "cb-s-a"), keyText(460, 17, "preservation obligation"));
  const keyTruth = s("g", { class: "cb-stack-explorer-tag" }, s("circle", { cx: 506, cy: 17, r: 2.2, class: "rx-ink" }), keyText(512, 17, "the truth"));

  svg.append(
    ...edges.map((e) => e.el), ...stubs.map((e) => e.el), ...obligations.map((o) => o.el), ...nodes.map((n) => n.g),
    keyLine(430, 6, "cb-s-g"), keyText(446, 6, "guarantee"),
    s("rect", { x: 500, y: 2, width: 8, height: 8, rx: 2, class: "cb-q-tint cb-s-q", "stroke-width": 1.2 }), keyText(512, 6, "open slot"),
    keyObl, keyTruth, ...tags);

  // ------------------------------------------------------------------
  // selection

  const choose = (id) => {
    if (view === "sys") { view = back; sel = id; } else sel = sel === id ? null : id;
    draw();
  };
  svg.addEventListener("click", (e) => {
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (k) choose(k);
    else if (sel && view !== "sys") { sel = null; draw(); }
  });
  svg.addEventListener("keydown", (e) => {
    const k = e.target.closest?.("[data-k]")?.dataset.k;
    if (!k) return;
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(k); }
    else if (e.key === "Escape") { sel = null; draw(); }
    else if (move) {
      e.preventDefault();
      const next = order[(order.indexOf(k) + move + order.length) % order.length];
      svg.querySelector(`[data-k="${next}"]`).focus();
    }
  });

  // ------------------------------------------------------------------
  // the panel

  const head = (name, rest) => h("div", { class: "cb-stack-explorer-head" }, h("strong", { text: name }), rest ? `: ${rest}` : null);
  const sub = (name, rest) => h("div", { class: "cb-stack-explorer-sub" }, h("strong", { text: name }), rest ? `, ${rest}` : null);
  const row = (k, ...v) => [h("span", { text: k }), h("span", { class: "cb-stack-explorer-v" }, ...v)];
  const rows = (...rs) => h("div", { class: "cb-stack-explorer-rows" }, ...rs.flat());
  const clause = (text, role) => h("div", { class: `cb-stack-explorer-clause cb-stack-explorer-${role}`, text });
  const lines = (xs) => xs.map((x) => h("div", { text: x }));
  // a package name may break after an underscore
  const pkg = (t) => h("span", {}, ...t.split("_").flatMap((p, i, a) => (i < a.length - 1 ? [`${p}_`, h("wbr")] : [p])));

  // the groups in two columns of about equal length, each in the data's order
  function obligationList() {
    const cols = [[], []], len = [0, 0];
    for (const g of [...groups].sort((a, b) => b.items.length - a.items.length)) {
      const c = len[0] <= len[1] ? 0 : 1;
      cols[c].push(g);
      len[c] += g.items.length + 1;
    }
    const rank = (g) => groups.indexOf(g);
    cols.forEach((c) => c.sort((a, b) => rank(a) - rank(b)));
    cols.sort((a, b) => rank(a[0]) - rank(b[0]));
    return h("div", { class: "cb-stack-explorer-obls" },
      sub("what the policy must preserve", `${obligations.length} assumptions of ${groups.length} constituents`),
      h("div", { class: "cb-stack-explorer-cols" }, cols.map((c) => h("div", {}, c.flatMap((g) => [
        h("div", { class: "cb-stack-explorer-group", text: g.c.name }),
        ...g.items.map((o) => clause(o.a.text, "a"))])))));
  }

  function overview() {
    return [
      rows(row("robot", d.robot), row("middleware", d.middleware), row("mission", d.mission),
        row("constituents", h("div", { class: "cb-stack-explorer-rows" },
          ...parts.flatMap((p) => [h("span", { class: "cb-stack-explorer-v", text: p.name }), h("span", { text: p.origin ?? p.role })])))),
      h("div", { class: "cb-stack-explorer-sub", text: "select a constituent" }),
    ];
  }

  function partPanel(c) {
    const keepers = [...new Set(c.assumes.map((a) => a.on))];
    return [
      head(c.name, c.origin),
      h("div", { class: "cb-stack-explorer-cols" },
        h("div", {},
          c.nodes.length ? [sub("nodes"), h("div", { class: "cb-stack-explorer-rows" },
            ...c.nodes.flatMap((n) => [h("span", { class: "cb-stack-explorer-v", text: n.name }), pkg(n.package)]))] : null,
          rows(row("reads", c.reads.map(nameOf).join(", ")), row("publishes", ...lines(c.publishes)))),
        h("div", {},
          keepers.flatMap((k) => [sub("assumes", `kept by ${nameOf(k)}`), ...c.assumes.filter((a) => a.on === k).map((a) => clause(a.text, "a"))]),
          sub("guarantees"), c.guarantees.map((g) => clause(g, "g")))),
    ];
  }

  function slotPanel() {
    return [
      head(slot.name, slot.role),
      rows(row("observation", slot.observation.join(", ")), row("publishes", ...lines(slot.publishes)), row("form", slot.form)),
      obligationList(),
    ];
  }

  function systemPanel() {
    return [
      head(d.system.name),
      sub("assumes"),
      h("div", { class: "cb-stack-explorer-cols" }, d.system.assumes.map((a) => clause(a, "a"))),
      h("div", { class: "cb-stack-explorer-truth" },
        sub("guarantees"), h("div", { class: "cb-stack-explorer-rhead" }, sub("reads the truth")),
        ...truths.flatMap((t) => [clause(t.text, "g"),
          h("div", { class: "cb-stack-explorer-read" }, clause(t.signal, "e"), h("div", { class: "cb-stack-explorer-via", text: `through ${nameOf(t.via)}` }))])),
    ];
  }

  // ------------------------------------------------------------------
  // drawing

  function draw() {
    const sys = view === "sys", obl = view === "obl", focus = sys ? null : sel;
    const dim = (el, on) => el.classList.toggle("cb-stack-explorer-dim", !on);
    for (const e of [...edges, ...stubs]) dim(e.el, sys ? e.to === slot.id && seenThrough.has(e.from) : !focus || e.from === focus || e.to === focus);
    for (const o of obligations) {
      o.el.classList.toggle("cb-stack-explorer-off", !obl);
      dim(o.el, !focus || focus === slot.id || focus === o.c.id);
    }
    for (const t of tags) t.classList.toggle("cb-stack-explorer-off", !sys);
    keyObl.classList.toggle("cb-stack-explorer-off", !obl);
    keyTruth.classList.toggle("cb-stack-explorer-off", !sys);
    for (const n of nodes) if (n.frame) {
      n.frame.setAttribute("stroke-width", n.id === focus ? n.base + 1 : n.base);
      n.g.setAttribute("aria-pressed", String(n.id === focus));
    }

    panel.replaceChildren(...(sys ? systemPanel() : sel === slot.id ? slotPanel() : sel ? partPanel(byId.get(sel)) : obl ? [obligationList()] : overview()).flat());
    oblBtn.setAttribute("aria-pressed", String(obl));
    sysBtn.setAttribute("aria-pressed", String(sys));

    const flow = `Data flow of the stack: the sensors ${d.sensors.map((x) => x.name).join(" and ")} feed ${d.constituents.map((c) => c.name).join(", ")} and the open slot ${slot.name}.`;
    const more = obl ? ` Arrows back to ${slot.name}: ${obligations.length} assumptions of ${groups.map((g) => `${g.c.name} (${g.items.length})`).join(", ")} on its command.`
      : sys ? ` The system requirement reads ${truths.map((t) => `${t.signal} through ${nameOf(t.via)}`).join(", ")}.` : "";
    svg.setAttribute("aria-label", flow + more);
  }

  draw();
}
