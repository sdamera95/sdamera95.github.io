// One refresh interval of the recorded encrypted mission on the mission's clock:
// the levels left to the retained estimate over three control periods, the
// command's branch below it, the refresh, and the first cycle after it.

import { h, s, clamp, fmt, lin, load, loop, path, playButton } from "../../common/js/base.js";
import { math } from "../../common/js/math.js";

// Levels spent by a cycle's stages: co-design paper, appendix, table of the stage quantities.
const PREDICTION = 4, UPDATE = 1, LAW = 2, RELEASE = 1;
const REFRESH = 21; // levels the two-iteration refresh takes: co-design paper, Section 4.4
// The prediction and the update take about four fifths of a cycle: co-design paper,
// appendix, "The mission's times and the families' runs".
const ESTIMATE = 0.8;

const END = 226, BAND = 14; // seconds drawn, height of the coordinator's strip
// Places in the drawing: the left end of the time axis, the heights of a full and an
// empty ciphertext, the strip, the agents' line. On a phone the rows' names sit above them.
const WIDE = { X0: 68, FULL: 14, EMPTY: 150, STRIP: 160, AGENTS: 190 };
const NARROW = { X0: 18, FULL: 26, EMPTY: 170, STRIP: 193, AGENTS: 228 };

// The recorded run as times in seconds from the start of cycle i's own period.
// A cycle starts with its period, or when the refresh before it ends if that is later.
export function timing(m, i) {
  const busy = (c) => m.tCycle[c] + m.tRelease[c] + m.tRefresh[c];
  const start = Math.max(0, busy(i - 1) - m.h), cycle = start + m.tCycle[i], release = cycle + m.tRelease[i];
  return { start, estimate: start + ESTIMATE * m.tCycle[i], cycle, release, refresh: release + m.tRefresh[i] };
}

// n levels spent one after another from time a to time b, as corner points
function stairs(a, b, level, n) {
  return Array.from({ length: n }, (_, q) => a + ((q + 1) * (b - a)) / n).flatMap((t, q) => [[t, level - q], [t, level - q - 1]]);
}

