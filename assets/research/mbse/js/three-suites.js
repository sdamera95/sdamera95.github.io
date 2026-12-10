// Three sensor suites of the sensor-suite study cross one rock field in the
// planar navigation example of the public repository: one trial per suite in
// the same scenario, replayed on the trial's own clock, with each suite's
// model-based attributes, its success rate over the campaign and its two ranks.
//
// The JSON holds, lengths in m and times in s:
//   field_m, start, goal   the side of the square field, and the two points the
//                          robot drives between
//   goal_radius_m          the distance from the goal at which a draw has arrived
//   robot_half_m           half the side of the robot's footprint
//   speed_m_s, step_s      the robot's speed, and the time a control step
//                          without a move takes
//   scenario               its name in the campaign, its rock density and
//                          ambient light, and the draws of a trial
//   campaign               the number of designs, scenarios and trials
//   rocks                  centre and radius of every rock
//   suites                 per suite, in the order of the panels: its id; its
//                          sensors (kind, range in the catalogue, range in this
//                          scenario's light, horizontal field of view); price and
//                          power (public repository, sensor catalogue of the
//                          navigation example); its rank on the model-based
//                          attributes alone and with the measured attributes, and
//                          its success rate over the campaign (public repository,
//                          sensor-suite campaign ranking table); this trial's
//                          success rate and time to goal (public repository,
//                          sensor-suite campaign trial table); and per draw the
//                          robot's position at every control step, how the draw
//                          ends, the first swept sample of a collision's last
//                          step that touches a rock, and the step at which each
//                          rock is first reported

import { h, s, loop, playButton, reducedMotion, fmt, clamp, path, load } from "../../common/js/base.js";

const KIND = { lidar: "3D lidar", laser: "2D laser", depth: "depth camera", camera: "RGB camera" };
const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen"];
const NARROW = 700; // root width below which the panels stack
const ROOMY = 1000; // root width from which a panel's two columns of facts sit side by side
const RATE = 4; // seconds of the trial per second of replay
const TICK = 40; // ms between frames
const HOLD = 2000; // ms on the last frame before the replay starts again
const CHAR = 5.9; // width of a label's character at 11 px, for placing labels

export function mount(root) {
  load("three-suites.json", import.meta.url)
    .then((d) => panel(root, d))
    .catch((e) => {
      console.error(e);
      root.replaceChildren(h("p", { class: "rx-failed", text: "This figure could not load its data." }));
    });
}

const capital = (x) => x[0].toUpperCase() + x.slice(1);
const plain = (v) => String(+v.toFixed(1));
const words = (su) => (su.sensors.length === 1 ? `${COUNT[1]} ${KIND[su.sensors[0].kind]}` : su.sensors.map((x) => KIND[x.kind]).join(", "));
const short = (su) => (su.sensors.length === 1 ? `the ${KIND[su.sensors[0].kind]} alone` : `the ${COUNT[su.sensors.length]}-sensor suite`);

// ------------------------------------------------------------------
// the clock of every draw

// A step takes its length over the robot's speed, and a step without a move
// takes one control period. A draw that collides ends at the first of the
// swept samples of its last step at which the footprint touches a rock.
function prepare(d) {
  return d.suites.map((su) => {
    const draws = su.draws.map((w) => {
      const at = [0];
      for (let i = 1; i < w.path.length; i++) {
        const hop = Math.hypot(w.path[i][0] - w.path[i - 1][0], w.path[i][1] - w.path[i - 1][1]);
        at.push(at[i - 1] + (hop > 0 ? hop / d.speed_m_s : d.step_s));
      }
      const pts = w.path.slice(), ts = at.slice(), n = pts.length - 1;
      if (w.contact) {
        pts[n] = w.contact;
        ts[n] = ts[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]) / d.speed_m_s;
      }
      return { pts, ts, end: w.end, T: ts[n], seenAt: w.seen.map((k) => (k < 0 ? Infinity : at[k])), key: JSON.stringify([pts, w.end]) };
    });
    const lead = draws[0];
    // the other draws' paths, each distinct one once
    const others = [...new Map(draws.filter((w) => w.key !== lead.key).map((w) => [w.key, w])).values()];
    // collisions by their point of contact, with the time of each draw's
    const hits = [];
    for (const w of draws.filter((x) => x.end === "collision")) {
      const at = w.pts[w.pts.length - 1];
      const same = hits.find((x) => x.at[0] === at[0] && x.at[1] === at[1]);
      if (same) same.ends.push(w.T);
      else hits.push({ at, ends: [w.T] });
    }
    return { su, draws, lead, others, hits, goals: draws.filter((w) => w.end === "goal").map((w) => w.T) };
  });
}

