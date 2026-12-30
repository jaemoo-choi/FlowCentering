"use strict";
// The samples of the page, the comparison rows and the gallery, from data/gallery.js; then the interactive figure, the tabs, and the curves of the results.
// The gallery shows METHODS and the comparison rows show MODELS. The files of a method are in media/<set>/<key>/.

const METHODS = [
  { key: "base", name: "Base" },
  { key: "flowsfc", name: "FlowSFC", family: "sfc" },
  { key: "flowsec", name: "FlowSEC", family: "sec" },
];

const MODELS = [
  { key: "base_nocfg", name: "Base", tag: "w/o CFG" },
  { key: "base", name: "Base", tag: "with CFG" },
  { key: "rvm_nocfg", name: "RVM", tag: "w/o CFG", kin: "rvm" },
  { key: "diffusionnft", name: "DiffusionNFT", tag: "w/o CFG", kin: "rvm" },
  { key: "guidancenft", name: "GuidanceNFT", kin: "sfc" },
  { key: "diffusionart", name: "DiffusionART", kin: "sec" },
  METHODS[1],
  METHODS[2],
];

const SETS = {
  wan21: {
    tab: "Wan2.1-T2V",
    video: true,
    note: "Videos of the VBench evaluation on Wan2.1-T2V-1.3B, with 53 frames at 480×832, 16 sampling steps, and CFG scale 5. The models receive the full prompt under the videos. The prompts are selected to show clear improvements over the base model.",
  },
  sd35_cfg: {
    tab: "SD3.5-M with CFG",
    note: "Images of the OCR evaluation on SD3.5-M at 512×512, with 40 sampling steps and CFG scale 3. The marked words are the text to render, and the prompts are selected to show clear improvements over the base model, which misses it.",
  },
  sd35_offpolicy: {
    tab: "SD3.5-M off-policy",
    note: "The same evaluation after fine-tuning with off-policy CFG rollouts. The marked words are the text to render, and the prompts are selected to show clear improvements over the base model, which misses it.",
  },
  sd35_nocfg: {
    tab: "SD3.5-M without CFG",
    note: "The same evaluation without CFG, for the base model and for both of our models. The marked words are the text to render, and the prompts are selected to show clear improvements over the base model, which misses it.",
  },
  dmd: {
    tab: "DMD student",
    note: "Images of the 4-step DMD student distilled from SD3.5-M at 512×512, without CFG. The marked words are the text to render, and the prompts are selected to show clear improvements over the base model, which misses it.",
  },
};

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const src = (set, method, item, ext) => `media/${set}/${method}/${item.file}.${ext}`;

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...children.filter((c) => c != null));
  return e;
}

function star() {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("class", "star");
  s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", "#star");
  s.append(u);
  return s;
}

const marker = (method) => (method.family ? star() : el("i", { class: `dot ${method.kin ?? ""}` }));
const label = (method) => (method.tag ? `${method.name} (${method.tag})` : method.name);

// ---- Videos of one row play together: they start once all are ready, and start again once all have ended. ----

class Row {
  constructor(root) {
    this.root = root;
    this.videos = [...root.querySelectorAll("video")];
    this.playing = !reduced.matches;
    this.visible = false;
    this.run = 0;
    for (const v of this.videos) {
      v.addEventListener("ended", () => this.ended());
      v.addEventListener("error", () => { if (v.getAttribute("src")) v.parentElement.classList.add("failed"); });
    }
  }

  live() { return this.videos.filter((v) => !v.error); }

  async show() {
    this.visible = true;
    clearTimeout(this.release);
    if (!this.playing) return;
    const run = ++this.run;
    for (const v of this.videos) if (!v.getAttribute("src")) { v.preload = "auto"; v.src = v.dataset.src; }
    this.live().forEach(play); // a muted video has to be started before iOS loads its frames
    await Promise.all(this.videos.map(ready));
    if (run !== this.run || !this.visible) return;
    this.restart();
  }

  restart() {
    for (const v of this.live()) { v.currentTime = 0; play(v); }
  }

