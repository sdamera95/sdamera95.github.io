// The re-keying game on 196 agents as a leader-follower game: the operator
// commits a stance (a flood level), the adversary reads it and takes the
// posture (a spoof size) with its largest payoff U_A = X − c_det P, and the
// operator bears the cost J_D = c_key (K + P) + w_ex X of that answer. The
// equilibrium is the stance whose answer costs the least.
// All payoffs are in cm² of formation excess a day, as in the re-keying
// paper's payoff figure: a key is priced at 10 cm², an alarm costs the
// adversary 40 cm².

import { h, load } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";
import { graphIcon } from "./key-lifetime.js";

const REGIMES = ["the scan alone deters", "a lower flood deters", "no flood deters"];
const most = (cells, f) => cells.reduce((a, b) => (f(b) > f(a) ? b : a));
const num = (v, d = 2) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const area = (v) => num(v < 1000 ? v : 10 * Math.round(v / 10), 0);

// Solves one graph's game from its sixteen cells.
export function solve(cells) {
  const rows = [0, 1, 2, 3].map((r) => cells.filter((c) => c.row === r).sort((a, b) => a.col - b.col));
  const answers = rows.map((row) => most(row, (c) => c.apt));
  const eq = most(answers, (c) => c.op).row;
  const regime = answers[0].col === 0 ? 0 : answers.some((c) => c.col === 0) ? 1 : 2;
  return { rows, answers, eq, regime };
}

export async function mount(root) {
  const data = await load("payoff.json", import.meta.url);
  const games = Object.fromEntries(Object.entries(data.graphs).map(([g, cells]) => [g, solve(cells)]));
  let graph = "torus", stance = games.torus.eq;

  const buttons = Object.fromEntries(Object.keys(games).map((g) => [g,
    h("button", { class: "rx-btn", type: "button", onclick: () => { graph = g; stance = games[g].eq; draw(); } }, graphIcon(g), g)]));
  const selector = h("div", { class: "fc-payoff-game-graphs", role: "group", "aria-label": "Coordination graph" },
    REGIMES.map((name, r) => h("div", { class: "fc-payoff-game-regime" },
      h("span", { text: name }),
      h("div", {}, Object.keys(games).filter((g) => games[g].regime === r).map((g) => buttons[g])))));

  const lines = data.stances.map((name, r) => {
    const commit = () => { stance = r; draw(); };
    const button = h("button", { class: "rx-btn fc-payoff-game-stance", type: "button", "aria-label": `${name}, flood ${num(data.floods[r])} of the tolerable flood` },
      h("b", {}, h("span", { text: name }), h("span", { text: num(data.floods[r]) })),
      h("span", { class: "fc-payoff-game-flood", style: `width: ${100 * data.floods[r]}%` }));
    const cells = data.postures.map(() => h("div", { role: "cell" }));
    const cost = h("div", { class: "fc-payoff-game-cost", role: "cell" });
    const row = h("div", { class: "fc-payoff-game-row", role: "row", "data-stance": r, onclick: commit }, h("div", { role: "rowheader", style: "display: grid" }, button), cells, cost);
    return { row, button, cells, cost };
  });

  const account = h("p", { class: "rx-account", "aria-live": "polite" });
  const table = h("div", { role: "table", "aria-label": "Adversary's payoff and operator's cost, cm² a day" },
    h("div", { class: "fc-payoff-game-row fc-payoff-game-head", role: "row" },
      h("div", { role: "columnheader", class: "fc-payoff-game-h-flood" }, "flood ", math("\\sigma/\\sigma_{\\max}")),
      h("div", { class: "fc-payoff-game-h-payoff", "aria-hidden": "true" }, "adversary's payoff ", math("U_A"), " in cm² a day, by spoof size ", math("\\lambda")),
      data.postures.map((p, c) => h("div", { role: "columnheader", class: "fc-payoff-game-h-posture" }, h("span", { text: p }), ` ${data.sizes[c]}`)),
      h("div", { role: "columnheader", class: "fc-payoff-game-h-cost" },
        h("div", {}, "operator's cost ", math("J_D")),
        h("div", {}, h("i", { class: "fc-payoff-game-keys" }), "keys", h("i", { class: "fc-payoff-game-excess" }), "excess"))),
    lines.map((l) => l.row));

  root.append(
    h("p", { class: "rx-lede", text: "The operator commits a flood. The adversary answers with its best payoff, outlined." }),
    selector, table, account);

  function sentence({ answers }) {
    const a = answers[stance], lax = answers[0];
    const who = `On the ${{ "hub-and-spoke": "hub", complete: "complete graph" }[graph] || graph}, ${data.stances[stance]}`;
    if (a.col === 0) return `${who} keeps the adversary dormant for ${num(a.keys)} keys a day${stance ? `, against ${num(lax.keys)} at Lax` : ""}.`;
    if (!stance) return `${who} lets a ${data.postures[a.col].toLowerCase()} spoof add ${area(a.excess)} cm² of excess a day, at ${num(a.keys)} keys.`;
    return `${who} cuts the spoof's excess from ${area(lax.excess)} to ${area(a.excess)} cm² a day for ${num(a.keys - lax.keys, 1)} more keys.`;
  }

  function draw() {
    const game = games[graph], top = Math.max(...game.answers.map((a) => -a.op));
    for (const g in buttons) buttons[g].setAttribute("aria-pressed", String(g === graph));
    lines.forEach((l, r) => {
      const a = game.answers[r];
      l.row.classList.toggle("fc-payoff-game-on", r === stance);
      l.button.setAttribute("aria-pressed", String(r === stance));
      l.cells.forEach((el, c) => {
        const cell = game.rows[r][c];
        el.className = `fc-payoff-game-cell fc-payoff-game-${cell.outcome}${cell === a ? " fc-payoff-game-answer" : ""}`;
        el.replaceChildren(h("span", { text: num(cell.apt, cell.apt < 1000 ? 1 : 0) }), h("small", { text: cell.outcome }));
      });
      // the cost of the adversary's answer, split into its keys and its excess
      const part = (cls, v) => v > 0 && h("i", { class: `fc-payoff-game-${cls}`, style: `width: ${(100 * v) / top}%` });
      l.cost.replaceChildren(
        h("div", { class: "fc-payoff-game-bar" }, part("keys", -a.op - a.excess), part("excess", a.excess)),
        h("div", {}, h("b", { text: num(-a.op, 1) }), r === game.eq && h("span", { class: "fc-payoff-game-eq", text: "equilibrium" })));
    });
    account.textContent = sentence(game);
  }

  draw();
}
