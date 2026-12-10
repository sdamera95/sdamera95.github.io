// The three operations of CKKS on encrypted vectors, run here on ciphertexts of
// a small ring, beside what each costs at the mission's 128-bit setting.

import { h, fmt } from "../../common/js/base.js";
import { math, setMath } from "../../common/js/math.js";
import { scheme } from "./ckks.js";

// Milliseconds on a fresh ciphertext at ring dimension 131,072 and 39 levels, and the
// two-iteration refresh: co-design paper, table of the measured operation times.
const REFRESH = 43800;
const OPS = [
  { name: "addition", tex: "[\\![a]\\!]\\oplus[\\![b]\\!]", clear: "a+b", levels: "no level", ms: 79, run: (c, a, b) => c.sum(a, b) },
  { name: "product", tex: "[\\![a]\\!]\\otimes[\\![b]\\!]", clear: "a\\odot b", levels: "1 level", ms: 466, run: (c, a, b) => c.product(a, b) },
  { name: "rotation", tex: "\\mathrm{rot}_1[\\![a]\\!]", clear: "\\mathrm{rot}_1\\,a", levels: "no level", ms: 518, run: (c, a) => c.rotate(a, 1) },
];
const EXACT = [(a, b) => a.map((v, i) => v + b[i]), (a, b) => a.map((v, i) => v * b[i]), (a) => a.map((_, i) => a[(i + 1) % a.length])];
const START = [[1.2, -0.5, 2, 0.8, -1.5, 0.3, 1.7, -0.9], [0.5, 2, -1, 1.5, 0.4, -2, 1, 0.6]];

export function mount(root) {
  const ckks = scheme({ N: 16, levels: 1 });
  let [a, b] = START, ca, cb, op = 1;

  const values = () => h("div", { class: "fc-op-vals" }, a.map(() => h("span")));
  const cells = (what) => h("canvas", { role: "img", "aria-label": `Coefficients of the ciphertext of ${what}, uniformly random` });
  const row = (label, el) => h("div", { class: "fc-op-row" }, label, el);
  const va = values(), vb = values(), vc = values(), pa = cells("a"), pb = cells("b"), pc = cells("the result");
  const opTex = math(OPS[op].tex), outTex = math(OPS[op].clear), account = h("p", { class: "rx-account" });

  const price = (name, levels, ms, colour) => [
    h("span", { text: name }), h("span", { class: "fc-op-dim", text: `${levels}, ${ms < 1000 ? `${ms} ms` : `${fmt(ms / 1000, 1)} s`}` }),
    h("span", { class: "fc-op-bar", style: `--k: var(${colour})` }, h("span", { style: `width: ${(100 * ms) / REFRESH}%` }))];
  const buttons = OPS.map((o, i) => h("button", { class: "rx-btn", type: "button", onclick: () => { op = i; draw(); } }, price(o.name, o.levels, o.ms, "--fc-c")));

  root.append(
    h("div", { class: "fc-op" },
      h("div", {},
        h("p", { class: "fc-op-who", text: "Agents: encrypt" }),
        row(math("a"), va), row(math("b"), vb),
        h("div", { class: "fc-op-cloud" },
          h("p", { class: "fc-op-who", text: "Cloud: computes without the key" }),
          row(math("[\\![a]\\!]"), pa), row(math("[\\![b]\\!]"), pb), row(opTex, pc)),
        h("p", { class: "fc-op-who", text: "Agents: decrypt" }),
        row(outTex, vc)),
      h("div", {},
        h("p", { class: "fc-op-who", text: "Cost of one operation at 128-bit security" }),
        h("div", { class: "fc-op-price" }, buttons,
          h("div", { class: "fc-op-fixed" }, price("refresh", "restores levels", REFRESH, "--fc-r")),
          h("div", { class: "fc-op-fixed" }, h("span", { text: "comparison, division, root, branch on data" }), h("span", { class: "fc-op-dim", text: "unavailable" }))),
        h("div", { class: "rx-controls" }, h("button", { class: "rx-btn", type: "button", text: "New values", onclick: () => { a = random(); b = random(); encrypt(); draw(); } })))),
    account);

  const random = () => a.map(() => Math.round(40 * Math.random() - 20) / 10);
  function encrypt() { ca = ckks.encrypt(a); cb = ckks.encrypt(b); }

  function paint(canvas, ct) {
    const r = devicePixelRatio || 1, w = canvas.clientWidth, t = canvas.clientHeight, g = canvas.getContext("2d"), p = ckks.picture(ct);
    canvas.width = w * r;
    canvas.height = t * r;
    g.scale(r, r);
    g.fillStyle = getComputedStyle(root).getPropertyValue("--fc-c").trim();
    p.forEach((v, j) => { g.globalAlpha = 0.06 + 0.94 * v; g.fillRect((j * w) / p.length, 0, w / p.length - 1, t); });
  }

  function draw() {
    const ct = OPS[op].run(ckks, ca, cb), got = ckks.decrypt(ct), exact = EXACT[op](a, b);
    const put = (el, v, d) => [...el.children].forEach((c, i) => { c.textContent = d === 2 ? fmt(v[i], d).replace(/\.?0+$/, "") : fmt(v[i], d); });
    put(va, a, 1);
    put(vb, b, 1);
    put(vc, got, op === 1 ? 2 : 1);
    // the entry that a rotation moves from the first place to the last
    va.children[0].classList.toggle("fc-op-first", op === 2);
    vc.children[7].classList.toggle("fc-op-first", op === 2);
    [[pa, ca], [pb, cb], [pc, ct]].forEach(([el, c]) => paint(el, c));
    setMath(opTex, OPS[op].tex);
    setMath(outTex, OPS[op].clear);
    buttons.forEach((el, i) => el.setAttribute("aria-pressed", i === op));
    const e = Math.max(...got.map((v, i) => Math.abs(v - exact[i]))), x = Math.floor(Math.log10(e));
    account.replaceChildren(`The ${OPS[op].name} decrypts to the exact result within `, math(`${fmt(e / 10 ** x, 1)}\\times10^{${x}}`), ".");
  }
  encrypt();
  draw();
  new ResizeObserver(draw).observe(pa);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}
