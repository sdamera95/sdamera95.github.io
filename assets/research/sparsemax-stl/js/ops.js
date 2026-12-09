// The smooth extrema compared on this page, and a small evaluator for
// robustness graphs built from them. Pure functions on plain arrays.
//
// Notation follows the papers: z holds the m child values of one node, gamma
// is the sparsemax parameter, beta the log-sum-exp parameter, and eps the
// worst-case error per node at which the two are matched.

// ------------------------------------------------------------------
// sparsemax lower extrema

// Threshold theta and weights p of the projection of z / gamma onto the
// simplex: p_i = (z_i - theta)_+ / gamma with sum_i (z_i - theta)_+ = gamma.
export function sparsemax(z, gamma) {
  const u = [...z].sort((a, b) => b - a);
  let sum = 0, theta = 0, k = 0;
  for (let i = 0; i < u.length; i++) {
    sum += u[i];
    const t = (sum - gamma) / (i + 1);
    if (u[i] > t) { theta = t; k = i + 1; }
  }
  const p = z.map((v) => Math.max(v - theta, 0) / gamma);
  return { p, theta, size: k };
}

// Quadratically regularized maximum M_gamma(z) = max_p p.z - gamma/2 |p|^2.
export function regMax(z, gamma) {
  const { p } = sparsemax(z, gamma);
  let dot = 0, sq = 0;
  for (let i = 0; i < z.length; i++) { dot += p[i] * z[i]; sq += p[i] * p[i]; }
  return dot - (gamma / 2) * sq;
}

const neg = (z) => z.map((v) => -v);

// Lower approximations of the maximum and of the minimum.
export const qPlus = (z, gamma) => regMax(z, gamma) + gamma / (2 * z.length);
export const qMinus = (z, gamma) => -regMax(neg(z), gamma) - gamma / 2;

// Their gradients: weights in the simplex, exactly zero at or below the threshold.
export const qPlusWeights = (z, gamma) => sparsemax(z, gamma).p;
export const qMinusWeights = (z, gamma) => sparsemax(neg(z), gamma).p;

// Error band of either operator on m children.
export const band = (m, gamma) => (gamma / 2) * (1 - 1 / m);

// ------------------------------------------------------------------
// log-sum-exp

function logSumExp(z, beta) {
  const top = Math.max(...z);
  let acc = 0;
  for (const v of z) acc += Math.exp(beta * (v - top));
  return top + Math.log(acc) / beta;
}

export function softmax(z, beta) {
  const top = Math.max(...z);
  const e = z.map((v) => Math.exp(beta * (v - top)));
  const total = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / total);
}

// Plain maximum (an upper bound), sound maximum (shifted down by log m / beta),
// and the minimum, which lies below the exact minimum in both variants.
export const lseMaxPlain = (z, beta) => logSumExp(z, beta);
export const lseMaxSound = (z, beta) => logSumExp(z, beta) - Math.log(z.length) / beta;
export const lseMin = (z, beta) => -logSumExp(neg(z), beta);
export const lseMaxWeights = (z, beta) => softmax(z, beta);
export const lseMinWeights = (z, beta) => softmax(neg(z), beta);

// Parameters that give both families the worst-case error eps on m children.
export const matchBeta = (m, eps) => Math.log(m) / eps;
export const matchGamma = (m, eps) => (2 * eps) / (1 - 1 / m);

// ------------------------------------------------------------------
// generalized-mean robustness (power means of order p and q)

// Conjunction: the power mean of order p when every operand is positive,
// otherwise minus the power mean of order q of the negative parts, taken over
// all d operands.
export function gmrAnd(x, p, q) {
  const d = x.length;
  if (x.every((v) => v > 0)) {
    if (p === 0) return Math.exp(x.reduce((a, v) => a + Math.log(v), 0) / d);
    return (x.reduce((a, v) => a + v ** p, 0) / d) ** (1 / p);
  }
  return -((x.reduce((a, v) => a + Math.abs(Math.min(v, 0)) ** q, 0) / d) ** (1 / q));
}

export function gmrAndWeights(x, p, q) {
  const d = x.length;
  if (x.every((v) => v > 0)) {
    const mean = gmrAnd(x, p, q);
    if (p === 0) return x.map((v) => mean / (d * v));
    return x.map((v) => (v ** (p - 1) * mean ** (1 - p)) / d);
  }
  const n = x.map((v) => Math.abs(Math.min(v, 0)));
  const mean = (n.reduce((a, v) => a + v ** q, 0) / d) ** (1 / q);
  return n.map((v) => (v > 0 ? (v ** (q - 1) * mean ** (1 - q)) / d : 0));
}

