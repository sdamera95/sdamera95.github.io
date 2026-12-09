// One recorded delegation of the warehouse robot's controller under the
// dispatched requirement (paper 1, Sections 5 and 6.4), replayed round by
// round: what the design agent returned in each round and what the unit
// harness sent back. The rounds, notes, verdicts and counterexamples are
// replayed as recorded, with the formulas as the work order quoted them.

import { h, s, load, loop, playButton } from "../../common/js/base.js";
import { atom, and, until, margin } from "./kernel.js";
import { temporal } from "./study.js";
import { texParts, math, setMath, symbol } from "./tex.js";

const OUTCOME = { not_admitted: "refused", not_tested: "repeat, not run", decline: "declined", admitted: "admitted" };

const num = (x) => String(Number(x.toFixed(4)));

const SY = 8, CY = 12, CW = 22, CH = 17, CP = 25, GAP = 14;
const H = 41;

const cross = () => s("svg", { class: "cb-orchestration-x", viewBox: "0 0 10 10", width: 10, height: 10, role: "img", "aria-label": "fails" },
  s("path", { d: "M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5", class: "cb-s-x" }));

// a cell's outcome mark, centred at (x, y)
function mark(outcome, x, y) {
  if (outcome === "not_admitted") return s("path", { d: `M${x - 4.5} ${y - 4.5}l9 9m0 -9l-9 9`, class: "cb-s-x" });
  if (outcome === "not_tested") return s("circle", { cx: x, cy: y, r: 1.9, class: "rx-ink" });
  if (outcome === "decline") return s("path", { d: `M${x - 5} ${y}h10`, class: "rx-s-ink", "stroke-width": 1.6 });
  return null;
}

