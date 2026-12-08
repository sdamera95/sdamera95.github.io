// Shared helpers for the figures on the ternary logic page.
// No dependencies. Each figure module exports mount(root).

const SVGNS = "http://www.w3.org/2000/svg";

// ------------------------------------------------------------------
// elements

function fill(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid) el.append(kid);
  return el;
}

export const h = (tag, attrs, ...kids) => fill(document.createElement(tag), attrs, kids);
export const s = (tag, attrs, ...kids) => fill(document.createElementNS(SVGNS, tag), attrs, kids);

let count = 0;
export const uid = (p) => `${p}-${++count}`;

// ------------------------------------------------------------------
// trits: False = -1, Unknown = 0, True = +1

export const TRITS = [-1, 0, 1];
export const cls = (v) => (v > 0 ? "t" : v < 0 ? "f" : "u");
export const letter = (v) => (v > 0 ? "T" : v < 0 ? "F" : "U");
export const numeral = (v) => (v > 0 ? "+1" : v < 0 ? "−1" : "0");
export const word = (v) => (v > 0 ? "True" : v < 0 ? "False" : "Unknown");
export const roundTrit = (x) => Math.max(-1, Math.min(1, Math.round(x)));

// A square cell tinted by its truth value, with a letter or number inside.
export function cell(x, y, size, v, { label = letter, blank = false, r = 3 } = {}) {
  const g = s("g", {});
  g.append(
    s("rect", { x, y, width: size, height: size, rx: r, class: blank ? "rx-blank" : `rx-${cls(v)}-tint` }),
    s("rect", { x, y, width: size, height: size, rx: r, class: `rx-none ${blank ? "rx-s-line" : `rx-s-${cls(v)}`}`, "stroke-width": blank ? 0.6 : 1 })
  );
  if (!blank) {
    g.append(s("text", { x: x + size / 2, y: y + size / 2, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-ink rx-glyph", text: label(v) }));
  }
  return g;
}

// ------------------------------------------------------------------
// motion

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Calls onChange(true) when el enters the viewport and onChange(false) when it leaves.
export function watch(el, onChange) {
  const io = new IntersectionObserver((es) => es.forEach((e) => onChange(e.isIntersecting)), { threshold: 0.25 });
  io.observe(el);
  return io;
}

// A repeating step that runs only while the figure is on screen and playing.
// With reduced motion set, it never starts by itself.
export function loop(el, step, ms) {
  let id = null, onScreen = false, playing = !reducedMotion();
  const sync = () => {
    const run = onScreen && playing;
    if (run && id === null) id = setInterval(step, ms);
    if (!run && id !== null) { clearInterval(id); id = null; }
  };
  watch(el, (v) => { onScreen = v; sync(); });
  return {
    get playing() { return playing; },
    set(p) { playing = p; sync(); },
    toggle() { playing = !playing; sync(); return playing; },
  };
}

export function playButton(ctl, label = "animation") {
  const b = h("button", { class: "rx-btn", type: "button" });
  const paint = () => { b.textContent = ctl.playing ? "Pause" : "Play"; b.setAttribute("aria-label", `${ctl.playing ? "Pause" : "Play"} ${label}`); };
  b.addEventListener("click", () => { ctl.toggle(); paint(); });
  paint();
  return b;
}

// ------------------------------------------------------------------
// the polynomial neuron: nine monomials on the 3 x 3 grid

export const GRID = TRITS.flatMap((a) => TRITS.map((b) => [a, b]));
export const monomials = (a, b) => [1, a, b, a * b, a * a, b * b, a * a * b, a * b * b, a * a * b * b];
export const V = GRID.map(([a, b]) => monomials(a, b));

export const matvec = (M, x) => M.map((row) => row.reduce((acc, m, j) => acc + m * x[j], 0));
export const tmatvec = (M, x) => M[0].map((_, j) => M.reduce((acc, row, i) => acc + row[j] * x[i], 0));

// Solves A x = b by Gauss-Jordan elimination with partial pivoting.
export function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c];
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row) => row[n]);
}

export const fmt = (x, d = 2) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d).replace("-", "−");