// Disjunction by De Morgan's law.
export const gmrOr = (x, p, q) => -gmrAnd(neg(x), p, q);
export const gmrOrWeights = (x, p, q) => gmrAndWeights(neg(x), p, q);

// ------------------------------------------------------------------
// one node under a named smoothing

// kind is "max" or "min". spec is one of
//   { name: "exact" }
//   { name: "sparsemax", eps }        gamma matched to eps at this node's size
//   { name: "lse", eps }              the sound log-sum-exp
//   { name: "lse-plain", eps }        the plain log-sum-exp
//   { name: "gmr", p, q }
// Returns the value and the weight on every child.
export function node(kind, z, spec) {
  const m = z.length;
  if (m === 1) return { value: z[0], weights: [1] };
  const isMax = kind === "max";
  switch (spec.name) {
    case "exact": {
      const value = isMax ? Math.max(...z) : Math.min(...z);
      const at = z.indexOf(value);
      return { value, weights: z.map((_, i) => (i === at ? 1 : 0)) };
    }
    case "sparsemax": {
      const gamma = spec.gamma ?? matchGamma(m, spec.eps);
      return isMax
        ? { value: qPlus(z, gamma), weights: qPlusWeights(z, gamma), gamma }
        : { value: qMinus(z, gamma), weights: qMinusWeights(z, gamma), gamma };
    }
    case "lse":
    case "lse-plain": {
      const beta = spec.beta ?? matchBeta(m, spec.eps);
      if (!isMax) return { value: lseMin(z, beta), weights: lseMinWeights(z, beta), beta };
      const value = spec.name === "lse" ? lseMaxSound(z, beta) : lseMaxPlain(z, beta);
      return { value, weights: lseMaxWeights(z, beta), beta };
    }
    case "gmr":
      return isMax
        ? { value: gmrOr(z, spec.p, spec.q), weights: gmrOrWeights(z, spec.p, spec.q) }
        : { value: gmrAnd(z, spec.p, spec.q), weights: gmrAndWeights(z, spec.p, spec.q) };
    default:
      throw new Error(`unknown smoothing ${spec.name}`);
  }
}

// ------------------------------------------------------------------
// the until node

// phi U_[a,b] psi at sample t with a closed prefix: a maximum over the
// witnesses j in [a, b] of the minimum over psi at t + j and phi at t..t + j.
// The generalized-mean robustness nests each witness as the conjunction of
// psi with the conjunction over the prefix, as its authors define the until.
// Returns the value, the value and outer weight of every witness, and the
// leaf weights on the samples of phi and of psi (indexed from t).
export function until(phi, psi, t, a, b, spec) {
  const span = b + 1;
  const wPhi = new Array(span).fill(0), wPsi = new Array(span).fill(0);
  const witnesses = [];
  for (let j = a; j <= b; j++) {
    const prefix = phi.slice(t, t + j + 1);
    if (spec.name === "gmr") {
      const inner = node("min", prefix, spec);
      const pair = node("min", [psi[t + j], inner.value], spec);
      witnesses.push({ j, value: pair.value, phi: inner.weights.map((w) => w * pair.weights[1]), psi: pair.weights[0] });
    } else {
      const res = node("min", [psi[t + j], ...prefix], spec);
      witnesses.push({ j, value: res.value, phi: res.weights.slice(1), psi: res.weights[0] });
    }
  }
  const outer = node("max", witnesses.map((w) => w.value), spec);
  witnesses.forEach((w, i) => {
    w.weight = outer.weights[i];
    w.phi.forEach((v, k) => { wPhi[k] += w.weight * v; });
    wPsi[w.j] += w.weight * w.psi;
  });
  return { value: outer.value, witnesses, wPhi, wPsi };
}

// ------------------------------------------------------------------
// closed forms of the allocation theorem

// Weight on k children at 0 above N children at -gap, at a maximum node
// (the same at a minimum node after negating the children).
export const weightLse = (k, n, gap, beta) => k / (k + n * Math.exp(-beta * gap));
export const weightSparsemax = (k, n, gap, gamma) => Math.min(1, k / (k + n) + (k * n * gap) / ((k + n) * gamma));

// Smallest violation depth below which the plain log-sum-exp reports an until
// node as satisfied when n of its |I| witnesses attain the exact value and the
// inner minima err by at most e.
export const flipDepth = (n, size, eps, e) => (eps * Math.log(n)) / Math.log(size) - e;
