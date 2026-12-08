// A recorded run of the Spot testbed, replayed tick by tick beside its video:
// the offline label, the exact online monitor and the hardened recurrent
// circuit as verdicts over time, the circuit's eight output wires, and the
// margins of the seven predicates. The circuit is run here on the run's
// recorded inputs.
//
// data/spot-runs.json holds the circuit as lookup tables, two recorded runs,
// and the output wires a reference replay of the same circuit produced on them. The replay below follows the JSON's circuit.layout
// string and is checked against those wires on every tick before anything is drawn.
// Rules read from the JSON's prose fields: margins_rule (a predicate reads
// unknown within ±3/17 of zero) and verdict_rule (SAT if wire 4 is +1, VIOL if
// wire 3 is −1). Trits are stored as digits, 0 = −1, 1 = 0, 2 = +1.
// Video frame k is tick k.
//
// The drawing is sized in pixels from the space it gets: beside the video its
// height follows the video column, so one unit of the viewBox is one pixel.

import { h, s, cls, fmt } from "./core.js";

const DATA = new URL("../data/spot-runs.json", import.meta.url);
const MEDIA = new URL("../media/", import.meta.url);
const BAND = 3 / 17; // margins_rule
const WORD = ["VIOL", "UNK", "SAT"]; // by digit
const SHORT = ["trunk impact", "body contact", "yaw acceleration", "trunk tilt", "nose-down pitch", "feet usable", "joint torque duty"]; // in the order of d.atoms
const WIDE = 900; // root width from which the video and the traces sit side by side
const GUT = 126; // left gutter of the drawing, for the row labels

