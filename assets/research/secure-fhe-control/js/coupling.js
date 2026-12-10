// The plant and the cryptosystem on their three clocks: the control cycle, the
// refresh interval and the life of a key. On each clock one quantity of the
// plant fixes one of the cryptosystem (arrow to the right) and the other way
// round (arrow to the left). The small plots are recorded: the first two rows
// from the encrypted satellite mission, the third from the escort of 196 agents.

import { h, s, uid, lin, logScale, path, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

const W = 190, H = 74, T = 6, B = 60;

export function mount(root) {
  Promise.all([load("mission.json", import.meta.url), load("escort.json", import.meta.url)])
    .then(([m, e]) => build(root, m, e))
    .catch((err) => {
      console.error(err);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

const line = (d, cls, extra) => s("path", { d, class: `rx-none ${cls}`, "stroke-width": 1.8, "stroke-linejoin": "round", ...extra });
const dashed = { "stroke-dasharray": "4 3", "stroke-width": 1.3 };
const label = (x, y, text, anchor = "start") => s("text", { x, y, class: "rx-mute rx-small", "text-anchor": anchor, text });

function plot(title, span, aria, ...marks) {
  return h("div", { class: "fc-cp-plot" }, h("p", { text: title }),
    s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": aria },
      s("line", { x1: 0, x2: W, y1: B, y2: B, class: "rx-s-line", "stroke-width": 1 }), ...marks, label(W, H - 3, span, "end")));
}

function arrow(right, tex, words) {
  const id = uid("fc-cp"), side = right ? "fc-p" : "fc-c", line = right ? "fc-s-p" : "fc-s-c";
  return h("div", {}, math(tex), h("span", { text: words }),
    s("svg", { viewBox: "0 0 220 9", "aria-hidden": "true" },
      s("marker", { id, viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, markerUnits: "userSpaceOnUse", orient: "auto" }, s("path", { d: "M0 0L8 4L0 8z", class: side })),
      s("line", { x1: right ? 6 : 214, x2: right ? 214 : 6, y1: 4.5, y2: 4.5, class: line, "stroke-width": 1.8, "marker-end": `url(#${id})` })));
}

function build(root, m, e) {
  const { M, K } = m, orbit = (2 * Math.PI) / m.omega / m.h;

  // the formation errors of the sixteen satellites over the first orbit
  const n = Math.round(orbit), x1 = lin(0, n, 0, W), y1 = logScale(0.5, 400, B, T);
  const errors = Array.from({ length: M }, (_, i) => line(path(Array.from({ length: n + 1 }, (_, k) => [x1(k), Math.min(B, y1(Math.max(0.5, m.err[k * M + i])))])), "fc-s-p", { "stroke-width": 1, opacity: 0.6 }));

  // the retained ciphertext: one interval in detail, then ten of them
  const left = (k) => m.levels - m.spent[k - 1], back = 18;
  function levels(k0, k1) {
    const x = lin(k0, k1, 0, W), y = lin(0, 18, B, T), down = [], up = [];
    for (let k = k0; k < k1; k++) {
      const a = x(k), b = x(k + 1), l = left(k);
      if (k > k0) down.push(`M${a} ${y(m.refreshed[k - 2] ? back : left(k - 1))}V${y(l)}`);
      if (m.refreshed[k - 1]) { down.push(`M${a} ${y(l)}H${a + (b - a) / 4}`); up.push(`M${a + (b - a) / 4} ${y(l)}L${b} ${y(back)}`); } else down.push(`M${a} ${y(l)}H${b}`);
    }
    return [line(down.join(""), "fc-s-c"), line(up.join(""), "fc-s-r", { "stroke-width": 2.2 })];
  }
  const first = m.refreshed.indexOf(1) + 2; // the cycle after the first refresh

  // the largest deviation from the exact loop over the whole mission
  const x2 = lin(0, K, 0, W), y2 = lin(0, 2.1, B, T);
  const dev = Array.from({ length: K }, (_, k) => [x2(k + 1), y2(Math.max(...m.dev.slice((k + 1) * M, (k + 2) * M)))]);

  // the escort over one lap: formation error under its specification, and the key's budget over a day
  const x3 = lin(0, e.honest.fleet.length, 0, W), y3 = lin(0, 0.18, B, T);
  let c = 0;
  const spec = e.segments.map((g) => { const a = c; c += g.n; return `${a ? "L" : "M"}${x3(a / 100)} ${y3(g.spec)}L${x3(c / 100)} ${y3(g.spec)}`; }).join("");
  const body = e.honest.main.map((v, j) => [x3(j + 0.5), y3(v ?? e.honest.fleet[j])]);
  const g = e.graphs.torus, rekey = new Set(g.rekeys), day = e.lap * e.laps, x4 = lin(0, day, 0, W), y4 = lin(0, 1, T, B);
  const ledger = [], marks = [];
  let used = 0;
  for (let k = 1; k <= day; k += e.every) {
    if (rekey.has(k)) { ledger.push([x4(k), y4(used)]); marks.push(x4(k)); used = 0; }
    if ((k - 1) % (e.every * 12) === 0 || rekey.has(k)) ledger.push([x4(k), y4(used)]);
    used += g.wear[(((k - 1) % e.lap) / e.every) | 0] * e.every;
  }

  const clock = (o, text) => h("p", { class: "fc-cp-clock", style: `--o:${o}`, text });
  const row = (o, a, mid, b) => [[a, o], [mid, o + 1], [b, o]].map(([el, v]) => (el.style.setProperty("--o", v), el));
  root.append(h("div", { class: "fc-cp" },
    h("p", { class: "fc-cp-side", style: "--k: var(--fc-p)", text: "Networked plant" }),
    h("span", { class: "fc-cp-head-gap" }),
    h("p", { class: "fc-cp-side", style: "--k: var(--fc-c)", text: "Cryptosystem" }),

    clock(1, "Every control cycle"),
    ...row(2,
      plot("formation errors contract", "one orbit", "Formation errors of sixteen satellites falling from hundreds of metres to a few metres over the first orbit.", ...errors),
      h("div", { class: "fc-cp-mid" },
        arrow(true, "d_{\\mathrm{ret}}=2\\lceil\\log_2(d_f+1)\\rceil+1", "the dynamics set the levels spent"),
        arrow(false, "u_i+\\varepsilon_i+\\zeta_i", "commands return with noise")),
      plot("levels are spent", "three cycles", "Levels left in the retained ciphertext stepping down by five each cycle, then a refresh.", ...levels(first, first + 3))),

    clock(4, "Every refresh"),
    ...row(5,
      plot("deviation stays in its tube", "six orbits", "Largest deviation from the exact loop over the mission, below the dashed certified envelope.",
        line(path(m.envelope.map((v, j) => [x2(j + 1), y2(v)])), "rx-s-ink", dashed), line(path(dev), "fc-s-p", { "stroke-width": 1.4 })),
      h("div", { class: "fc-cp-mid" },
        arrow(true, "T\\ge T_{\\min}(\\rho_{\\mathrm{tol}},\\gamma,\\eta^{\\ast})", "tolerance and contraction set the interval"),
        arrow(false, "h\\ge(1+\\mu)\\,(t_T+t_{\\mathrm{ref}})", "the refresh time sets the period")),
      plot("levels are restored", "ten refreshes", "The levels as a sawtooth over ten refresh intervals.", ...levels(first, first + 30))),

    clock(7, "Every key"),
    ...row(8,
      plot("formation holds its specification", "one lap, 30 min", "Formation error of 196 agents over one lap, following the dashed specification.",
        line(spec, "rx-s-ink", dashed), line(path(body), "fc-s-p", { "stroke-width": 1.4 })),
      h("div", { class: "fc-cp-mid" },
        arrow(true, "\\sigma\\le\\sigma_{\\max}(\\rho_{\\mathrm{spec}},\\lVert H\\rVert_2)", "the graph's response caps the flooding"),
        arrow(false, "\\sigma^2\\ge c_f\\,2^{\\nu}B^2\\,Q", "a key's lifetime asks for flooding")),
      plot("decryption budget runs down", "one day, 26 new keys", "The decryption budget of a key running down and reset by each of the 26 new keys of a day.", line(path(ledger), "fc-s-k", { "stroke-width": 1.5 })))));
}