export async function mount(root) {
  const m = await load("mission.json", import.meta.url);
  const last = m.refreshed.flatMap((r, i) => (r ? [i] : [])); // the cycles followed by a refresh
  const top = m.levels - REFRESH;
  let n = 0, W, narrow, place, x, y;

  const ctl = loop(root, () => {
    t += 0.8;
    // the next interval begins where this one's tail began
    if (t > (last[n] + 1 < m.K ? END : 3 * m.h)) { n = (n + 1) % last.length; t = n ? t - 3 * m.h : 0; draw(); }
    tick();
  }, 50);
  let t = ctl.playing ? 0 : END;
  const svg = s("svg", { role: "img", style: "--rx-minw: 0" });
  const range = h("input", { type: "range", min: 1, max: last.length, value: 1, style: "width: 7.5rem", oninput: () => { n = range.value - 1; if (!ctl.playing) t = END; draw(); tick(); } });
  const count = h("span"), account = h("p", { class: "rx-account" });
  const veil = s("rect", { y: 0, class: "rx-surface", opacity: 0.7 });
  const hand = s("line", { class: "rx-s-ink", "stroke-width": 1.2 });
  const dot = s("circle", { r: 4.5, class: "fc-c", stroke: "var(--rx-surface)", "stroke-width": 1.5 });
  let retained = [];

  root.append(
    h("p", { class: "rx-lede" }, "Three cycles and a command use every level a refresh returns: ", math(`3\\cdot 5+3=${top}=${m.levels}-${REFRESH}`)),
    svg,
    h("div", { class: "rx-controls" }, playButton(ctl, "the mission's clock"), h("label", {}, "Refresh", range, count)),
    account);

  const text = (px, py, str, cls = "rx-ink rx-small", anchor = "start") => s("text", { x: px, y: py, "text-anchor": anchor, class: cls, text: str });
  const line = (pts, cls, w) => s("path", { d: path(pts.map(([a, b]) => [x(a), y(b)])), class: `rx-none ${cls}`, "stroke-width": w, "stroke-linejoin": "round" });
  const block = (a, b, cls, name) => s("g", {},
    s("rect", { x: x(a) + 1, y: place.STRIP, width: Math.max(0, x(b) - x(a) - 2), height: BAND, class: cls }),
    name && text((x(a) + x(b)) / 2, place.STRIP + 10.5, name, "rx-ink rx-small", "middle"));
  // a bracket over the levels a to b at time u, with its name
  const spent = (u, a, b, name) => s("g", {},
    s("path", { d: `M${x(u) + 4} ${y(a) + 1.5} h3 V${y(b) - 1.5} h-3`, class: "rx-none rx-s-mute", "stroke-width": 1 }),
    text(x(u) + 11, Math.min((y(a) + y(b)) / 2 + 3.3, y(b) - 7), name));

  // one unit is one pixel up to 560, so the text keeps its size on a phone
  function fit() {
    const w = clamp(root.clientWidth, 320, 560);
    if (w === W) return;
    W = w;
    narrow = W < 440;
    place = narrow ? NARROW : WIDE;
    x = lin(0, END, place.X0, W - (narrow ? 2 : 6));
    y = lin(0, top, place.EMPTY, place.FULL);
    svg.setAttribute("viewBox", `0 0 ${W} ${place.AGENTS + 22}`);
    veil.setAttribute("height", place.AGENTS + 6);
    hand.setAttribute("y1", place.FULL - 8);
    hand.setAttribute("y2", place.AGENTS + 6);
    draw();
    tick();
  }

  function draw() {
    const { X0, FULL, STRIP, AGENTS } = place, X1 = x(END);
    const end = last[n], cycles = [end - 2, end - 1, end, end + 1].filter((i) => i < m.K);
    const marks = [], under = [], names = [];
    retained = [];

    cycles.forEach((i, q) => {
      const T = timing(m, i), at = (v) => v + q * m.h, after = m.levels - m.spent[i], before = after + PREDICTION + UPDATE;
      const command = [[at(T.estimate), after], ...stairs(at(T.estimate), at(T.cycle), after, LAW), ...stairs(at(T.cycle), at(T.release), after - LAW, RELEASE)];
      const low = m.levels - m.spentCommand[i], rx = x(at(T.release));
      if (q === 0 || q === 3) retained.push([at(T.start), before]);
      retained.push(...stairs(at(T.start), at(T.estimate), before, PREDICTION + UPDATE));
      marks.push(
        line(command, "fc-s-c", 1.5),
        block(at(T.start), at(T.cycle), "fc-c-tint", q === 0 && "cycle"),
        s("rect", { x: x(at(T.cycle)), y: STRIP, width: rx - x(at(T.cycle)), height: BAND, class: "fc-c" }),
        s("path", { d: `M${rx} ${y(low)} V${AGENTS - 5} m-3.5 -5 l3.5 5 l3.5 -5`, class: "rx-none fc-s-c", "stroke-width": 1.3 }),
        s("circle", { cx: rx, cy: AGENTS, r: 3.2, class: "fc-p" }));
      // a refresh that ran past its period ends in this one
      if (T.start > 0) marks.push(block(at(0), at(T.start), "fc-r-tint"));
      if (q === 0 && narrow) names.push(
        spent(T.estimate, before, after, `estimate ${PREDICTION + UPDATE}`),
        text(rx + 5, y(low) + 3.3, `command ${LAW + RELEASE}`));
      if (q === 0 && !narrow) names.push(
        spent(T.estimate, before, before - PREDICTION, `prediction ${PREDICTION}`),
        spent(T.estimate, after + UPDATE, after, `update ${UPDATE}`),
        spent(T.release, after, low, `command ${LAW + RELEASE}`),
        text(rx + 7, y(5.5) + 3.3, "release"));
      if (i === end) {
        const a = at(T.release), b = at(T.refresh);
        retained.push([a, after], [b, after], [b, top]);
        under.push(s("rect", { x: x(a), y: y(top), width: x(b) - x(a), height: y(after) - y(top), class: "fc-r-tint" }));
        marks.push(line([[a, after], [b, after], [b, top]], "fc-s-r", 2.4), block(a, b, "fc-r-tint", "refresh"));
        if (narrow) names.push(text(x(a) + 6, STRIP - 5, "coordinator"), text(x(a) + 6, AGENTS - 5, "agents"));
        names.push(
          text((x(a) + x(b)) / 2, (y(top) + y(after)) / 2, "refresh", "rx-ink rx-label", "middle"),
          text((x(a) + x(b)) / 2, (y(top) + y(after)) / 2 + 13, `${fmt(m.tRefresh[i], 1)} s`, "rx-ink rx-label", "middle"));
      }
      const idle = q === 3 ? END : at(m.h), free = at(i === end ? T.refresh : T.release);
      if (idle > free) marks.push(block(free, idle, "rx-blank", q < 2 && "idle"));
    });
    retained.push(cycles.length === 4 ? [END, m.levels - m.spent[end + 1]] : [3 * m.h, top]);

    svg.replaceChildren(
      ...[0, 3, 8, 13, top].flatMap((v) => [
        s("line", { x1: X0, x2: X1, y1: y(v), y2: y(v), class: "rx-s-line", "stroke-width": v ? 0.7 : 1.2 }),
        text(X0 - 6, y(v) + 3.3, v, "rx-mute rx-small", "end")]),
      ...under,
      ...[0, 1, 2, 3].flatMap((q) => [
        s("line", { x1: x(q * m.h), x2: x(q * m.h), y1: FULL - 8, y2: AGENTS + 5, class: "rx-s-mute", "stroke-width": 0.9 }),
        text(x(q * m.h), AGENTS + 20, `${q * m.h} s`, "rx-mute rx-small", "middle")]),
      s("line", { x1: X0, x2: X1, y1: AGENTS, y2: AGENTS, class: "fc-s-p", "stroke-width": 2 }),
      line(retained, "fc-s-c", 2.2),
      ...marks,
      text(0, narrow ? 10 : y(top) + 3.3, "levels left"),
      ...(narrow ? [] : [text(0, STRIP + 10.5, "coordinator"), text(0, AGENTS + 3.3, "agents")]),
      veil, ...names, hand, dot);

    const took = cycles.slice(0, 3).map((i) => fmt(m.tCycle[i], 1)), past = timing(m, end).refresh - m.h;
    range.value = n + 1;
    count.textContent = `${n + 1} of ${last.length}`;
    account.textContent = `Refresh ${n + 1} took ${fmt(m.tRefresh[end], 1)} s ${past > 0 ? `and ended ${fmt(past, 1)} s past` : "of"} its ${m.h} s period, after cycles of ${took[0]}, ${took[1]} and ${took[2]} s.`;
    svg.setAttribute("aria-label", `Levels left to the retained estimate over three control periods of ${m.h} s. Each cycle spends five, from ${top} to 13, 8 and 3, and its command three more. Refresh ${n + 1} then takes ${fmt(m.tRefresh[end], 1)} s and returns the estimate to ${top} levels.`);
  }

  function tick() {
    const p = retained.findLast((q) => q[0] <= t) ?? retained[0];
    for (const el of [hand, dot]) el.setAttribute("visibility", t < END ? "visible" : "hidden");
    veil.setAttribute("x", x(t));
    veil.setAttribute("width", Math.max(0, W - x(t)));
    hand.setAttribute("x1", x(t));
    hand.setAttribute("x2", x(t));
    dot.setAttribute("cx", x(t));
    dot.setAttribute("cy", y(p[1]));
  }

  fit();
  new ResizeObserver(fit).observe(root);
}
