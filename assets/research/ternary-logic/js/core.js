// Helpers for the figures on the ternary logic page: truth values and the
// polynomial neuron. The generic helpers come from the shared base module.

import { h, s } from "../../common/js/base.js";

export { h, s, uid, reducedMotion, watch, loop, playButton, fmt } from "../../common/js/base.js";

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
