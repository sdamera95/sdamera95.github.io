// The satellite train run twice on the same disturbances and sensor noise: in
// exact arithmetic, and with the encryption's errors, the flooding on every
// released command and the refresh of the retained estimate. The difference is
// the deviation d(k) of the co-design paper's closed-loop guarantee. The third curve is the
// response of the plant to the same flooding with no feedback on the deviation.

import { h, s, load, fmt, lin, path } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

const T = 3; // cycles between refreshes: co-design paper, table of the encodings and constants
const BETA = 3.43e-8; // refresh error per entry, encoded units of 1 km and 1 m/s: co-design paper, table of the refresh constants
const MARGIN = 5.86; // m, the tolerance less the exact loop's held error: co-design paper, table of the certificate, 65 s
const REST = 0.39; // m, the part of the radius beside the flooding's 1.52 m, 1.91 m in all: co-design paper, Evaluation

const SUB = 5; // Runge-Kutta steps per period; 20 change the positions by less than a micrometre

const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const draws = (n, f) => Float64Array.from({ length: n }, f);

// ------------------------------------------------------------------
// the train: plant, estimator and coordination law

export function train(D) {
  const { M, K, R0, D0, D1, Kg, Kc, L, a3, omega: w } = D, w2 = w * w, orbit = (2 * Math.PI) / w;

  // relative two-body motion in the orbital frame
  function exact(x, u, o) {
    const r = R0 + x[0], g = (w2 * R0 ** 3) / (r * r + x[1] * x[1] + x[2] * x[2]) ** 1.5;
    o[0] = x[3]; o[1] = x[4]; o[2] = x[5];
    o[3] = (w2 - g) * r + 2 * w * x[4] + u[0];
    o[4] = (w2 - g) * x[1] - 2 * w * x[3] + u[1];
    o[5] = -g * x[2] + u[2];
  }
  // its expansion: the linear part, and the second-order terms the coordinator predicts with
  function linear(x, u, o) {
    o[0] = x[3]; o[1] = x[4]; o[2] = x[5];
    o[3] = 2 * w * x[4] + 3 * w2 * x[0] + u[0];
    o[4] = -2 * w * x[3] + u[1];
    o[5] = -w2 * x[2] + u[2];
  }
  function quadratic(x, u, o) {
    const c = (3 * w2) / R0;
    linear(x, u, o);
    o[3] += c * (-x[0] * x[0] + (x[1] * x[1] + x[2] * x[2]) / 2);
    o[4] += c * x[0] * x[1];
    o[5] += c * x[0] * x[2];
  }

  const [k1, k2, k3, k4, z] = Array.from({ length: 5 }, () => new Float64Array(6));
  const shift = (x, d, k) => { for (let a = 0; a < 6; a++) z[a] = x[a] + d * k[a]; return z; };
  function rk4(f, x, u) {
    const d = D.h / SUB;
    for (let n = 0; n < SUB; n++) {
      f(x, u, k1); f(shift(x, d / 2, k1), u, k2); f(shift(x, d / 2, k2), u, k3); f(shift(x, d, k3), u, k4);
      for (let a = 0; a < 6; a++) x[a] += (d / 6) * (k1[a] + 2 * k2[a] + 2 * k3[a] + k4[a]);
    }
  }
  function heun(x, u) {
    quadratic(x, u, k1); quadratic(shift(x, D.h, k1), u, k2);
    for (let a = 0; a < 6; a++) x[a] += (D.h / 2) * (k1[a] + k2[a]);
  }

  // the spacing and its first three derivatives: held for an orbit, contracted over three, held for two
  function spacing(t) {
    const p = (t - orbit) / (3 * orbit), T3 = 3 * orbit, d = D1 - D0;
    if (p <= 0) return [D0, 0, 0, 0];
    if (p >= 1) return [D1, 0, 0, 0];
    return [D0 + d * p ** 3 * (10 - 15 * p + 6 * p * p), (30 * d * p * p * (1 - p) ** 2) / T3,
      (60 * d * p * (1 - p) * (1 - 2 * p)) / T3 ** 2, (60 * d * (1 - 6 * p + 6 * p * p)) / T3 ** 3];
  }
  // agent i's reference and its feedforward acceleration
  function reference(i, t) {
    const [l, l1, l2, l3] = spacing(t).map((v) => (i - (M - 1) / 2) * v), o = [];
    const r = [-(l * l) / (2 * R0) - l1 / (1.5 * w), l, 0, (-l * l1) / R0 - l2 / (1.5 * w), l1, 0];
    exact(r, [0, 0, 0], o);
    return { r, u: [-(l1 * l1 + l * l2) / R0 - l3 / (1.5 * w) - o[3], l2 - o[4], -o[5]] };
  }
  const refs = Array.from({ length: K }, (_, k) => Array.from({ length: M }, (_, i) => reference(i, k * D.h)));

  // Positions of every agent at cycles 0 to K, and the largest command. err holds the flooding
  // and the refresh errors, or is absent for the loop in exact arithmetic.
  function run({ v, d }, err) {
    const x = D.e0.map((e, i) => Float64Array.from(e, (a, j) => a + refs[0][i].r[j]));
    const est = x.map((q, i) => Float64Array.from(refs[0][i].r)), e = x.map(() => new Float64Array(6));
    const u = x.map(() => new Float64Array(3)), push = new Float64Array(3), y = new Float64Array(3);
    const X = new Float64Array((K + 1) * M * 3);
    let largest = 0;
    x.forEach((q, i) => X.set(q.subarray(0, 3), 3 * i));
    for (let k = 0; k < K; k++) {
      for (let i = 0; i < M; i++) {
        const p = est[i], j = 3 * (k * M + i);
        if (k) heun(p, u[i]);
        else for (let a = 0; a < 3; a++) p[a] = x[i][a] + v[j + a];
        for (let a = 0; a < 3; a++) y[a] = x[i][a] + v[j + a] - p[a];
        for (let a = 0; a < 6; a++) {
          p[a] += L[a][0] * y[0] + L[a][1] * y[1] + L[a][2] * y[2];
          e[i][a] = p[a] - refs[k][i].r[a];
        }
      }
      for (let i = 0; i < M; i++) {
        const next = e[(i + 1) % M], prev = e[(i + M - 1) % M], own = e[i], j = 3 * (k * M + i);
        for (let a = 0; a < 3; a++) {
          let c = refs[k][i].u[a] + (err ? err.flood[j + a] : 0);
          for (let b = 0; b < 6; b++) c += Kc[a][b] * (next[b] + prev[b] - 2 * own[b]) - Kg[a][b] * own[b];
          if (a === 1) c += a3 * ((next[1] - own[1]) ** 3 + (prev[1] - own[1]) ** 3);
          u[i][a] = c;
          push[a] = c + d[j + a];
        }
        largest = Math.max(largest, Math.hypot(...u[i]));
        rk4(exact, x[i], push);
        X.set(x[i].subarray(0, 3), 3 * ((k + 1) * M + i));
        if (err && k % T === T - 1) for (let a = 0; a < 6; a++) est[i][a] += err.refresh[2 * j + a];
      }
    }
    return { X, largest };
  }

  // the linear relative motion driven by the flooding, with no feedback on the deviation
  function drift(flood) {
    const x = D.e0.map(() => new Float64Array(6)), X = new Float64Array((K + 1) * M * 3);
    for (let k = 0; k < K; k++) {
      for (let i = 0; i < M; i++) {
        rk4(linear, x[i], flood.subarray(3 * (k * M + i)));
        X.set(x[i].subarray(0, 3), 3 * ((k + 1) * M + i));
      }
    }
    return X;
  }

  const n = K * M * 3;
  return {
    orbit, refs, run, drift,
    // measurement noise (clipped at three deviations) and the process disturbance
    world: () => ({ v: draws(n, () => D.sigv * Math.max(-3, Math.min(3, normal()))), d: draws(n, () => D.wbar * (2 * Math.random() - 1)) }),
    // the encryption's errors, the flooding at the mission's level
    errors: () => ({
      flood: draws(n, () => D.sigmaFlood * normal()),
      refresh: draws(2 * n, (_, j) => BETA * (2 * Math.random() - 1) * (j % 6 < 3 ? 1000 : 1)),
    }),
    envelope: (f) => D.gauss.map((g) => g * f + REST),
    // distance between two runs per agent and cycle, and the largest agent's
    apart(A, B) {
      const each = Array.from({ length: M }, (_, i) => Array.from({ length: K + 1 }, (_, k) => {
        const j = 3 * (k * M + i);
        return Math.hypot(A[j] - (B ? B[j] : 0), A[j + 1] - (B ? B[j + 1] : 0), A[j + 2] - (B ? B[j + 2] : 0));
      }));
      return { each, top: each[0].map((_, k) => Math.max(...each.map((a) => a[k]))) };
    },
  };
}

