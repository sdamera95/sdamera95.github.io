// CKKS on a small ring: encoding by the canonical embedding, encryption under a
// public key, addition, the product of two ciphertexts and the product by a
// plaintext vector with their rescaling, and the cyclic rotation. Products of
// ciphertexts and rotations end in a key switch. Polynomials live in
// Z_q[X]/(X^N + 1) with q a power of two, as arrays of BigInt, so a rescaling
// and the digits of a key switch are bit shifts.

const mod = (x, q) => ((x % q) + q) % q;
const centre = (x, q) => (x > q / 2n ? x - q : x);

function gauss(sd) {
  return sd * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

export function scheme({ N = 32, logScale = 40, levels = 1, logBase = 8, sigma = 3.19 } = {}) {
  const slots = N / 2, logTop = 60 + levels * logScale;

  // exponents 5^j mod 2N: slot j is the value at the root exp(i pi 5^j / N)
  const five = [1];
  for (let j = 1; j < slots; j++) five.push((five[j - 1] * 5) % (2 * N));
  const cosT = Array.from({ length: 2 * N }, (_, k) => Math.cos((Math.PI * k) / N));

  function mul(a, b, q) {
    const out = new Array(N).fill(0n);
    for (let i = 0; i < N; i++) {
      if (a[i] === 0n) continue;
      for (let j = 0; j < N; j++) {
        const p = a[i] * b[j], k = i + j;
        if (k < N) out[k] += p; else out[k - N] -= p;
      }
    }
    return out.map((x) => mod(x, q));
  }
  const add = (a, b, q) => a.map((x, i) => mod(x + b[i], q));
  const ternary = () => Array.from({ length: N }, () => BigInt(Math.floor(Math.random() * 3) - 1));
  const noise = () => Array.from({ length: N }, () => BigInt(Math.round(gauss(sigma))));
  function uniform(logq) {
    const bytes = Math.ceil(logq / 8), buf = crypto.getRandomValues(new Uint8Array(bytes * N)), q = 1n << BigInt(logq);
    return Array.from({ length: N }, (_, i) => {
      let x = 0n;
      for (let b = 0; b < bytes; b++) x = (x << 8n) | BigInt(buf[i * bytes + b]);
      return x % q;
    });
  }

  function encode(z, logD) {
    const D = 2 ** logD;
    return Array.from({ length: N }, (_, k) => {
      let c = 0;
      for (let j = 0; j < slots; j++) c += (z[j] ?? 0) * cosT[(five[j] * k) % (2 * N)];
      return BigInt(Math.round(((2 * c) / N) * D));
    });
  }
  const decode = (m, logD) => five.map((g) => m.reduce((v, c, k) => v + Number(c) * cosT[(g * k) % (2 * N)], 0) / 2 ** logD);

  // ------------------------------------------------------------------
  // keys

  const top = 1n << BigInt(logTop), s = ternary();
  const pkA = uniform(logTop);
  const pk = [add(mul(pkA, s, top).map((x) => -x), noise(), top), pkA];
  const digits = Math.ceil(logTop / logBase);

  // X -> X^g on a polynomial
  function automorphism(a, g, q) {
    const out = new Array(N).fill(0n);
    a.forEach((x, k) => {
      const e = (k * g) % (2 * N);
      if (e < N) out[e] = x; else out[e - N] = mod(-x, q);
    });
    return out;
  }
  const exponent = (r) => five[((r % slots) + slots) % slots];
  // encryptions under s of another key t times the powers of the base
  const switchKey = (t) => Array.from({ length: digits }, (_, i) => {
    const a = uniform(logTop), w = 1n << BigInt(i * logBase);
    return [add(add(mul(a, s, top).map((x) => -x), noise(), top), t.map((x) => x * w), top), a];
  });
  // what p contributes to a decryption under t, as a pair that decrypts under s
  function switched(p, key, logq) {
    const q = 1n << BigInt(logq), mask = (1n << BigInt(logBase)) - 1n;
    let c0 = new Array(N).fill(0n), c1 = c0;
    for (let i = 0; i * logBase < logq; i++) {
      const d = p.map((x) => (x >> BigInt(i * logBase)) & mask);
      c0 = add(c0, mul(d, key[i][0], q), q);
      c1 = add(c1, mul(d, key[i][1], q), q);
    }
    return [c0, c1];
  }
  const keys = new Map();
  function keyFor(name, t) {
    if (!keys.has(name)) keys.set(name, switchKey(t()));
    return keys.get(name);
  }

  // ------------------------------------------------------------------
  // the operations; a ciphertext is { c0, c1, logq, logD, left } with left the levels it still has

  function encrypt(z) {
    const v = ternary(), m = encode(z, logScale);
    return { c0: add(add(mul(pk[0], v, top), noise(), top), m, top), c1: add(mul(pk[1], v, top), noise(), top), logq: logTop, logD: logScale, left: levels };
  }
  function decrypt(ct) {
    const q = 1n << BigInt(ct.logq);
    return decode(add(ct.c0, mul(ct.c1, s, q), q).map((x) => centre(x, q)), ct.logD);
  }
  function sum(a, b) {
    const q = 1n << BigInt(a.logq);
    return { ...a, c0: add(a.c0, b.c0, q), c1: add(a.c1, b.c1, q) };
  }
  // division by the scale after a product: it spends one level
  function rescale(c0, c1, ct) {
    const q = 1n << BigInt(ct.logq), D = BigInt(logScale), half = 1n << (D - 1n), logq = ct.logq - logScale, r = 1n << BigInt(logq);
    const drop = (p) => p.map((x) => mod((centre(x, q) + half) >> D, r));
    return { c0: drop(c0), c1: drop(c1), logq, logD: ct.logD, left: ct.left - 1 };
  }
  function scale(ct, z) {
    const q = 1n << BigInt(ct.logq), m = encode(z, logScale);
    return rescale(mul(ct.c0, m, q), mul(ct.c1, m, q), ct);
  }
  // the product of two ciphertexts has a term in s^2, which the key switch brings back under s
  function product(a, b) {
    const q = 1n << BigInt(a.logq), [k0, k1] = switched(mul(a.c1, b.c1, q), keyFor("square", () => mul(s, s, top)), a.logq);
    return rescale(add(mul(a.c0, b.c0, q), k0, q), add(add(mul(a.c0, b.c1, q), mul(a.c1, b.c0, q), q), k1, q), a);
  }
  // entry j of the result holds entry j + r, wrapping
  function rotate(ct, r) {
    const g = exponent(r), q = 1n << BigInt(ct.logq);
    if (g === 1) return ct;
    const [k0, c1] = switched(automorphism(ct.c1, g, q), keyFor(g, () => automorphism(s.map((x) => mod(x, top)), g, top)), ct.logq);
    return { ...ct, c0: add(automorphism(ct.c0, g, q), k0, q), c1 };
  }

  // the coefficients of a ciphertext as numbers in [0, 1), for drawing
  const picture = (ct) => [...ct.c0, ...ct.c1].map((x) => Number((x * 1048576n) >> BigInt(ct.logq)) / 1048576);

  return { N, slots, encrypt, decrypt, sum, product, scale, rotate, picture };
}