  ended() {
    if (!this.visible || !this.playing || this.live().some((v) => !v.ended)) return;
    const run = this.run;
    setTimeout(() => { if (run === this.run && this.visible && this.playing) this.restart(); }, 350);
  }

  hide() {
    this.visible = false;
    this.run++;
    this.videos.forEach((v) => v.pause());
    this.release = setTimeout(() => this.videos.forEach((v) => { v.removeAttribute("src"); v.load(); }), 4000);
  }

  toggle(button) {
    this.playing = !this.playing;
    button.textContent = this.playing ? "Pause" : "Play";
    if (!this.playing) { this.run++; this.videos.forEach((v) => v.pause()); return; }
    if (this.live().every((v) => v.getAttribute("src") && !v.ended)) this.live().forEach(play);
    else this.show();
  }
}

function play(v) { const p = v.play(); if (p) p.catch(() => {}); }

function ready(v) {
  if (v.error || v.readyState >= 3) return Promise.resolve();
  return new Promise((done) => {
    const t = setTimeout(done, 15000);
    for (const e of ["canplay", "error"]) v.addEventListener(e, () => { clearTimeout(t); done(); }, { once: true });
  });
}

const rows = new WeakMap();
const watcher = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const row = rows.get(e.target);
    if (e.isIntersecting && e.intersectionRatio >= 0.35) { if (!row.visible) row.show(); }
    else if (row.visible) row.hide();
  }
}, { threshold: [0, 0.35] });

function watch(root) { const r = new Row(root); rows.set(root, r); watcher.observe(root); return r; }
function unwatch(root) { const r = rows.get(root); if (r) { watcher.unobserve(root); r.hide(); } }

// ---- One sample, one row ----

function sample(set, method, item, caption, models = METHODS) {
  const video = SETS[set].video;
  const about = `${label(method)}: ${item.prompt}`;
  const media = video
    ? el("video", { muted: true, playsinline: true, preload: "none", poster: src(set, method.key, item, "jpg"), "data-src": src(set, method.key, item, "mp4"), "aria-label": about })
    : el("img", { src: src(set, method.key, item, "jpg"), width: 512, height: 512, alt: about, loading: "lazy", decoding: "async" });
  if (video) media.muted = true;
  return el("figure", { class: `sample ${method.family ? "ours " + method.family : ""}` },
    el("figcaption", {}, marker(method), caption ?? (method.family ? `${method.name} (Ours)` : method.name), method.tag ? el("small", {}, method.tag) : null),
    el("button", { type: "button", class: video ? "tile" : "tile square", "aria-label": `Enlarge ${about}`, onclick: () => enlarge(set, item, method, models) }, media));
}

function promptText(item) {
  const p = el("p");
  if (!item.text) { p.append(item.prompt); return p; }
  const at = item.prompt.indexOf(`"${item.text}"`);
  p.append(item.prompt.slice(0, at), el("mark", {}, `“${item.text}”`), item.prompt.slice(at + item.text.length + 2));
  return p;
}

function comparison(set, item, full, models = METHODS) {
  const samples = el("div", { class: models === METHODS ? "trio" : "all" }, ...models.map((m) => sample(set, m, item, null, models)));
  const head = el("div", { class: "row-head" }, promptText(item));
  const root = el("article", { class: "row" }, head, samples);
  if (SETS[set].video) {
    const row = watch(samples);
    const button = el("button", { type: "button", class: "small" }, row.playing ? "Pause" : "Play");
    button.addEventListener("click", () => row.toggle(button));
    head.append(button);
  }
  if (full && item.full) root.append(el("p", { class: "full" }, el("b", {}, "Full prompt"), item.full));
  return { root, samples };
}

function comparisonRows() {
  const box = document.getElementById("rows");
  for (const id of box.dataset.rows.split(" ")) {
    const [set, n] = id.split("/");
    box.append(comparison(set, GALLERY[set][+n], false, MODELS).root);
  }
}

// ---- Gallery ----

