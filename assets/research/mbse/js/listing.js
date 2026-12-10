// A source listing: the text of a model or a file, shown as written.

import { h } from "../../common/js/base.js";

// SysML v2 keywords that open a declaration or name a relationship
const SYSML = /\b(package|library|part def|part|port def|port|item def|item|attribute def|attribute|interface def|interface|connection def|connection|requirement def|requirement|verification def|verification|analysis def|analysis|metadata def|metadata|constraint def|constraint|state def|state|action def|action|enum def|enum|calc def|calc|private import|public import|import|abstract|ref|inout|in|out|end|subject|objective|return|assume|require|satisfy|verify|connect|to|bind|redefines|specializes|subsets|ordered|nonunique|doc)\b/g;

const COMMENT = { sysml: /\/\/.*$|\/\*.*?\*\//, msg: /#.*$/, py: /#.*$/, yaml: /#.*$/ };

function pieces(text, lang) {
  const out = [];
  const note = COMMENT[lang]?.exec(text);
  const code = note ? text.slice(0, note.index) : text;
  if (lang === "sysml") {
    let at = 0;
    for (const m of code.matchAll(SYSML)) {
      if (m.index > at) out.push(code.slice(at, m.index));
      out.push(h("span", { class: "mb-code-kw", text: m[0] }));
      at = m.index + m[0].length;
    }
    if (at < code.length) out.push(code.slice(at));
  } else if (code) out.push(code);
  if (note) {
    out.push(h("span", { class: "mb-code-note", text: note[0] }));
    const rest = text.slice(note.index + note[0].length);
    if (rest) out.push(rest);
  }
  return out;
}

// text: the source, unchanged. lang: sysml, msg, py, yaml, json, xml or text.
// Returns the element, its line elements (0-based) and mark(from, to, cls, on),
// which sets or clears a class on lines from..to (1-based, inclusive):
// mb-hl-m, mb-hl-d, mb-hl-s, mb-hl-a, mb-hl-e or mb-code-dim.
export function listing(text, { lang = "sysml", label = "" } = {}) {
  const lines = text.replace(/\n+$/, "").split("\n").map((t) => h("span", { class: "mb-code-line" }, pieces(t, lang)));
  const el = h("pre", { class: "mb-code", role: label ? "group" : null, "aria-label": label || null }, lines);
  const mark = (from, to, cls, on = true) => {
    for (let i = from; i <= to; i++) lines[i - 1]?.classList.toggle(cls, on);
  };
  return { el, lines, mark };
}