// ------------------------------------------------------------------
// the figure

const W = 560, H = 282, X0 = 26, X1 = 552; // the plots share their time axis
const IN = 24, AMP = 11; // centre line and half height of the strip of injected errors
const Y0 = 60, Y1 = 264, TOP = 8; // the deviation, 0 to TOP metres

export async function mount(root) {
  const D = await load("train.json", import.meta.url), t = train(D), { K } = D;
  const px = lin(0, 6, X0, X1), py = lin(0, TOP, Y1, Y0), at = (k) => px((k * D.h) / t.orbit);
  const world = t.world(), exact = t.run(world).X;
  await new Promise((go) => setTimeout(go)); // the page may paint between the two runs of the loop
  let err, free;

  const line = (cls, width, more) => s("path", { class: `rx-none ${cls}`, "stroke-width": width, "stroke-linejoin": "round", ...more });
  const text = (x, y, str, more) => s("text", { x, y, class: "rx-mute rx-small", text: str, ...more });
  const agents = D.e0.map(() => line("fc-s-p", 0.7, { opacity: 0.3 }));
  const input = line("fc-s-k", 0.8), loose = line("fc-s-k", 2), top = line("fc-s-p", 2), tube = line("rx-s-ink", 1.5, { "stroke-dasharray": "5 4" });
  const away = text(0, Y0 + 9, "without the loop's correction", { class: "rx-ink rx-label" }), far = text(0, Y0 + 22, "");
  const worst = text(X1, 0, "encrypted loop, largest of 16 agents", { class: "rx-ink rx-label fc-noise-tube-halo", "text-anchor": "end" });

  const margin = text(X1, 0, `margin to the tolerance, ${MARGIN} m`, { "text-anchor": "end" });

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" },
    [1, 4].map((v) => s("line", { x1: px(v), x2: px(v), y1: Y0 + 28, y2: Y1, class: "rx-s-mute", "stroke-width": 0.8, "stroke-dasharray": "1 4" })),
    text(X0, 10, "flooding added to one agent's commands", { class: "rx-ink rx-label" }),
    s("line", { x1: X0, x2: X1, y1: IN, y2: IN, class: "rx-s-line", "stroke-width": 0.6 }), input,
    text(X0, Y0 - 10, "distance of the encrypted loop from the exact loop, in metres", { class: "rx-ink rx-label" }),
    [0, 2, 4, 8].map((v) => [
      s("line", { x1: X0, x2: X1, y1: py(v), y2: py(v), class: "rx-s-line", "stroke-width": v ? 0.6 : 1 }),
      text(X0 - 6, py(v) + 3.5, v, { "text-anchor": "end" })]).flat(),
    [[0, 0], [0.5, "20 km spacing"], [1, 1], [2.5, "closing to 10 km"], [4, 4], [5, "10 km spacing"]].map(([x, str]) => text(px(x), Y1 + 14, str, { "text-anchor": "middle" })),
    text(X1, Y1 + 14, "6 orbits", { "text-anchor": "end" }),
    s("line", { x1: X0, x2: X1, y1: py(MARGIN), y2: py(MARGIN), class: "rx-s-mute", "stroke-width": 1 }),
    agents, loose, top, tube, away, far, worst, margin);

  // the label of the radius is HTML laid over the drawing at the drawing's own coordinates
  const radius = h("span", { class: "fc-noise-tube-radius", style: `left: ${(100 * px(1.9)) / W}%` }, "certified radius ", math("r^\\star_{\\mathrm{pos}}"));

  const account = h("p", { class: "rx-account" });
  root.append(
    h("div", { class: "fc-noise-tube-scroll" }, h("div", { class: "fc-noise-tube-draw" }, svg, radius)),
    h("div", { class: "rx-controls" },
      h("button", { class: "rx-btn", type: "button", text: "New noise", onclick: fresh })),
    account);

  const trace = (d) => path(d.map((v, k) => [at(k), py(v)]));
  function draw() {
    const dev = t.apart(t.run(world, err).X, exact), env = t.envelope(1), r = Math.max(...env), most = Math.max(...dev.top);
    const out = free.findIndex((v) => v > TOP), end = free[K];
    // the uncorrected curve is cut where it crosses the top of the plot
    const cut = out - 1 + (TOP - free[out - 1]) / (free[out] - free[out - 1]);
    input.setAttribute("d", path(Array.from({ length: K }, (_, k) => [at(k), IN - (AMP * err.flood[3 * k * D.M + 1]) / (4 * D.sigmaFlood)])));
    agents.forEach((a, i) => a.setAttribute("d", trace(dev.each[i])));
    top.setAttribute("d", trace(dev.top));
    tube.setAttribute("d", path(env.map((v, k) => [at(k + 1), py(v)])));
    loose.setAttribute("d", `${trace(free.slice(0, out))}L${at(cut)} ${Y0}`);
    away.setAttribute("x", at(cut) + 8);
    far.setAttribute("x", at(cut) + 8);
    far.textContent = `${fmt(end, 0)} m after six orbits`;
    worst.setAttribute("y", py(1.2));
    margin.setAttribute("y", py(MARGIN) - 5);
    radius.style.top = `${(100 * py(r)) / H}%`;
    account.textContent = `The loop holds the deviation to ${fmt(most)} m, inside its certified radius of ${fmt(r)} m.`;
    svg.setAttribute("aria-label", `Deviation from the exact loop over six orbits: largest ${fmt(most)} m, certified radius ${fmt(r)} m, margin to the tolerance ${MARGIN} m. Without the loop's correction the same errors reach ${TOP} m after ${fmt((cut * D.h) / t.orbit, 1)} orbits and ${fmt(end, 0)} m after six.`);
  }
  function fresh() { err = t.errors(); free = t.apart(t.drift(err.flood)).top; draw(); }
  fresh();
}