function gallery() {
  const box = document.getElementById("viewer-gallery");
  const tabs = el("div", { class: "tabs", role: "group", "aria-label": "Setting" });
  // The notes lie on top of each other and only one is visible, so the buttons below them stay at the same place in every tab.
  const notes = el("div", { class: "notes" }, ...Object.entries(SETS).map(([name, s]) => el("p", { class: "note", "data-set": name }, s.note)));
  const strip = el("div", { class: "strip", role: "group", "aria-label": "Prompts" });
  const stage = el("div");
  const count = el("output", { "aria-live": "polite" });
  const steps = el("div", { class: "step" },
    el("button", { type: "button", class: "round", "aria-label": "Previous prompt", onclick: () => show(index - 1) }, "‹"), count,
    el("button", { type: "button", class: "round", "aria-label": "Next prompt", onclick: () => show(index + 1) }, "›"));
  let set, index = 0, current;

  function open(name) {
    set = name;
    for (const b of tabs.children) b.setAttribute("aria-pressed", b.dataset.set === set);
    for (const p of notes.children) p.toggleAttribute("data-on", p.dataset.set === set);
    strip.className = SETS[set].video ? "strip" : "strip square";
    strip.replaceChildren(...GALLERY[set].map((item, n) =>
      el("button", { type: "button", "aria-label": item.text ?? item.prompt, title: item.text ?? item.prompt, onclick: () => show(n) }, el("img", { src: src(set, "thumb", item, "jpg"), alt: "", loading: "lazy" }))));
    strip.scrollLeft = 0;
    show(0);
  }

  function show(n) {
    const items = GALLERY[set];
    index = (n + items.length) % items.length;
    if (current) unwatch(current.samples);
    count.textContent = `${index + 1} / ${items.length}`;
    current = comparison(set, items[index], true);
    stage.replaceChildren(current.root);
    [...strip.children].forEach((b, k) => (k === index ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
    const b = strip.children[index];
    strip.scrollTo({ left: b.offsetLeft - strip.offsetLeft - (strip.clientWidth - b.clientWidth) / 2, behavior: reduced.matches ? "auto" : "smooth" });
  }

  for (const [name, s] of Object.entries(SETS)) tabs.append(el("button", { type: "button", "data-set": name, onclick: () => open(name) }, s.tab));
  box.append(tabs, notes, strip, steps, stage);
  box.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    show(index + (e.key === "ArrowLeft" ? -1 : 1));
  });
  let x = null, y = null;
  stage.addEventListener("touchstart", (e) => { [x, y] = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : [null, null]; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (x === null) return;
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    x = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.6 * Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
  }, { passive: true });
  open(Object.keys(SETS)[0]);
}

// ---- Enlarged view: one sample at a time; a video keeps its time when the model is switched ----

function enlarge(set, item, method, models) {
  const box = document.getElementById("viewer"), stage = box.querySelector(".viewer-media"), tabs = box.querySelector(".tabs");
  const title = document.getElementById("viewer-title");
  title.replaceChildren(...promptText(item).childNodes);
  const pick = (m) => {
    const old = stage.querySelector("video"), t = old ? old.currentTime : 0;
    if (SETS[set].video) {
      const v = el("video", { playsinline: true, loop: true, controls: true, poster: src(set, m.key, item, "jpg"), src: src(set, m.key, item, "mp4"), "aria-label": `${label(m)}: ${item.prompt}` });
      v.muted = true;
      v.addEventListener("loadedmetadata", () => { v.currentTime = t; if (!reduced.matches) play(v); }, { once: true });
      stage.replaceChildren(v);
    } else stage.replaceChildren(el("img", { src: src(set, m.key, item, "jpg"), alt: `${label(m)}: ${item.prompt}` }));
    for (const b of tabs.children) b.setAttribute("aria-pressed", b.dataset.key === m.key);
    show(m);
  };
  const show = (m) => { // on a phone the names do not fit in one line, so the chosen one is moved into view
    const b = [...tabs.children].find((x) => x.dataset.key === m.key);
    tabs.scrollLeft = b.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - b.clientWidth) / 2;
  };
  tabs.replaceChildren(...models.map((m) => el("button", { type: "button", "data-key": m.key, onclick: () => pick(m) }, label(m))));
  pick(method);
  box.showModal();
  show(method);
}