export function mount(root, fig) {
  fetch(DATA)
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${DATA}`);
      return r.json();
    })
    .then((d) => build(root, d, fig))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

// One pass of the circuit over a run, from the all-unknown state h0.
// Returns the eight output wires of every tick, read before the state update.
function replay(c, tabs, inputs) {
  const n = inputs.length, O = c.O, S = c.S;
  const wires = new Uint8Array(n * O);
  let hs = Array.from(c.h0, Number);
  for (let t = 0; t < n; t++) {
    let x = Array.from(inputs[t], Number).concat(hs);
    for (let l = 0; l < tabs.length; l++) {
      const conn = c.conn[l], tab = tabs[l];
      x = conn.map(([a, b], g) => tab[g][3 * x[a] + x[b]]);
    }
    wires.set(x.slice(0, O), t * O);
    // selector +1 keeps the trit, −1 negates it, 0 writes the candidate
    hs = hs.map((v, i) => {
      const f = x[O + i];
      return f === 2 ? v : f === 0 ? 2 - v : x[O + S + i];
    });
  }
  return wires;
}

// Maximal runs of equal value: [start, end, value] with end exclusive.
function spans(n, at) {
  const out = [];
  for (let a = 0, t = 1; t <= n; t++) {
    if (t === n || at(t) !== at(a)) { out.push([a, t, at(a)]); a = t; }
  }
  return out;
}

function build(root, d, fig) {
  const hz = d.tick_hz, c = d.circuit, O = c.O;
  const tabs = c.tt.map((layer) => layer.map((t) => Array.from(t, Number)));
  const runs = d.runs.map((r) => Object.assign({}, r, { wires: replay(c, tabs, r.inputs) }));

  // ------------------------------------------------------------------
  // self-check: this replay against the reference replay of the same circuit

  let bad = null;
  for (const r of runs) {
    if (r.inputs.length !== r.n || r.expect_wires.length !== r.n) bad = bad || [r.key, 0];
    for (let t = 0; t < r.n && !bad; t++) {
      if (Array.from(r.wires.subarray(t * O, t * O + O)).join("") !== r.expect_wires[t]) bad = [r.key, t];
    }
  }
  if (bad) {
    root.replaceChildren(h("p", { class: "rx-failed", text: `Self-check failed: the circuit run in this page does not reproduce the reference replay of the same circuit (first difference in the ${bad[0]} run at tick ${bad[1]}). The traces are not drawn.` }));
    return;
  }
  for (const r of runs) r.verdict = Array.from({ length: r.n }, (_, t) => (r.wires[t * O + 4] === 2 ? 2 : r.wires[t * O + 3] === 0 ? 0 : 1));

  // ------------------------------------------------------------------
  // elements

  let k = 0, tick = 0;
  const run = () => runs[k];

  const video = h("video", { muted: true, playsinline: true, preload: "auto", width: 1280, height: 720, "aria-label": "The recorded run, rendered from the simulation, one frame per tick." });
  video.muted = true;
  const vbox = h("div", { class: "rx-spot-video", hidden: true }, video);

  const sel = h("select", { "aria-label": "Recorded run", onchange: () => choose(+sel.value) },
    ...runs.map((r, i) => h("option", { value: i, text: `${r.key} run, ${fmt(r.n / hz, 1)} s` })));
  const play = h("button", { class: "rx-btn", type: "button", onclick: () => toggle() });
  const scrub = h("input", { type: "range", class: "rx-spot-scrub", min: 0, step: 1, value: 0, "aria-label": "Time in the run", oninput: () => setTick(+scrub.value) });
  const readout = h("div", { class: "rx-readout" });
  const note = h("p", { class: "rx-spot-note" });

  const svg = s("svg", { role: "img", class: "rx-spot-plot", style: "--rx-minw: 0px" });
  const base = s("g", {});
  const cursor = s("g", { "pointer-events": "none" });
  svg.append(base, cursor);

  const left = h("div", { class: "rx-spot-left" }, vbox, h("div", { class: "rx-controls" }, sel, play, scrub), readout, note);
  const right = h("div", { class: "rx-spot-right" }, svg);
  const grid = h("div", { class: "rx-spot" }, left, right);
  root.append(grid);

  // ------------------------------------------------------------------
  // layout: side by side when the root is wide and the run has a video

  let W = 0, H = 0, X0 = GUT, X1 = 400, wide = null;
  function layout(force) {
    const w = media && root.clientWidth >= WIDE;
    if (w !== wide) grid.classList.toggle("rx-spot-wide", w);
    const cw = right.clientWidth, ch = w ? left.offsetHeight : 0;
    if (force || w !== wide || cw !== W || ch !== H) {
      wide = w; W = cw; H = ch;
      draw();
    }
  }
  let queued = false;
  new ResizeObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; layout(false); });
  }).observe(root);

  // ------------------------------------------------------------------
  // drawing: the traces once per run and size, the cursor and readout once per tick

  const x = (t) => X0 + (t * (X1 - X0)) / run().n;
  const lbl = (y, lines, klass) => s("text", { x: 0, y: y - ((lines.length - 1) * 6), "dominant-baseline": "central", class: klass },
    ...lines.map((line, i) => s("tspan", { x: 0, dy: i ? 12 : 0, text: line })));
  const gut = (y, text) => s("text", { x: X0 - 5, y, "text-anchor": "end", "dominant-baseline": "central", class: "rx-mute rx-small", text });
  const when = (a, b) => `${fmt(a / hz, 2)} s to ${fmt(b / hz, 2)} s`;

  function draw() {
    const r = run(), n = r.n, g = [];
    X0 = GUT;
    X1 = Math.max(W, 300) - 4;
    // Row heights in one unit u: verdict strips 3u, wires 0.8u, predicates 1.6u.
    // Fixed parts: axis 28, gaps 10 + 10 + 2 x 5 between strips, 7 x 1 between
    // wires, 6 x 2 between predicates, 2 at the bottom.
    const fixed = 28 + 20 + 10 + 7 + 12 + 2;
    const u = Math.max(8.5, H ? (H - fixed) / 26.6 : 9.5);
    const hv = 3 * u, hw = 0.8 * u, hp = 1.6 * u;

    // time axis and the colour key
    const secs = n / hz, every = [1, 2, 5, 10].find((q) => (q * (X1 - X0)) / secs >= 30) || 10;
    g.push(s("line", { x1: X0, y1: 18, x2: X1, y2: 18, class: "rx-s-mute", "stroke-width": 0.8 }));
    for (let q = 0; q <= secs; q++) {
      g.push(s("line", { x1: x(q * hz), y1: 18, x2: x(q * hz), y2: q % every ? 21 : 23, class: "rx-s-mute", "stroke-width": 0.8 }));
      if (q % every === 0) g.push(s("text", { x: x(q * hz), y: 6.5, "text-anchor": "middle", "dominant-baseline": "central", class: "rx-mute rx-small", text: `${q} s` }));
    }
    [[-1, "−1"], [0, "0"], [1, "+1"]].forEach(([v, text], i) => g.push(
      s("rect", { x: i * 28, y: 2.5, width: 8, height: 8, rx: 1.5, class: `rx-${cls(v)}` }),
      s("text", { x: i * 28 + 11, y: 6.5, "dominant-baseline": "central", class: "rx-mute rx-small", text })));

    // verdict strips: a slot per value, so a run reads by its height as well as its colour
    let y = 28;
    const rows = [
      [["offline label"], (t) => +r.label[t], "offline label"],
      [["exact online", "monitor"], (t) => +r.exact[t], "exact online monitor"],
      [["learned circuit"], (t) => r.verdict[t], "learned circuit"],
    ];
    const out = spans(n, (t) => r.in_domain[t]).filter((p) => p[2] === "0");
    for (const [lines, at, name] of rows) {
      const slot = hv / 3;
      g.push(lbl(y + hv / 2, lines, "rx-ink rx-label"), s("rect", { x: X0, y, width: X1 - X0, height: hv, class: "rx-blank" }));
      WORD.forEach((w, v) => g.push(gut(y + (2 - v) * slot + slot / 2, w)));
      for (const [a, b, v] of spans(n, at)) {
        g.push(s("rect", { x: x(a), y: y + (2 - v) * slot + 1, width: x(b) - x(a), height: slot - 2, class: `rx-${cls(v - 1)}` },
          s("title", { text: `${name}: ${WORD[v]}, ${when(a, b)}` })));
      }
      for (const [a, b] of out) {
        g.push(s("rect", { x: x(a), y, width: x(b) - x(a), height: hv, class: "rx-blank", "fill-opacity": 0.85 }, s("title", { text: "outside the domain of the label" })));
      }
      y += hv + 5;
    }

    // the circuit's output code, highest threshold on top
    y += 5;
    const top = y;
    g.push(lbl(y + (8 * hw + 7) / 2, ["circuit output", "code, wires 0 to 7"], "rx-ink rx-small"), gut(y + hw / 2, "7"), gut(y + 7 * (hw + 1) + hw / 2, "0"));
    for (let w = O - 1; w >= 0; w--) {
      for (const [a, b, v] of spans(n, (t) => r.wires[t * O + w])) g.push(s("rect", { x: x(a), y, width: x(b) - x(a), height: hw, class: `rx-${cls(v - 1)}` }));
      y += hw + 1;
    }
    g.push(s("rect", { x: X0, y: top, width: X1 - X0, height: y - 1 - top, class: "rx-none", "pointer-events": "all" }, s("title", { text: "the circuit's eight output wires: its code of the robustness, wire 7 on top; wires 3 and 4 give its verdict" })));

    // predicate margins, −1 to +1; the band is where a predicate reads unknown
    y += 9;
    d.atoms.forEach((a, j) => {
      const mid = y + hp / 2, A = hp / 2 - 1.5;
      g.push(s("g", {},
        s("rect", { x: 0, y, width: X1, height: hp, class: "rx-none", "pointer-events": "all" }),
        lbl(mid, [SHORT[j]], "rx-ink rx-small"),
        s("rect", { x: X0, y: mid - BAND * A, width: X1 - X0, height: 2 * BAND * A, class: "rx-u-tint" }),
        s("polyline", { points: r.margins.map((m, t) => `${x(t + 0.5).toFixed(1)},${(mid - m[j] * A).toFixed(1)}`).join(" "), class: "rx-none rx-s-ink", "stroke-width": 1, "stroke-linejoin": "round" }),
        s("title", { text: `${a.name} ${a.bound}. Margin from −1 to +1, positive where the bound holds; the band is ±3/17, where the predicate reads unknown.` })));
      y += hp + 2;
    });

    const height = y;
    base.replaceChildren(...g);
    cursor.replaceChildren(s("path", { d: "M-4.5 12 h9 l-4.5 6 z", class: "rx-accent" }),
      s("line", { x1: 0, y1: 18, x2: 0, y2: height - 2, class: "rx-s-accent", "stroke-width": 1.3 }));
    svg.setAttribute("viewBox", `0 0 ${X1 + 4} ${height}`);
    svg.setAttribute("aria-label", `The ${r.key} run over ${fmt(n / hz, 1)} s: the offline label, the exact online monitor and the learned circuit as verdicts over time, the circuit's eight output wires, and the margins of the seven predicates. A cursor marks the current tick.`);
    paintTick();
  }

  const dim = (text) => h("span", { class: "rx-dim", text });
  function paintTick() {
    const r = run(), t = tick;
    cursor.setAttribute("transform", `translate(${x(t + 0.5).toFixed(2)} 0)`);
    scrub.value = t;
    scrub.setAttribute("aria-valuetext", `${fmt(t / hz, 2)} s`);
    readout.replaceChildren(`${fmt(t / hz, 2)} s`,
      dim(" · label "), r.in_domain[t] === "1" ? WORD[+r.label[t]] : "n/a",
      dim(" · exact monitor "), WORD[+r.exact[t]],
      dim(" · circuit "), WORD[r.verdict[t]]);
  }

  // Pointer on the traces moves the cursor; a mouse can drag it. Touch only
  // taps, so that a swipe still scrolls the page.
  const pick = (e) => {
    const b = svg.getBoundingClientRect(), vx = ((e.clientX - b.left) / b.width) * (X1 + 4);
    if (vx >= X0 - 4 && vx <= X1 + 4) setTick(Math.max(0, Math.min(run().n - 1, Math.floor(((vx - X0) / (X1 - X0)) * run().n))));
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    pick(e);
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) pick(e); });
  svg.addEventListener("lostpointercapture", () => { dragging = false; });
  svg.addEventListener("click", (e) => { if (e.pointerType !== "mouse") pick(e); });

  // ------------------------------------------------------------------
  // playback: the video's clock when there is a video, else 25 ticks a second

  let want = false, onScreen = false, media = false, seq = 0, following = false, timer = null, tries = 0, reloading = false;
  const probes = {};
  // The page lists the media files that exist (data-media on the figure), so a
  // missing video costs no failed request. Without that list, ask the server.
  const listed = fig && fig.dataset.media !== undefined ? fig.dataset.media.split(/\s+/) : null;
  const probe = (file) => {
    if (listed) return Promise.resolve(listed.includes(file));
    if (!(file in probes)) probes[file] = fetch(new URL(file, MEDIA), { method: "HEAD" }).then((r) => r.ok, () => false);
    return probes[file];
  };

  // Playback is started by the reader and pauses while the figure is off
  // screen. Any visible part counts, so a short window does not stop it.
  const step = () => {
    if (tick >= run().n - 1) { want = false; sync(); } else setTick(tick + 1);
  };
  new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; sync(); }).observe(root);

  function paint() {
    play.textContent = want ? "Pause" : "Play";
    play.setAttribute("aria-label", `${want ? "Pause" : "Play"} the replay`);
  }

  function sync() {
    const ticking = want && onScreen && !media;
    if (ticking && timer === null) timer = setInterval(step, 1000 / hz);
    if (!ticking && timer !== null) { clearInterval(timer); timer = null; }
    if (media && want && onScreen && video.paused) video.play().catch(() => { want = false; paint(); });
    if (media && !(want && onScreen) && !video.paused) video.pause();
    paint();
  }

  function toggle() {
    if (!want && tick >= run().n - 1) setTick(0);
    want = !want;
    sync();
  }

  function setTick(t, seek = true) {
    tick = t;
    if (seek && media && video.readyState >= 1) video.currentTime = (t + 0.5) / hz;
    paintTick();
  }

  // The video drives the cursor while it plays; a tick taken from the video
  // does not seek the video again.
  const fromVideo = () => {
    const t = Math.max(0, Math.min(run().n - 1, Math.floor(video.currentTime * hz + 1e-3)));
    if (t !== tick) setTick(t, false);
  };
  const follow = () => {
    if (!media || video.paused) { following = false; return; }
    fromVideo();
    requestAnimationFrame(follow);
  };
  video.addEventListener("loadedmetadata", () => {
    video.currentTime = (tick + 0.5) / hz;
    if (reloading) { reloading = false; sync(); }
  });
  video.addEventListener("play", () => { if (!following) { following = true; follow(); } });
  video.addEventListener("seeked", () => { if (media && video.paused) fromVideo(); });
  // the clock moves on a little after the last animation frame, so read it once more on pause
  video.addEventListener("pause", () => {
    if (media && !reloading) fromVideo();
    if (want && onScreen && !reloading) { want = false; sync(); }
  });
  video.addEventListener("ended", () => { want = false; sync(); });
  // A server that drops a range request leaves the video in a network error;
  // load it again a few times at the same tick before giving the video up.
  video.addEventListener("error", () => {
    if (!media) return;
    if (video.error && video.error.code === 2 && tries < 3) {
      tries++;
      reloading = true;
      video.load();
      return;
    }
    detach();
    layout(true);
    sync();
  });
  video.addEventListener("click", () => toggle());

  function detach() {
    media = false;
    reloading = false;
    vbox.hidden = true;
    if (video.hasAttribute("src")) {
      video.pause();
      video.removeAttribute("src");
      video.removeAttribute("poster");
      video.load();
    }
  }

  function choose(i) {
    k = i;
    want = false;
    detach();
    sync();
    const r = run(), token = ++seq;
    tries = 0;
    note.textContent = "Recorded run of the teacher policy, from the monitor's training set.";
    scrub.max = r.n - 1;
    tick = 0;
    layout(true);
    probe(r.video).then((ok) => {
      if (!ok || token !== seq) return;
      media = true;
      video.poster = new URL(r.poster, MEDIA).href;
      video.src = new URL(r.video, MEDIA).href;
      vbox.hidden = false;
      layout(true);
      sync();
    });
  }

  choose(0);
}
