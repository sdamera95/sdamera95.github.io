// A trade study written in the model and the design loop that fills it in
// (Robot architecture as analysis, the definition of the population-valued
// trade study and the design-space-exploration algorithm). The analysis case
// is drawn as a block of three parts, each labelled with its own line of the
// analysis library's definition; the five steps of the algorithm run beside
// it on the two runtimes, and their results return to the model as annotations.

import { h, s, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";
import { listing } from "./listing.js";

// The algorithm's steps, each with its runtime and the parts of the case it
// works on. The algorithm names the runtime of the triage, the inner loop and
// the confirmation; the outer loop evaluates each candidate by an inner solve,
// so it runs on the inner loop's. The engine reads the design space and the
// objectives from the case: the triage works on the alternatives' variables,
// the two loops on the alternatives and the objective, the last two steps on
// the result. The triage, the decision layer and the confirmation write back.
const STEPS = [
  { name: "variable triage", runtime: "differentiable", on: ["subject"], writes: true,
    says: "Variable triage screens every design variable on the differentiable rollout and writes the sensitivity ranking back as documentation." },
  { name: "inner continuous loop", runtime: "differentiable", on: ["subject", "objective"], writes: false,
    says: "The inner continuous loop optimizes the continuous design variables by gradient through the differentiable rollout." },
  { name: "outer mixed loop", runtime: "differentiable", on: ["subject", "objective"], writes: false,
    says: "The outer mixed loop searches the discrete axes, and each candidate it evaluates is an inner solve on the differentiable rollout." },
  { name: "decision layer", runtime: null, on: ["result"], writes: true,
    says: "The decision layer aggregates the Pareto set with a multi-attribute value function and reports the set and a scalarized winner." },
  { name: "confirmation", runtime: "reference", on: ["result"], writes: true,
    says: "Confirmation sends the leading candidates to the reference rollout on the same scenario draws, and the confirmations return as annotations." },
];
const WHOLE = "A staged search reads the analysis case, runs across two runtimes and writes its results back to the model as annotations.";

const PARTS = [
  { key: "subject", label: "what is analysed", holds: "the alternatives" },
  { key: "objective", label: "what must hold", holds: "the Pareto objective" },
  { key: "result", label: "what comes back", holds: "the Pareto set" },
];
const RUNTIMES = {
  differentiable: { title: "differentiable rollout", y: 6, h: 116, line: "mb-s-a", lit: "mb-a-tint" },
  reference: { title: "reference rollout", y: 160, h: 48, line: "rx-s-ink", lit: "mb-shade-strong" },
};
const W = 560, H = 236;
const CASE = { x: 6, y: 6, w: 292, h: 224 }, ROW = { x: 14, y: 32, w: 276, h: 52, gap: 6 };
const RUN = { x: 366, w: 188 }, NODE = { x: 384, r: 9, y: [46, 72, 98, 142, 190] };
const BACK = 219; // the height at which the write-back enters the block

// a line with an arrowhead at its end
function arrow(d, [x, y], [dx, dy], cls, width) {
  const head = `M${x - 5 * dx - 3.4 * dy} ${y - 5 * dy + 3.4 * dx}L${x} ${y}L${x - 5 * dx + 3.4 * dy} ${y - 5 * dy - 3.4 * dx}`;
  return s("path", { d: `${d}${head}`, class: `rx-none ${cls}`, "stroke-width": width, "stroke-linejoin": "round" });
}

export async function mount(root) {
  const { case: study } = await load("pareto-study.json", import.meta.url);
  let step = -1;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  const rowY = (i) => ROW.y + i * (ROW.h + ROW.gap);
  // each part's own line of the definition lies over its row, at the drawing's coordinates
  const lines = PARTS.map((p, i) => {
    const c = listing(study[p.key].text, { label: `SysML v2 line of the analysis case: ${p.label}` });
    c.el.classList.add("mb-pareto-study-line");
    c.el.style.cssText = `left: ${(100 * (ROW.x + 10)) / W}%; top: ${(100 * (rowY(i) + 27)) / H}%; --mb-pareto-study-in: ${study[p.key].indent}`;
    return c.el;
  });

  const select = (k) => { step = step === k ? -1 : k; draw(); };
  const buttons = STEPS.map((st, k) => h("button", { class: "rx-btn mb-pareto-study-step", type: "button", text: k + 1, "aria-label": `Step ${k + 1}, ${st.name}`, onclick: () => select(k) }));
  const account = h("p", { class: "rx-account mb-pareto-study-account" });

  root.append(
    h("p", { class: "rx-lede", text: "The analysis case of a trade study and the design loop around it." }),
    h("div", { class: "mb-pareto-study-scroll" }, h("div", { class: "mb-pareto-study-draw" }, svg, lines)),
    h("p", { class: "mb-pareto-study-dominance" },
      "With smaller better, ", math("b"), " dominates ", math("a"), " when ", math("f_i(b)\\le f_i(a)"), " for every criterion ", math("i"),
      " and ", math("f_i(b)<f_i(a)"), " for some ", math("i"), "."),
    h("div", { class: "rx-controls mb-pareto-study-steps", role: "group", "aria-label": "Step of the design loop" },
      h("span", { class: "mb-pareto-study-pick", text: "Step of the design loop" }), buttons),
    account);

  function draw() {
    const st = STEPS[step];
    const text = (x, y, t, cls, anchor = "start") => s("text", { x, y, "text-anchor": anchor, class: cls, text: t });
    svg.replaceChildren(
      s("rect", { x: CASE.x, y: CASE.y, width: CASE.w, height: CASE.h, rx: 6, class: "rx-surface rx-s-ink", "stroke-width": 1.2 }),
      text(CASE.x + 10, CASE.y + 17, "analysis case, in the model", "rx-ink rx-head"));

    PARTS.forEach((p, i) => {
      const lit = !st || st.on.includes(p.key), y = rowY(i);
      svg.append(
        s("rect", { x: ROW.x, y, width: ROW.w, height: ROW.h, rx: 4, class: lit ? "mb-a-tint mb-s-a" : "rx-none rx-s-line", "stroke-width": lit ? 1.4 : 1 }),
        s("text", { x: ROW.x + 10, y: y + 18, class: "rx-label" },
          s("tspan", { class: "rx-ink", "font-weight": 600, text: p.label }), s("tspan", { class: "rx-mute", text: `: ${p.holds}` })));
      lines[i].classList.toggle("mb-code-dim", !lit);
    });

    for (const [key, r] of Object.entries(RUNTIMES)) {
      const lit = st?.runtime === key;
      svg.append(
        s("rect", { x: RUN.x, y: r.y, width: RUN.w, height: r.h, rx: 6, class: `${lit ? r.lit : "rx-none"} ${r.line}`, "stroke-width": lit ? 1.8 : 1.1 }),
        text(RUN.x + RUN.w - 9, r.y + 17, r.title, "rx-ink rx-label", "end"));
    }

    // the path: out of the case, down the five steps, and back to the model
    const { x, r, y } = NODE;
    svg.append(
      arrow(`M${CASE.x + CASE.w} ${y[0]}H${x - r - 1}`, [x - r - 1, y[0]], [1, 0], "rx-s-ink", 1.3),
      text((CASE.x + CASE.w + x - r) / 2, y[0] - 5, "reads", "rx-mute rx-small", "middle"));
    for (let k = 0; k < 4; k++) svg.append(arrow(`M${x} ${y[k] + r}V${y[k + 1] - r - 1}`, [x, y[k + 1] - r - 1], [0, 1], "rx-s-ink", 1.3));
    const writes = !st || st.writes;
    svg.append(
      arrow(`M${x} ${y[4] + r}V${BACK}H${CASE.x + CASE.w + 1}`, [CASE.x + CASE.w + 1, BACK], [-1, 0], writes ? "rx-s-ink" : "rx-s-line", st?.writes ? 2.2 : 1.3),
      text(CASE.x + CASE.w + 34, BACK - 5, "annotations", `${writes ? "rx-ink" : "rx-mute"} rx-small`, "middle"));

    STEPS.forEach((one, k) => {
      const on = k === step;
      svg.append(s("g", { class: "mb-pareto-study-node", onclick: () => select(k) },
        s("circle", { cx: x, cy: y[k], r, class: on ? "rx-ink rx-s-ink" : "rx-surface rx-s-ink", "stroke-width": 1.3 }),
        text(x, y[k] + 3.8, k + 1, `${on ? "rx-surface" : "rx-ink"} rx-label`, "middle"),
        s("text", { x: x + r + 6, y: y[k] + 3.8, class: "rx-ink rx-label", "font-weight": on ? 600 : null, text: one.name })));
    });

    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === step)));
    account.textContent = st ? st.says : WHOLE;
    svg.setAttribute("aria-label", "The analysis case as a block of three parts: what is analysed, what must hold and what comes back. "
      + "Beside it, the five steps of the design loop: three on the differentiable rollout, the decision layer, and the confirmation on the reference rollout. "
      + `An arrow returns annotations to the model.${st ? ` Selected: step ${step + 1}, ${st.name}.` : ""}`);
  }

  draw();
}