function setUpViewer() {
  const box = document.getElementById("viewer");
  box.querySelector("[data-close]").addEventListener("click", () => box.close());
  box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
  box.addEventListener("close", () => box.querySelector(".viewer-media").replaceChildren());
}

// ---- One form, different centers: an illustration. Twelve made-up endpoints; every arrow is computed from the formula of the chosen method. ----

const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const mean2 = (p) => [avg(p.map((q) => q[0])), avg(p.map((q) => q[1]))];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const FAMILY = { rvm: "rvm", nft: "rvm", srl: "sfc", gnft: "sfc", sfc: "sfc", art: "sec", sec: "sec" };
const LONG = 2.5; // drawn length of an update per unit of advantage times distance
const RHO = 62; // limit of the clipping of FlowSRL, in the units of the picture
const FORM = { gnft: "mae", srl: "clip" }; // what a method does to the residuals before they are averaged

// One scene for all methods: the endpoints of a group under a reward with a large and a smaller mode, in three clusters of four. A cluster is the set of
// rollouts through one state (RVM and SFC families) or of samples from nearby noise (FlowSEC). In the picture of the predicted endpoint, the update of the velocity
// R (v_tgt - center) is the displacement R (x_0 - center).
const SCENE = (() => {
  const modes = [{ at: [112, 172], width: 62, height: 0.82 }, { at: [424, 172], width: 90, height: 1 }];
  const part = (m, p) => m.height * Math.exp(-((p[0] - m.at[0]) ** 2 + (p[1] - m.at[1]) ** 2) / (2 * m.width ** 2));
  const points = [[216, 222], [221, 180], [158, 212], [189, 169], [334, 66], [310, 101], [381, 100], [335, 125], [305, 255], [338, 282], [344, 211], [365, 260]];
  const reward = points.map((p) => modes.reduce((s, m) => s + part(m, p), 0));
  const slope = points.map((p) => [0, 1].map((k) => modes.reduce((s, m) => s - ((p[k] - m.at[k]) / m.width ** 2) * part(m, p), 0)));
  const r = avg(reward), std = Math.sqrt(avg(reward.map((x) => (x - r) ** 2))), advantage = reward.map((x) => (x - r) / std);
  const clusters = [0, 1, 2].map((k) => [0, 1, 2, 3].map((n) => 4 * k + n)), means = clusters.map((c) => mean2(c.map((n) => points[n]))), mean = mean2(points);
  // DiffusionART: the covariance over the group. FlowSEC: the differences to the four samples of the cluster. Both are scaled to one RMS over the group.
  const shared = [0, 1].map((k) => avg(points.map((p, n) => (reward[n] - r) * (p[k] - mean[k]))));
  const own = points.map((p, n) => [0, 1].map((k) => avg(clusters[Math.floor(n / 4)].map((m) => (reward[m] - reward[n]) * (points[m][k] - p[k])))));
  const unit = (d) => { const rms = Math.sqrt(avg(d.map((v) => dot(v, v)))); return d.map((v) => v.map((x) => (32 * x) / rms)); };
  return { modes, points, slope, advantage, clusters, means, mean, moves: { art: unit(points.map(() => shared)), sec: unit(own) } };
})();