// the segment of a draw's path at time t and the fraction of it travelled
function segment(w, t) {
  const n = w.ts.length - 1;
  if (t >= w.T) return [n - 1, 1];
  let lo = 0, hi = n;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (w.ts[m] <= t) lo = m;
    else hi = m;
  }
  return [lo, (t - w.ts[lo]) / (w.ts[lo + 1] - w.ts[lo])];
}

// position at time t, and the heading of the last move made
function pose(w, t, heading0) {
  const [i, f] = segment(w, t);
  const a = w.pts[i], b = w.pts[i + 1];
  let th = heading0;
  for (let j = i; j >= 0; j--) {
    const dx = w.pts[j + 1][0] - w.pts[j][0], dy = w.pts[j + 1][1] - w.pts[j][1];
    if (dx || dy) { th = Math.atan2(dy, dx); break; }
  }
  return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), th];
}

const count = (ends, t) => ends.filter((e) => e <= t).length;

// ------------------------------------------------------------------
// the figure

function panel(root, d) {
  const S = prepare(d);
  const T = Math.max(...S.flatMap((P) => P.draws.map((w) => w.T)));
  const N = d.scenario.draws, M = d.rocks.length;
  const first = S.find((P) => P.su.rank_model_based === 1) ?? S[0];
  const best = S.find((P) => P.su.rank_with_measured === 1) ?? S[S.length - 1];
  // with reduced motion the figure opens on the end of the trials
  let t = reducedMotion() ? T : 0, held = 0, dragging = false;

  const tiles = S.map((P) => tile(d, P));
  const max = Math.ceil(T * 10) / 10;
  const scrub = h("input", { type: "range", class: "mb-three-suites-scrub", min: 0, max, step: 0.1, value: t, "aria-label": "Seconds since the robots set off" });
  const clock = h("span", { class: "mb-three-suites-clock" });
  const story = h("p", { class: "rx-account" });

  const ctl = loop(root, () => {
    if (dragging) return;
    if (t < T) { set(Math.min(T, t + (RATE * TICK) / 1000)); return; }
    held += TICK;
    if (held >= HOLD) set(0);
  }, TICK);
  const play = playButton(ctl, "the replay");
  // play pressed on the last frame starts the replay again at once
  play.addEventListener("click", () => { if (ctl.playing && t >= T) set(0); });
  // the replay waits while the reader holds the slider
  const release = () => { dragging = false; };
  scrub.addEventListener("pointerdown", () => {
    dragging = true;
    addEventListener("pointerup", release, { once: true });
    addEventListener("pointercancel", release, { once: true });
  });
  scrub.addEventListener("change", release);
  scrub.addEventListener("input", () => set(Math.min(T, +scrub.value)));

  const icon = (...marks) => s("svg", { viewBox: "0 0 22 12", width: 22, height: 12, "aria-hidden": "true", style: "--rx-minw: 0px" }, ...marks);
  const key = h("div", { class: "mb-three-suites-key" },
    h("span", {}, icon(s("circle", { cx: 11, cy: 6, r: 5, class: "mb-three-suites-rock" })), "rock not yet reported"),
    h("span", {}, icon(s("circle", { cx: 11, cy: 6, r: 5, class: "rx-ink" })), "rock on the map"),
    h("span", {}, icon(s("path", { d: "M2 6L20 0.5V11.5Z", class: "mb-three-suites-reach mb-three-suites-reach-key" })), "sensing reach"),
    h("span", {}, icon(s("path", { d: "M1 9L21 3", class: "rx-none mb-s-d", "stroke-width": 2 })), "paths of the draws"));

  const lede = `${capital(COUNT[S.length] ?? String(S.length))} sensor suites cross the same ${plain(d.field_m)} m rock field ${d.scenario.visibility < 1 ? "in low light" : "in full light"}, ${COUNT[N] ?? N} noise draws each.`;
  const grid = h("div", { class: "mb-three-suites" },
    h("div", { class: "mb-three-suites-top" }, h("p", { class: "rx-lede", text: lede }), key),
    h("div", { class: "mb-three-suites-tiles" }, ...tiles.map((x) => x.el)),
    h("div", { class: "rx-controls" }, play, scrub, clock),
    story);
  // the controls stay in view while a stacked panel is on screen
  root.classList.add("mb-three-suites-stage");
  root.append(grid);

  const map = (P) => P.lead.seenAt.filter((x) => x <= t).length;
  const all = (n) => (n === N ? `all ${N}` : `${n} of ${N}`);
  const outcome = (P) => {
    const hit = P.hits.reduce((n, x) => n + x.ends.length, 0);
    return hit === N ? `hit a rock in all ${N} draws` : `reached the goal in ${all(P.goals.length)} draws`;
  };
  // one sentence for the moment: the suite ranked first on the model-based
  // attributes beside the suite ranked first with the measured attributes
  function account() {
    const done = (P) => P.draws.every((w) => w.T <= t);
    const a = short(first.su), b = short(best.su);
    if (done(first) && done(best)) {
      const time = best.goals.length === N ? `, in ${fmt(best.su.trial.time_to_goal_s, 1)} s on average` : "";
      return `${capital(a)} ${outcome(first)}; ${b} ${outcome(best)}${time}.`;
    }
    const at = `At ${fmt(t, 1)} s`;
    if (done(first)) return `${at} ${a} has ${outcome(first)}; ${b} has ${map(best)} of ${M} rocks on its map.`;
    if (done(best)) return `${at} ${b} has ${outcome(best)}; ${a} has ${map(first)} of ${M} rocks on its map.`;
    return `${at} ${a} has ${map(first)} of ${M} rocks on its map and ${b} has ${map(best)}.`;
  }

  function set(v) {
    t = v;
    held = 0;
    tiles.forEach((x) => x.paint(t));
    scrub.value = t;
    scrub.setAttribute("aria-valuetext", `${fmt(t, 1)} s`);
    clock.textContent = `${fmt(t, 1)} s`;
    story.textContent = first === best ? "" : account();
  }

  new ResizeObserver(() => {
    const w = root.clientWidth;
    grid.classList.toggle("mb-three-suites-narrow", w < NARROW);
    grid.classList.toggle("mb-three-suites-mid", w >= NARROW && w < ROOMY);
    tiles.forEach((x) => x.size());
  }).observe(root);
  set(t);
}