export async function mount(root) {
  const [data, study, gloss] = await Promise.all(["delegation.json", "study.json", "glossary.json"].map((f) => load(f, import.meta.url)));
  const R = data.rounds;
  const W = data.work_order;
  const forms = [...new Set(R.map((r) => r.form))];
  const last = R.length - 1;

  let cur = 0, order = false;

  const svg = s("svg", { class: "cb-orchestration-svg", viewBox: `0 0 560 ${H}`, role: "img", style: "--rx-minw: 540px" });
  const readout = h("div", { class: "rx-readout cb-orchestration-say" });
  const detail = h("div", { class: "cb-orchestration-detail" });

  const ctl = loop(root, advance, 3000);
  ctl.set(false);
  const play = playButton(ctl, "the delegation");
  play.addEventListener("click", () => {
    if (!ctl.playing || cur !== last) return;
    cur = 0;
    draw();
  });
  const halt = () => { if (ctl.playing) play.click(); };
  const go = (i) => { halt(); cur = i; order = false; draw(); };
  const prev = h("button", { class: "rx-btn", type: "button", text: "Previous", "aria-label": "Previous round", onclick: () => go(Math.max(0, cur - 1)) });
  const next = h("button", { class: "rx-btn", type: "button", text: "Next", "aria-label": "Next round", onclick: () => go(Math.min(last, cur + 1)) });
  const orderBtn = h("button", { class: "rx-btn", type: "button", text: "Work order", "aria-pressed": "false", onclick: () => { order = !order; draw(); } });

  root.append(svg, h("div", { class: "rx-controls" }, prev, next, play, orderBtn), readout, detail);

  // Play steps through the rounds and stops on the admitted round.
  function advance() {
    if (cur < last) { cur++; draw(); }
    if (cur === last) halt();
  }

  // ------------------------------------------------------------------
  // the strip of rounds

  function strip() {
    let x = 0, i = 0;
    for (const form of forms) {
      const rs = R.filter((r) => r.form === form);
      svg.append(s("text", { x, y: SY, class: "rx-mute rx-small", text: form }));
      for (const r of rs) {
        const j = i, cx = x + CW / 2, cy = CY + CH / 2;
        const g = s("g", { class: "cb-orchestration-cell" },
          s("rect", { x, y: CY, width: CW, height: CH, rx: 3, class: `${r.outcome === "admitted" ? "cb-q" : "rx-surface"} rx-s-line`, "stroke-width": 1 }),
          mark(r.outcome, cx, cy),
          j === cur ? s("rect", { x: x - 2, y: CY - 2, width: CW + 4, height: CH + 4, rx: 4, class: "rx-none rx-s-accent", "stroke-width": 1.6 }) : null,
          s("text", { x: cx, y: CY + CH + 10.5, "text-anchor": "middle", class: `${j === cur ? "rx-ink" : "rx-mute"} rx-small`, text: String(r.round) }));
        g.addEventListener("click", () => go(j));
        svg.append(g);
        x += CP;
        i++;
      }
      x += GAP - (CP - CW);
    }
    const key = (kx, ky, el, text) => svg.append(el, s("text", { x: kx + 13, y: ky + 3.3, class: "rx-mute rx-small", text }));
    const k1 = CY + 8, k2 = CY + 22;
    key(382, k1, mark("not_admitted", 386, k1), OUTCOME.not_admitted);
    key(382, k2, mark("decline", 386, k2), OUTCOME.decline);
    key(450, k1, s("rect", { x: 450, y: k1 - 4.5, width: 8, height: 9, rx: 2, class: "cb-q" }), OUTCOME.admitted);
    key(450, k2, mark("not_tested", 454, k2), OUTCOME.not_tested);
  }

  // ------------------------------------------------------------------
  // the current round: its verdict, the model's note on a delivery the
  // harness ran, the harness's verdict per clause and the first counterexample

  const cap = (x) => x[0].toUpperCase() + x.slice(1);

  function sentence(r) {
    const n = R.filter((x) => x.form === r.form).length;
    const head = r.outcome === "admitted" ? cap(r.form) : `${cap(r.form)}, round ${r.round} of ${n}`;
    if (r.outcome === "not_admitted") return `${head}: refused by the unit harness.`;
    if (r.outcome === "not_tested") return `${head}: the same file as round ${r.identical_to_round}, not run again.`;
    if (r.outcome === "decline") return `${head}: the model returned no delivery.`;
    return `${head}: admitted on all ${r.scenarios} scenarios.`;
  }

  // The clauses as the work order stated them. Four are the kernel's
  // dispatched clauses as they stand; the margin clause was then read at the
  // tick, its person margin c_rep >= 0.74 + s_r + 1.5 age (the work order's
  // margin terms), so its clearance atom is rebuilt in that form with the
  // constants of the study's contracts. The counterexample is that atom's
  // margin on the recorded signals.
  const names = study.names;
  const horizon = Math.round(study.tables.dispatched_guarantee.find((c) => c.operator === "until").within_s / study.period_s) + 1;
  const opts = { ticks: horizon, dt: study.period_s, booleans: new Set(study.variables.filter((v) => v[1] === "boolean").map((v) => v[0])) };
  const pm = study.person_margin_m, va = study.thresholds.approach_speed_mps;
  const recorded = atom(names.map((n) => (n === "c_rep" ? 1 : n === "s_r" ? -1 : n === "age" ? -va : 0)), -pm);
  const clauseTree = (name) => {
    const e = temporal(study.tables.dispatched_guarantee.find((c) => c.name === name), horizon, study.period_s);
    if (name !== "margin_until_docked") return e;
    const reads = (a) => a.k === "atom" && a.w[names.indexOf("c_rep")] !== 0;
    return until(and(...e.l.t.map((a) => (reads(a) ? recorded : a))), e.r, e.lo, e.hi);
  };
  // paper 1, Table 2: the short names of the dispatched requirement's clauses
  const SHORT = { margin_until_docked: "margin until docked", speed: "speed", turn_in_view: "turn in view", turn_before_stop: "turn before stop", yaw_max: "yaw rate" };

  const note = h("div", { class: "cb-orchestration-note" }, h("span", { class: "cb-orchestration-who", text: "The model's note:" }), h("q", {}));
  const rows = W.guarantees.map((g) => {
    const result = h("span", { class: "cb-orchestration-result" });
    const el = h("div", { class: "cb-orchestration-row" },
      h("span", { class: "cb-orchestration-short", title: cap(gloss.clauses[g.name]), text: SHORT[g.name] }),
      math(texParts(clauseTree(g.name), names, opts)), result);
    return { g, el, result };
  });
  const table = h("div", { class: "cb-orchestration-rows", "aria-label": "Verdict of the harness per clause" }, rows.map((x) => x.el));
  const cxWords = h("span", { class: "cb-orchestration-who" });
  const cxMath = h("span", { class: "cb-math" });
  const cx = h("div", { class: "cb-orchestration-cx" }, cxWords, cxMath);
  const wo = h("div", { class: "cb-orchestration-wo" },
    h("div", {}, `The design agent receives one JSON object in ${W.parts.length} parts: `,
      h("span", { class: "cb-orchestration-name cb-orchestration-dim", text: W.parts.join(", ") }), "."),
    h("div", {}, h("span", { class: "cb-orchestration-who", text: "Its task:" }), h("q", { text: W.task })),
    h("div", {}, h("span", { class: "cb-orchestration-who", text: "It must return:" }), h("q", { text: W.response })));
  detail.append(note, table, cx, wo);

  function showRound(r) {
    const tested = r.failing != null;
    note.hidden = !(r.notes && tested);
    if (!note.hidden) note.lastChild.textContent = r.notes.split(/(?<=[.!?])\s+(?=[A-Z])/).slice(0, 2).join(" ");
    for (const { g, result } of rows) {
      const n = tested ? r.failing[g.name] : null;
      result.classList.toggle("cb-orchestration-dim", !tested);
      result.replaceChildren(...(!tested ? ["not run"] : n === 0 ? ["holds"] : [cross(), ` fails in ${n} of ${r.scenarios}`]));
    }
    cx.hidden = r.outcome !== "not_admitted";
    if (cx.hidden) return;
    const c = r.counterexamples[0], sc = c.scenario, sig = c.signals;
    const way = sc.approach_rad ? `, angled ${num(sc.approach_rad)} rad` : "";
    cxWords.textContent = `First counterexample, worker at ${num(sc.person_speed_mps)} m/s crossing at ${num(sc.crossing_x_m)} m${way}${sc.closer_report ? ", report pushed closer" : ""}:`;
    const row = names.map((n) => sig[n] ?? 0);
    const m = margin(recorded, row);
    const need = texParts(recorded, names, opts).at(-1);
    const at = String(Number(sig.elapsed.toFixed(1))), short = String(Number(m.toFixed(3)));
    setMath(cxMath, [`${symbol("elapsed")} = ${at}\\,\\mathrm{s}{:}`, `${symbol("c_rep")} - (${need})`, `= ${num(sig.c_rep)} - ${num(sig.c_rep - m)}`, `= ${short}\\,\\mathrm{m}`]);
  }

  function draw() {
    const r = R[cur];
    svg.replaceChildren();
    strip();
    readout.textContent = sentence(r);
    wo.hidden = !order;
    for (const el of [note, table, cx]) el.style.display = order ? "none" : "";
    showRound(r);
    orderBtn.setAttribute("aria-pressed", String(order));
    prev.disabled = cur === 0;
    next.disabled = cur === last;
    svg.setAttribute("aria-label", `The ${R.length} rounds of the delegation under the ${data.condition} by form: ${forms.map((f) => `${f}, ${R.filter((x) => x.form === f).map((x) => OUTCOME[x.outcome]).join(", ")}`).join("; ")}. Round ${r.round} of the ${r.form} is shown.`);
  }

  draw();
}