// The two parts of the mean update at one state for a center and a constant added to every advantage. GuidanceNFT ("mae") divides each residual by its mean absolute
// value; the common factor "unit" only keeps the drawn lengths comparable. FlowSRL ("clip") has the target v_ref + clip(v_theta + R (v_tgt - v_psi) - v_ref). At the
// first iteration v_theta is v_ref, so the clipping scales every step R (v_tgt - v_psi) that is longer than RHO down to RHO.
function stateUpdate(state, center, constant, form) {
  const points = SCENE.clusters[state].map((n) => SCENE.points[n]), advantage = SCENE.clusters[state].map((n) => SCENE.advantage[n]), r = avg(advantage);
  const residual = points.map((p) => [p[0] - center[0], p[1] - center[1]]);
  const mae = residual.map((v) => (Math.abs(v[0]) + Math.abs(v[1])) / 2), unit = avg(mae);
  const factor = residual.map((v, i) => (form === "mae" ? unit / mae[i] : form === "clip" ? Math.min(1, RHO / (LONG * Math.abs(advantage[i] + constant) * Math.hypot(...v))) : 1));
  const used = residual.map((v, i) => v.map((x) => factor[i] * x));
  const m = mean2(used);
  const term = [0, 1].map((k) => avg(used.map((v, i) => (advantage[i] - r) * (v[k] - m[k]))));
  const force = m.map((x) => (r + constant) * x);
  return { term, force, move: term.map((x, k) => x + force[k]) };
}

// The centers at the three states. The old velocity misses the means, so that one state moves downhill without any constant, and the current velocity is where the first update has moved it. The auxiliary velocity
// is at the means when it is learned well, and drawn toward the middle of the group when it is not.
SCENE.centers = (() => {
  const { means, mean } = SCENE, shift = [[64, 18], [-34, 40], [-24, -44]], drawn = [0.8, 0.5, 0.5];
  const nft = means.map((m, k) => [m[0] + shift[k][0], m[1] + shift[k][1]]);
  const rvm = nft.map((c, k) => { const { move } = stateUpdate(k, c, 0); return [c[0] + 1.5 * move[0], c[1] + 1.5 * move[1]]; });
  return { rvm, nft, fit: means, miss: means.map((m, k) => [m[0] + drawn[k] * (mean[0] - m[0]), m[1] + drawn[k] * (mean[1] - m[1])]) };
})();

