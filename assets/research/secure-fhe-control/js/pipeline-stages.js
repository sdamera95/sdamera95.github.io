// One control cycle, stage by stage: the standard computation with the step the
// scheme lacks, what the coordinator computes on ciphertexts instead, and its
// cost for sixteen satellites on the ring graph.

import { h } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

// Levels, products and rotations: co-design paper, table of the stage quantities.
const STAGES = [
  { name: "Prediction", clear: "\\ddot{q}=-\\mu\\,r/\\lVert r\\rVert^3+\\cdots", lacks: "division and square root",
    enc: "\\Phi_h\\big([\\![\\hat{x}]\\!],[\\![u]\\!]\\big)", how: "dynamics as a polynomial of degree 2, evaluated as a product tree", levels: 4, cost: "25 products, 14 rotations" },
  { name: "Update", clear: "P C^{\\top}\\big(C P C^{\\top}+V\\big)^{-1}", lacks: "matrix inverse in every cycle",
    enc: "(I-K_eC)[\\![\\hat{x}^-]\\!]\\oplus K_e[\\![y]\\!]", how: "steady-state gain, computed by the agents and uploaded encrypted", levels: 1, cost: "12 products, 10 rotations" },
  { name: "Coordination", clear: "\\textstyle\\sum_{j\\in\\mathcal{N}_i}\\varphi(e_j-e_i)", lacks: "access to agent j by its index",
    enc: "\\varphi\\big(\\mathrm{rot}_s[\\![e]\\!]\\ominus[\\![e]\\!]\\big)", how: "one rotation aligns every agent with a neighbour; φ is a polynomial", levels: 2, cost: "15 products, 14 rotations" },
  { name: "Release", clear: "u\\mapsto u_i", lacks: "access to agent i by its index",
    enc: "\\iota_i\\odot[\\![u]\\!]", how: "a mask leaves agent i its own command", levels: 1, cost: "16 plaintext products" },
  { name: "Next cycle", clear: "\\hat{x}(k)\\to\\hat{x}(k+1)", lacks: "a product chain that grows every cycle",
    enc: "\\mathrm{refresh}\\,[\\![\\hat{x}-r]\\!]", how: "one retained ciphertext, refreshed every third cycle", levels: 0, cost: "returns 18 levels in 44 s" },
];

export function mount(root) {
  root.append(h("div", { class: "fc-ps" },
    h("div", { class: "fc-ps-row" }, ["Stage", "Standard computation", "On ciphertexts", "Levels spent"].map((t) => h("div", { class: "fc-ps-head", text: t }))),
    STAGES.map((g) => h("div", { class: "fc-ps-row" },
      h("div", { class: "fc-ps-stage", text: g.name }),
      h("div", { class: "fc-ps-clear" }, math(g.clear), h("span", { class: "fc-ps-lacks", text: g.lacks })),
      h("div", { class: "fc-ps-enc" }, math(g.enc), h("span", { text: g.how })),
      h("div", { class: "fc-ps-cost" },
        h("div", { class: "fc-ps-levels", role: "img", "aria-label": g.levels ? `${g.levels} levels` : "levels restored" }, g.levels ? Array.from({ length: g.levels }, () => h("span")) : h("span", { class: "fc-ps-back" })),
        h("span", { text: g.cost }))))),
  h("p", { class: "rx-account", text: "A command takes 8 levels from the estimate it starts from, and a cycle takes 52 products of ciphertexts and 38 rotations." }));
}