// ------------------------------------------------------------------
// one suite's panel: the field from above, and the suite's attributes and ranks

// Where a label of width w goes beside the point (px, py): the side on which
// it covers the least of the rocks and the paths.
function beside(px, py, w, W, discs, gap = 9) {
  const hh = 13;
  let best = null;
  for (const dy of [0, -16, 16, -31, 31]) {
    for (const a of ["start", "end"]) {
      const x = a === "start" ? px + gap : px - gap, y = py + dy;
      const x0 = a === "start" ? x : x - w, x1 = x0 + w, y0 = y - hh / 2, y1 = y + hh / 2;
      if (x0 < 3 || x1 > W - 3 || y0 < 3 || y1 > W - 3) continue;
      let cost = 0;
      for (const [cx, cy, r] of discs) {
        const gx = Math.max(x0 - cx, 0, cx - x1), gy = Math.max(y0 - cy, 0, cy - y1);
        cost += Math.max(0, r - Math.hypot(gx, gy));
      }
      if (!best || cost < best.cost - 0.5) best = { x, y, a, cost };
    }
  }
  return best ?? { x: clamp(px - w / 2, 3, W - 3 - w), y: clamp(py + 15, 10, W - 10), a: "start" };
}

// A label on a plate, which keeps a count legible over a rock. The plate
// follows the text's own width.
function tag(cls) {
  const plate = s("rect", { class: "mb-three-suites-plate", rx: 2, height: 15 });
  const text = s("text", { class: `${cls} rx-label mb-three-suites-t`, "dominant-baseline": "central" });
  let said = null, at = null, plated = false;
  const fit = () => {
    const w = plated && said && at ? (text.getComputedTextLength() || said.length * CHAR) + 8 : 0;
    plate.setAttribute("width", w.toFixed(1));
    if (!w) return;
    plate.setAttribute("x", (at.a === "start" ? at.x - 4 : at.x - w + 4).toFixed(1));
    plate.setAttribute("y", (at.y - 7.5).toFixed(1));
  };
  return {
    el: s("g", {}, plate, text),
    put(p) {
      at = p;
      text.setAttribute("x", p.x.toFixed(1));
      text.setAttribute("y", p.y.toFixed(1));
      text.setAttribute("text-anchor", p.a);
      fit();
    },
    say(str, onPlate = false) {
      if (str === said) return;
      said = str;
      plated = onPlate;
      text.textContent = str;
      fit();
    },
  };
}