function explorer() {
  const box = document.getElementById("explorer"), stage = box.querySelector(".stage"), slider = box.querySelector("input"), out = box.querySelector("output");
  const [first, second] = [...box.querySelectorAll(".scene")].map((e) => ({ pic: e.querySelector("svg"), tests: e.querySelector(".tests") }));
  const single = box.querySelector(".says .tests");
  const says = [...box.querySelectorAll(".say, .formula")], buttons = [...box.querySelectorAll("button[data-method]")];
  let method = "rvm", centers = SCENE.centers.rvm, others = SCENE.centers.miss, frame = 0;

  const svg = (tag, attrs, ...children) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...children);
    return e;
  };
  const text = (x, y, s, c = "", anchor = "middle") => svg("text", { x, y, class: c, "text-anchor": anchor }, s);
  const line = (a, b, c) => svg("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: c });
  const circle = (p, r, c) => svg("circle", { cx: p[0], cy: p[1], r, class: c });
  const starAt = ([x, y], size, c) => svg("path", { d: "M12 1.6l3.1 6.5 7.1.9-5.2 4.9 1.4 7L12 17.5l-6.4 3.4 1.4-7L1.8 9l7.1-.9z", transform: `translate(${x} ${y}) scale(${size / 24}) translate(-12 -12)`, class: `c-star ${c}` });
  const arrow = (a, b, c, w) => {
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (n < 3) return svg("g", {});
    const u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], h = Math.min(w * 3, 0.62 * n), neck = [b[0] - u[0] * h, b[1] - u[1] * h], s = 0.45 * h;
    return svg("g", { class: `arrow ${c}` },
      svg("line", { x1: a[0], y1: a[1], x2: neck[0] + u[0], y2: neck[1] + u[1], "stroke-width": Math.min(w, 0.42 * h) }),
      svg("path", { d: `M${b[0]} ${b[1]}L${neck[0] - u[1] * s} ${neck[1] + u[0] * s}L${neck[0] + u[1] * s} ${neck[1] - u[0] * s}Z` }));
  };
  // The two modes are drawn with their contours. The other lines are few:
  // a group is a pale disc without an outline, and a state has one arrow, plus a pale one where the reward term alone would go elsewhere.
  const land = () => [
    ...SCENE.modes.flatMap((m) => [0.12, 0.3, 0.5, 0.7, 0.88].filter((q) => q < m.height).map((q) => circle(m.at, m.width * Math.sqrt(2 * Math.log(m.height / q)), "hill"))),
    text(84, 122, "Smaller mode", "t-reward"), text(470, 122, "Large mode", "t-reward")];
  const ends = (constant) => SCENE.points.map((p, n) => circle(p, 6.5, SCENE.advantage[n] + constant > 0 ? "end plus" : "end"));
  const ICON = { good: "#yes", bad: "#no", near: "#near" };
  const mark = (tests, name, kind, words) => {
    const e = tests.querySelector(`[data-live="${name}"]`);
    e.className = kind;
    e.replaceChildren(svg("svg", { viewBox: "0 0 20 20", "aria-hidden": "true" }, svg("use", { href: ICON[kind] })), words);
  };

  function drawStates(pic, tests, at, constant) {
    const { means } = SCENE, family = FAMILY[method], form = FORM[method];
    const now = at.map((c, k) => stateUpdate(k, c, constant, form).move), alone = means.map((m, k) => stateUpdate(k, m, 0).term);
    const to = (k, v) => [means[k][0] + LONG * v[0], means[k][1] + LONG * v[1]], falls = now.map((v, k) => dot(v, alone[k]) < 0);
    const apart = at.some((c, k) => Math.hypot(c[0] - means[k][0], c[1] - means[k][1]) > 1), [x, y] = at[0];
    pic.replaceChildren(...land(), ...means.map((m) => circle(m, 50, "group")), text(328, 322, "Rollouts through one state", "t-note"),
      ...(apart ? at.map((c, k) => line(c, means[k], "link")) : []), ...ends(constant),
      ...now.flatMap((v, k) => [...(LONG * Math.hypot(v[0] - alone[k][0], v[1] - alone[k][1]) > 5 ? [arrow(means[k], to(k, alone[k]), "alone", 6.6)] : []), arrow(means[k], to(k, v), falls[k] ? "down" : "up", 6.6)]),
      ...at.map((c) => starAt(c, 28, family)), apart ? text(x, y - 21, "Center", `t-center ${family}`) : text(x + 18, y + 6, "Center", `t-center ${family}`, "start"));
    const down = falls.filter(Boolean).length;
    if (apart) mark(tests, "offset", "bad", "The constant changes the additional force");
    else if (form) mark(tests, "offset", "near", `The constant acts only through the ${form === "mae" ? "normalization" : "clipping"}`);
    else mark(tests, "offset", "good", "The constant changes nothing");
    mark(tests, "uphill", down ? "bad" : "good", down ? `${down} of 3 states ${down > 1 ? "move" : "moves"} downhill` : "Every state moves uphill");
  }

  function drawSamples(pic, tests, constant) {
    const { points, slope, means, mean, moves } = SCENE, d = moves[method], own = method === "sec", falls = d.map((v, n) => dot(v, slope[n]) < 0);
    pic.replaceChildren(...land(), ...(own ? [...means.map((m) => circle(m, 50, "group")), text(328, 322, "Samples from nearby noise", "t-note")] : []),
      ...points.map((p, n) => arrow(p, [p[0] + d[n][0], p[1] + d[n][1]], falls[n] ? "down" : "up", 4.6)),
      ...(own ? points.map((p) => starAt(p, 18, "sec")) : ends(constant)),
      ...(own ? [text(176, 272, "Each sample is a center", "t-center sec")] : [starAt(mean, 30, "sec"), text(mean[0], mean[1] + 33, "Center", "t-center sec")]));
    const down = falls.filter(Boolean).length;
    mark(tests, "offset", "good", "The constant changes nothing");
    mark(tests, "uphill", down ? "bad" : "good", down ? `${down} of ${d.length} samples move downhill` : "Every sample moves uphill");
  }

  function draw() {
    const c = +slider.value, family = FAMILY[method];
    out.textContent = `${c < 0 ? "−" : c > 0 ? "+" : ""}${Math.abs(c).toFixed(2)}`;
    if (family === "sec") return drawSamples(first.pic, single, c);
    drawStates(first.pic, family === "sfc" ? first.tests : single, centers, c);
    if (family === "sfc") drawStates(second.pic, second.tests, others, c);
  }

  function pick(m) {
    const was = FAMILY[method], family = FAMILY[m], { rvm, nft, fit, miss } = SCENE.centers, to = { rvm, nft }[m] ?? fit;
    const from = centers, split = family === "sfc", enters = split && was !== "sfc", moved = family !== "sec" && was !== "sec" && from !== to;
    method = m;
    stage.classList.toggle("split", split);
    box.querySelector("[data-name]").textContent = buttons.find((b) => b.dataset.method === m).textContent;
    for (const b of buttons) b.setAttribute("aria-pressed", b.dataset.method === m);
    for (const s of says) if (s.dataset.method) s.toggleAttribute("data-on", s.dataset.method === m);
    for (const k of box.querySelectorAll("[data-for]")) k.hidden = !k.dataset.for.split(" ").includes(m);
    box.querySelector("[data-label]").textContent = `Add a constant to every ${family === "sec" ? "reward" : "advantage"}`;
    first.pic.setAttribute("aria-label", `Illustration of the endpoints of a group under a reward with a large and a smaller mode, with the center and the update of ${family === "sec" ? "each sample" : "each state"}${split ? ", when the auxiliary velocity is learned well" : ""}`);
    cancelAnimationFrame(frame);
    if (family === "sec") return draw();
    if (reduced.matches || !(moved || enters)) { centers = to; others = miss; return draw(); }
    const t0 = performance.now(), mix = (a, b, e) => a.map((p, k) => [p[0] + (b[k][0] - p[0]) * e, p[1] + (b[k][1] - p[1]) * e]);
    const step = (t) => {
      const s = Math.min(1, (t - t0) / 420), e = 1 - (1 - s) ** 3;
      centers = s < 1 && moved ? mix(from, to, e) : to;
      others = s < 1 && enters ? mix(fit, miss, e) : miss;
      draw();
      if (s < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  for (const b of buttons) b.addEventListener("click", () => pick(b.dataset.method));
  slider.addEventListener("input", draw);
  pick("rvm");
}

// ---- Results: one panel of a set of tabs at a time; the arrow keys move between the tabs ----

function tabSets() {
  for (const set of document.querySelectorAll(".tabset")) {
    const tabs = [...set.querySelectorAll("[role=tab]")];
    const open = (tab) => {
      for (const t of tabs) {
        t.setAttribute("aria-selected", t === tab);
        t.tabIndex = t === tab ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = t !== tab;
      }
    };
    for (const t of tabs) t.addEventListener("click", () => open(t));
    set.querySelector("[role=tablist]").addEventListener("keydown", (e) => {
      const k = tabs.indexOf(document.activeElement), to = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (k < 0 || to === undefined) return;
      e.preventDefault();
      const t = tabs[(to + tabs.length) % tabs.length];
      open(t);
      t.focus();
    });
    open(tabs[0]);
  }
}

// ---- Training curves: the values of all lines of a panel at the pointer, or at a line that the arrow keys move ----

function curves() {
  for (const svg of document.querySelectorAll(".curve svg")) {
    const { x: [x0, x1], y: [y0, y1], box: [l, r, t, b], log, of } = JSON.parse(svg.dataset.axis);
    const lines = [...svg.querySelectorAll("path[data-name]")].map((p) => ({ name: p.dataset.name, kind: p.getAttribute("class"), at: p.getAttribute("d").slice(1).split("L").map((q) => q.split(" ").map(Number)) }));
    const rule = document.createElementNS("http://www.w3.org/2000/svg", "line");
    for (const [k, v] of Object.entries({ class: "rule", y1: t, y2: b, visibility: "hidden" })) rule.setAttribute(k, v);
    svg.querySelector("g").append(rule);
    const tip = el("div", { class: "tip", hidden: true });
    svg.parentElement.append(tip);
    let at = null;
    const hide = () => { at = null; tip.hidden = true; rule.setAttribute("visibility", "hidden"); };
    const show = (x) => {
      at = Math.max(l, Math.min(r, x));
      const value = x0 + ((at - l) / (r - l)) * (x1 - x0), near = lines.map((s) => [s, s.at.reduce((p, q) => (Math.abs(q[0] - at) < Math.abs(p[0] - at) ? q : p))]).filter(([, p]) => Math.abs(p[0] - at) < 8);
      if (!near.length) return hide();
      rule.setAttribute("x1", at);
      rule.setAttribute("x2", at);
      rule.setAttribute("visibility", "visible");
      tip.replaceChildren(el("span", {}, `${of} ${log ? (10 ** value).toPrecision(2) : Math.round(value)}`),
        ...near.map(([s, p]) => el("div", { class: s.kind }, el("i"), el("b", {}, (y1 - ((p[1] - t) / (b - t)) * (y1 - y0)).toFixed(2)), s.name)));
      tip.hidden = false;
      const w = svg.clientWidth, px = (at / svg.viewBox.baseVal.width) * w;
      tip.style.left = `${px + tip.offsetWidth + 14 > w ? px - tip.offsetWidth - 10 : px + 10}px`;
    };
    svg.addEventListener("pointermove", (e) => { const q = svg.getBoundingClientRect(); show(((e.clientX - q.left) / q.width) * svg.viewBox.baseVal.width); });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("focus", () => { if (svg.matches(":focus-visible")) show(r); });
    svg.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      show((at ?? r) + (e.key === "ArrowLeft" ? -1 : 1) * ((r - l) / 40));
    });
  }
}

