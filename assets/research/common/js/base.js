// Shared helpers for the interactive figures on the research pages.
// No dependencies. Each figure module exports mount(root, figure).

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
// numbers and plots

// Fixed decimals with a true minus sign; values that round to zero print as 0.
export const fmt = (x, d = 2) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d).replace("-", "−");

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Linear map from the data interval [d0, d1] to the pixel interval [r0, r1].
export const lin = (d0, d1, r0, r1) => (x) => r0 + ((x - d0) / (d1 - d0)) * (r1 - r0);

// Logarithmic map (base 10) from [d0, d1], both positive, to [r0, r1].
export const logScale = (d0, d1, r0, r1) => {
  const a = Math.log10(d0), b = Math.log10(d1);
  return (x) => r0 + ((Math.log10(x) - a) / (b - a)) * (r1 - r0);
};

// The d attribute of a polyline through points [[x, y], ...] in pixels.
export const path = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("");

// A JSON file from the data folder beside the calling module's js folder:
// load("runs.json", import.meta.url) reads ../data/runs.json.
export const load = (name, from) => fetch(new URL(`../data/${name}`, from)).then((r) => {
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
});
