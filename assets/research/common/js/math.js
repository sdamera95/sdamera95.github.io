// Formulas inside figures, typeset by the page's MathJax.

import { h } from "./base.js";

let ready = null, chain = Promise.resolve();

// the page loads MathJax after the figures mount: wait for its startup once
function mathjax() {
  ready ??= new Promise((resolve) => {
    const poll = () => (window.MathJax?.startup?.promise ? window.MathJax.startup.promise.then(resolve) : setTimeout(poll, 60));
    poll();
  });
  return ready;
}

// Puts one inline formula, given as TeX, into el. Setting the same formula
// again is free, so a figure may call this on every redraw.
export function setMath(el, tex) {
  if (el.dataset.tex === tex) return el;
  el.dataset.tex = tex;
  window.MathJax?.typesetClear?.([el]);
  el.textContent = `\\(${tex}\\)`;
  // calls are chained, as MathJax asks
  chain = chain.then(mathjax).then(() => {
    // A figure that mounts before MathJax's own pass over the page has its formula typeset by
    // that pass. Typesetting it again would process the MathML copy kept for screen readers.
    if (el.dataset.tex !== tex || el.querySelector("mjx-container")) return null;
    return window.MathJax.typesetPromise([el]);
  }).catch(() => {});
  return el;
}

export const math = (tex, cls = "") => setMath(h("span", { class: `rx-math ${cls}`.trim() }), tex);