function tile(d, P) {
  const su = P.su, N = P.draws.length, lead = P.lead;
  const heading0 = Math.atan2(d.goal[1] - d.start[1], d.goal[0] - d.start[0]);
  const name = su.id.replace("-", " ");
  const g = P.goals.length;
  const svg = s("svg", { role: "img", class: "mb-three-suites-field", style: "--rx-minw: 0px",
    "aria-label": `${capital(words(su))}, ${name}, on the ${plain(d.field_m)} m field of ${d.rocks.length} rocks, seen from above: the robot with its sensing reach, the rocks on its map, the paths of its ${N} draws from the start towards the goal and a cross where a draw ends in a collision. ${g} of ${N} draws reach the goal.` });

  const ground = s("rect", { class: "mb-three-suites-ground", x: 0.5, y: 0.5 });
  // the widest reach lowest, so that every sensor's outline shows
  const sensors = su.sensors.slice().sort((a, b) => b.reach_m - a.reach_m);
  // each reach as a tint under the rocks and an outline over them
  const reach = s("g", {}, ...sensors.map((x) =>
    s("path", { class: "mb-three-suites-reach" }, s("title", { text: `${KIND[x.kind]}: range ${plain(x.max_range_m)} m${x.reach_m < x.max_range_m ? ` in the catalogue, ${plain(x.reach_m)} m in this light` : ""}, field of view ${Math.round((x.h_fov_rad * 180) / Math.PI)}°` }))));
  const rim = s("g", {}, ...sensors.map(() => s("path", { class: "mb-three-suites-rim" })));
  const rocks = d.rocks.map(() => s("circle", { class: "mb-three-suites-rock" }));
  const startMark = s("circle", { class: "rx-none rx-s-mute", "stroke-width": 1.2 });
  const goalMark = s("circle", { class: "rx-none rx-s-ink", "stroke-width": 1.4 });
  const goalDot = s("circle", { class: "rx-ink", r: 1.6 });
  const thin = P.others.map(() => s("path", { class: "rx-none mb-s-d mb-three-suites-thin" }));
  const trail = s("path", { class: "rx-none mb-s-d mb-three-suites-trail" });
  const robot = s("rect", { class: "rx-ink mb-three-suites-robot" });
  const crosses = P.hits.map(() => s("g", {}, s("path", { class: "mb-three-suites-halo" }), s("path", { class: "mb-s-x" })));
  const startText = tag("rx-mute"), goalText = tag("rx-ink"), hitText = P.hits.map(() => tag("rx-ink"));
  startText.say("start");
  svg.append(ground, reach, ...rocks, rim, startMark, goalMark, goalDot, ...thin, trail, robot, ...crosses, startText.el, goalText.el, ...hitText.map((x) => x.el));

  const pct = Math.round(su.campaign_success_rate * 100);
  const sw = (c) => h("span", { class: `mb-three-suites-sw ${c}` });
  const el = h("div", { class: "mb-three-suites-tile" },
    h("p", { class: "mb-three-suites-head" }, h("strong", { text: capital(words(su)) }), h("span", { text: name })),
    svg,
    h("div", { class: "mb-three-suites-facts" },
      h("div", {}, sw("mb-three-suites-swm"), "model-based attributes"),
      h("div", { class: "mb-three-suites-rank", text: `rank ${su.rank_model_based} of ${d.campaign.designs}` }),
      h("div", { text: `price $${su.price_usd.toLocaleString("en-US")}, power ${Math.round(su.power_w)} W` }),
      h("div", {}, sw("mb-three-suites-swd"), "with measured attributes"),
      h("div", { class: "mb-three-suites-rank", text: `rank ${su.rank_with_measured} of ${d.campaign.designs}` }),
      h("div", { text: `campaign success rate ${pct}%` })));

  let W = 0, k = 1, now = 0, on = [];
  const X = (x) => x * k, Y = (y) => W - y * k;
  const line = (w, t) => {
    const [i, f] = segment(w, t);
    const a = w.pts[i], b = w.pts[i + 1];
    return path([...w.pts.slice(0, i + 1), [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]].map(([x, y]) => [X(x), Y(y)]));
  };
  const hitLabel = (n) => `${n} of ${N} draws hit a rock here`;
  const goalLabel = (n) => (n ? `${n} of ${N} draws reach the goal` : "goal");

  function size() {
    const w = svg.clientWidth || 360;
    if (w === W) return;
    W = w;
    k = W / d.field_m;
    svg.setAttribute("viewBox", `0 0 ${W} ${W}`);
    ground.setAttribute("width", W - 1);
    ground.setAttribute("height", W - 1);
    rocks.forEach((c, j) => {
      const [x, y, r] = d.rocks[j];
      c.setAttribute("cx", X(x).toFixed(2));
      c.setAttribute("cy", Y(y).toFixed(2));
      c.setAttribute("r", (r * k).toFixed(2));
    });
    // a sensor's reach about the robot at the origin, heading along +x
    sensors.forEach((x, j) => {
      const R = x.reach_m * k, a = x.h_fov_rad / 2;
      const dd = a >= Math.PI - 1e-3
        ? `M${R} 0A${R} ${R} 0 1 1 ${-R} 0A${R} ${R} 0 1 1 ${R} 0Z`
        : `M0 0L${(R * Math.cos(a)).toFixed(2)} ${(-R * Math.sin(a)).toFixed(2)}A${R.toFixed(2)} ${R.toFixed(2)} 0 ${2 * a > Math.PI ? 1 : 0} 1 ${(R * Math.cos(a)).toFixed(2)} ${(R * Math.sin(a)).toFixed(2)}Z`;
      reach.children[j].setAttribute("d", dd);
      rim.children[j].setAttribute("d", dd);
    });
    const half = d.robot_half_m * k;
    for (const [key, v] of [["x", -half], ["y", -half], ["width", 2 * half], ["height", 2 * half]]) robot.setAttribute(key, v.toFixed(2));
    for (const [c, at, r] of [[startMark, d.start, 3.5], [goalMark, d.goal, d.goal_radius_m * k], [goalDot, d.goal, 1.6]]) {
      c.setAttribute("cx", X(at[0]).toFixed(2));
      c.setAttribute("cy", Y(at[1]).toFixed(2));
      c.setAttribute("r", r.toFixed(2));
    }

    // labels keep clear of the rocks and of the paths
    const discs = d.rocks.map(([x, y, r]) => [X(x), Y(y), r * k]);
    for (const w of P.draws) for (const [x, y] of w.pts) discs.push([X(x), Y(y), 5]);
    const place = (text, px, py, w, gap) => {
      const at = beside(px, py, w, W, discs, gap);
      text.put(at);
      const x0 = at.a === "start" ? at.x : at.x - w;
      for (let x = x0; x <= x0 + w; x += 10) discs.push([x, at.y, 9]);
    };
    place(startText, X(d.start[0]), Y(d.start[1]), 5 * CHAR);
    place(goalText, X(d.goal[0]), Y(d.goal[1]), goalLabel(g).length * CHAR);
    P.hits.forEach((hit, j) => {
      // the cross reaches past the robot it lies on
      const cx = X(hit.at[0]), cy = Y(hit.at[1]), arm = Math.max(6.5, 1.9 * half);
      const dd = `M${(cx - arm).toFixed(2)} ${(cy - arm).toFixed(2)}l${2 * arm} ${2 * arm}m0 ${-2 * arm}l${-2 * arm} ${2 * arm}`;
      [...crosses[j].children].forEach((p) => p.setAttribute("d", dd));
      place(hitText[j], cx, cy, hitLabel(hit.ends.length).length * CHAR, arm + 6);
    });
    on = [];
    paint(now);
  }

  function paint(t) {
    now = t;
    if (!W) return;
    const [x, y, th] = pose(lead, t, heading0);
    const at = `translate(${X(x).toFixed(2)} ${Y(y).toFixed(2)}) rotate(${((-th * 180) / Math.PI).toFixed(2)})`;
    reach.setAttribute("transform", at);
    rim.setAttribute("transform", at);
    robot.setAttribute("transform", at);
    rocks.forEach((c, j) => {
      const seen = t >= lead.seenAt[j];
      if (seen === on[j]) return;
      on[j] = seen;
      c.setAttribute("class", seen ? "rx-ink" : "mb-three-suites-rock");
    });
    trail.setAttribute("d", line(lead, t));
    P.others.forEach((w, j) => thin[j].setAttribute("d", line(w, t)));
    P.hits.forEach((hit, j) => {
      const n = count(hit.ends, t);
      crosses[j].setAttribute("visibility", n ? "visible" : "hidden");
      hitText[j].say(n ? hitLabel(n) : "", true);
    });
    const arrived = count(P.goals, t);
    goalText.say(goalLabel(arrived), arrived > 0);
  }

  return { el, size, paint };
}