// ---- Formulas, marks of the table, contents, citation ----

const narrow = window.matchMedia("(max-width: 760px)"); // a long equation has a version with line breaks for phones, in data-narrow

function formulas() {
  for (const e of document.querySelectorAll("[data-tex]")) {
    katex.render((narrow.matches && e.dataset.narrow) || e.dataset.tex, e, { displayMode: "display" in e.dataset, throwOnError: false, trust: false });
  }
}

function marks() {
  for (const td of document.querySelectorAll("[data-mark]")) {
    const yes = td.dataset.mark === "yes";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", yes ? "#yes" : "#no");
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    td.append(el("span", { class: `mark ${yes ? "yes" : "no"}` }, svg, el("span", { class: "sr" }, yes ? "Yes" : "No"), td.dataset.if ? el("small", {}, td.dataset.if) : null));
  }
}

function contents() {
  const toc = document.getElementById("toc"), button = document.querySelector(".contents");
  const links = [...toc.querySelectorAll("a")], targets = links.map((a) => document.getElementById(a.hash.slice(1)));
  const open = (yes) => { toc.classList.toggle("open", yes); button.setAttribute("aria-expanded", yes); };
  button.addEventListener("click", () => open(!toc.classList.contains("open")));
  toc.addEventListener("click", (e) => { if (e.target.closest("a")) open(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
  document.addEventListener("click", (e) => { if (!toc.contains(e.target) && !button.contains(e.target)) open(false); });
  let waiting = false;
  const update = () => {
    waiting = false;
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    let k = atEnd ? targets.length - 1 : 0;
    if (!atEnd) targets.forEach((t, n) => { if (n && t.getBoundingClientRect().top < innerHeight * 0.3) k = n; });
    links.forEach((a, n) => (n === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  };
  addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

function copyButtons() {
  for (const b of document.querySelectorAll("[data-copy]")) {
    b.addEventListener("click", async () => {
      const pre = document.getElementById(b.dataset.copy);
      try { await navigator.clipboard.writeText(pre.textContent); b.textContent = "Copied"; } catch {
        getSelection().selectAllChildren(pre);
        b.textContent = "Selected";
      }
      setTimeout(() => { b.textContent = "Copy"; }, 1800);
    });
  }
}

formulas();
narrow.addEventListener("change", formulas);
marks();
contents();
copyButtons();
setUpViewer();
explorer();
tabSets();
curves();
comparisonRows();
gallery();
