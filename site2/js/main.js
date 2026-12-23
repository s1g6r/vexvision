// The 3D library (about 420 KB compressed) is loaded only when a 3D view is about to be shown, so it never holds up
// Event prep, a team page or a plan on slow wifi: ensure3D() before the hero, Read a frame or a replay is built.
let createField = null, P3D = null;
const ensure3D = () => (P3D ||= import("./field3d.js").then((m) => { createField = m.createField; }));

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const STILL = new URLSearchParams(location.search).has("still"), SKIP = new URLSearchParams(location.search).has("rest");
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* layout options under trial: ?prep=b&team=c ... picks another version of one area; no switch means the site as it is */
const UI_AREAS = ["prep", "pick", "team", "rp", "read", "evpick"];
/* phones get the layouts chosen on Nov 26; laptops keep the original ones (option A) until those are chosen too */
const PHONE = matchMedia("(max-width: 640px)");
// the long search hint gets cut off on phones: keep the short one there
{ const q = document.getElementById("q"), fit = () => { if (q) q.placeholder = PHONE.matches ? "Team number or name" : "Team number or name (or 499R vs 355V)"; };
  fit(); PHONE.addEventListener?.("change", fit); }
const PHONE_PICK = { prep: "c", pick: "c", team: "c", rp: "b", read: "c", evpick: "b" };
const UI_SET = (() => { const q = new URLSearchParams(location.search), o = {}; UI_AREAS.forEach((k) => { const v = (q.get(k) || "").toLowerCase(); if (/^[a-d]$/.test(v)) o[k] = v; }); return o; })();
const TRY = Object.keys(UI_SET).length > 0 || new URLSearchParams(location.search).has("try");
const UI = {};
// Dec 19: laptops take the same layouts as phones (one match at a time, search-first replay picker, folded sections)
const LAPTOP_PICK = { ...PHONE_PICK, pick: "a", read: "a" };   // wider screens keep the full pick-list table, and the frame reader open on its own page
// the pick-list table needs about 1,000 px; below 900 px (tablets, small laptop windows) it uses the phone's row list
const NARROW = matchMedia("(max-width: 900px)");
const setUI = () => UI_AREAS.forEach((k) => { const v = UI_SET[k] || (PHONE.matches || (k === "pick" && NARROW.matches) ? PHONE_PICK : LAPTOP_PICK)[k]; if (v && v !== "a") UI[k] = v; else delete UI[k]; });
setUI();
const ALT = {};
const alt = (area) => ALT[area]?.[UI[area]];
const ft = (m) => (m * 3.28084).toFixed(1);
const where = (r) => {
  const d = Math.hypot(r.x, r.y);
  const zone = Math.abs(r.x) + Math.abs(r.y) <= 0.6096 ? "In the midfield" : r.x + r.y < 0 ? "Red side" : "Blue side";
  return `${zone} · ${ft(d)} ft from centre`;
};

const CAN_SHARE = !!navigator.share && matchMedia("(pointer: coarse)").matches;   // phones: buttons open the share sheet
const getJSON = (u, d) => fetch(u).then((r) => (r.ok ? r.json() : d)).catch(() => d);
// all the data files start downloading together, before any of them is waited for
const P_OFF = getJSON("data/official.json", null), P_TH = getJSON("data/thumbs.json", null), P_IDX = getJSON("data/replays/index.json", []),
  P_REP = getJSON("data/reports_lite.json", {}), P_STRAT = getJSON("data/strategy.json", {});
// team stats (heat maps, how many matches we follow a team in) are only read by team pages, for that one team:
// data/ts/TEAM.json, fetched with the team's match file before its page draws (withMatches below)
const [frames, videos] = await Promise.all([
  fetch("data/frames.json").then((r) => r.json()),
  fetch("data/videos.json").then((r) => r.json()).catch(() => []),
]);
const TS = {};
const OFF = (await P_OFF) || { matches: {}, teams: {}, events: {} };
const TH = await P_TH;
const thumb = (id) => {
  const t = TH?.map?.[id];
  if (!t) return `<img src="data/thumbs/${id}.jpg" alt="" loading="lazy">`;
  const [n, c, r, rows] = t, C = TH.cols;
  return `<span class="spr" data-bg="data/sheets/sheet-${n}.jpg" style="background-size:${C * 100}% ${rows * 100}%;background-position:${C > 1 ? (c / (C - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%"></span>`;
};
// Thumbnail sheets load only when a thumbnail comes near the screen.
let sprPending = false;
function sprScan() {
  sprPending = false;
  const H = innerHeight + 400, W = innerWidth + 400;
  document.querySelectorAll(".spr[data-bg]").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom > -400 && r.top < H && r.right > -400 && r.left < W && (r.width || r.height)) { el.style.backgroundImage = `url(${el.dataset.bg})`; el.removeAttribute("data-bg"); }
  });
}
const watchSpr = () => { if (!sprPending) { sprPending = true; requestAnimationFrame(sprScan); } };
addEventListener("scroll", watchSpr, { capture: true, passive: true });
addEventListener("resize", watchSpr);
new MutationObserver(watchSpr).observe(document.body, { childList: true, subtree: true });
const IDX = await P_IDX;
const NOREP = new Set(IDX.filter((x) => x.replay === false).map((x) => x.id));
const REP = {};   // filled in place once reports_lite.json lands (see the data-ready block near route())
/* Per-match detail (routes, Toggle trips, roles) is one small file per team, data/rm/TEAM.json, fetched only for the
   teams a page shows, before it draws (tools/split_reports.py makes them). REP[t].matches reads it. A read before it
   has loaded logs an error, so a page that forgot to load its teams fails the site check instead of quietly showing
   "never seen"; a file that fails to load (offline, never visited) is listed in RM_MISS and the page says so. */
const RM = {}, RM_P = {}, RM_MISS = new Set(), RM_WARNED = new Set(), RM_FAIL = {};
const LOADED = new Set();   // per-team files fetched before the offline copy was installed: handed to it once it is (see the end)
// a file that failed counts as loaded (empty) for 30 s, then the next page that needs it tries again
const rmHave = (t) => t in RM && !(RM_MISS.has(t) && Date.now() - RM_FAIL[t] > 30e3);
function loadMatches(teams, rep = REP) {
  const want = [...new Set(teams.filter((t) => t && rep[t] && !rmHave(t)))];
  return Promise.all(want.map((t) => (RM_P[t] ||= fetch(`data/rm/${encodeURIComponent(t)}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((ms) => { RM[t] = Array.isArray(ms) ? ms : []; RM_MISS.delete(t); LOADED.add(`data/rm/${encodeURIComponent(t)}.json`); })
    .catch(() => { RM[t] = []; RM_MISS.add(t); RM_FAIL[t] = Date.now(); delete RM_P[t]; }))));
}
// one team's stats file: TS[t] once in; TS_TRIED marks teams already asked for (a team with no stats has no file)
const TS_TRIED = {}, TS_P = {};
function loadStats(teams) {
  return Promise.all([...new Set(teams.filter((t) => t && !(t in TS_TRIED)))].map((t) => (TS_P[t] ||= fetch(`data/ts/${encodeURIComponent(t)}.json`)
    .then((r) => (r.ok ? r.json() : r.status === 404 ? null : Promise.reject(new Error(r.status))))
    .then((d) => { if (d) { TS[t] = d; LOADED.add(`data/ts/${encodeURIComponent(t)}.json`); } TS_TRIED[t] = true; })
    .catch(() => { TS_TRIED[t] = Date.now(); delete TS_P[t]; RM_MISS.add(t); RM_FAIL[t] = Date.now(); }))));
}
const haveStats = (teams) => teams.every((t) => !t || (t in TS_TRIED && (TS_TRIED[t] === true || Date.now() - TS_TRIED[t] < 30e3)));
const viewOf0 = (h) => (/^(plan(-|$)|event-|prep$|team-|report-|compare-|teams$|result$|labs$)/.test(h) ? "" : "3d");   // front page, replay, Read a frame
const viewOfEarly = (h) => (/^(team-|report-|compare-|teams$|result$)/.test(h) ? "teams" : "");
const haveMatches = (teams) => teams.every((t) => !t || !REP[t] || rmHave(t));
function matchesOf(t) {
  if (t in RM) return RM[t];
  if (!RM_WARNED.has(t)) { RM_WARNED.add(t); console.error(`vexvision: match detail for ${t} was read before it loaded`); }
  return [];
}
// Draw a page only once its teams' match files are in: true if they already are; otherwise shows "Loading" (if the
// spot is empty), fetches them and calls redo() if that page is still the one wanted. A team whose file couldn't
// load gets a note at the top of the page.
function withMatches(teams, out, key, redo, stats = []) {
  const note = () => { const miss = teams.filter((t) => RM_MISS.has(t)); if (out && miss.length) out.insertAdjacentHTML("afterbegin", `<p class="scout-note rm-miss">Match-by-match detail for ${miss.map(esc).join(", ")} didn't load (no connection?), so autons, routes and Toggle trips for ${miss.length === 1 ? "it" : "them"} are missing below.</p>`); };
  if (out) out.dataset.want = key;
  if (haveMatches(teams) && haveStats(stats)) { queueMicrotask(note); return true; }
  if (out && !out.textContent.trim()) out.innerHTML = `<p class="scout-note">Loading the scouting data…</p>`;
  const h0 = location.hash;
  Promise.all([loadMatches(teams), loadStats(stats)]).then(() => { if (location.hash === h0 && (!out || out.dataset.want === key)) redo(); });
  return false;
}
const STRAT = await P_STRAT;
const LG = (() => { const T = STRAT.trip_success; const tripIn = T && T.took ? Math.round(T.trips / T.took) : null, h = T && T.took ? T.held / T.took : 0.5;
  return { tripIn, holdWord: h >= 0.6 ? "most" : h >= 0.4 ? "about half" : "fewer than half" }; })();

/* ---------- a field view with an orbit you can drag ---------- */
// some phones and browsers can't start WebGL (old hardware, GPU blocked, too many 3D views open). The scouting must still
// work there: the 3D views become a do-nothing stand-in and the page keeps the broadcast photos instead
const NOOP = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : typeof k === "symbol" || k === "then" ? undefined : k === "length" ? 0 : NOOP), apply: () => NOOP, set: () => true });
function no3d(e) { console.warn("3D view unavailable:", e?.message || e); document.documentElement.classList.add("no3d"); return NOOP; }
function stageField(canvas, marks, frame, opts = {}) {
  if (!createField) { console.error("vexvision: a 3D view was used before the 3D library loaded"); return NOOP; }
  try { return stageField3d(canvas, marks, frame, opts); } catch (e) { return no3d(e); }
}
// a 3D view built the first time anything uses it: opening the site on Event prep, a team page or a plan then builds
// no 3D at all (on a slow phone that saved seconds before the first screen)
function lazyStage(make) {
  let real = null;
  const get = () => { if (real) return real; const r = make(); if (createField) real = r; return r; };   // not kept if the library wasn't in yet
  return new Proxy({}, { get: (t, k) => { const r = get(), v = r[k]; return typeof v === "function" ? v.bind(r) : v; }, set: (t, k, v) => { get()[k] = v; return true; } });
}
function stageField3d(canvas, marks, frame, opts = {}) {
  const F = createField(canvas, { twin: true, ...opts });
  const { THREE } = F;
  // a single frame isn't read for Toggles, so they're drawn grey (unknown) rather than as unset yellow
  for (const t of F.togs || []) t.set("grey");
  let view = null, anim = null, orbit = null, dragging = false, visible = true, idle = opts.idle ?? 0;
  const target = new THREE.Vector3(...(opts.target || [0, 0.05, -0.05]));
  const labels = [];

  function setFrame(f) {
    frame = f; dirty = true;
    F.setRobots(f.robots);
    marks.innerHTML = "";
    labels.length = 0;
    f.robots.forEach((r, i) => {
      const el = document.createElement("div");
      el.className = "box " + (r.side || "");
      el.innerHTML = `<b>${esc(r.team || "Robot " + (i + 1))}</b>`;
      marks.appendChild(el);
      labels.push({ el, r });
    });
  }
  function orbitFrom(az, el, dist) { orbit = { az, el, dist }; return orbitView(); }
  function orbitView() {
    const { az, el, dist } = orbit, [w, h] = F.size, k = clamp(1.55 / (w / h), 1, 2.4);
    const p = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target);
    const fov = 2 * Math.atan(Math.tan(((opts.fov || 32) * Math.PI) / 360) * k) * 180 / Math.PI;
    return F.freeView(p, target, fov);
  }
  function restFor(f) {                        // a three-quarter view from the same side as the broadcast camera
    const az = Math.atan2(f.pos[0], f.pos[2]) + (opts.swing ?? -0.62);
    return { az, el: opts.elev ?? 0.5, dist: opts.dist ?? 4.7 };
  }
  function fly(to, ms, done) {
    const from = view;
    if (!from || reduced || ms === 0) { view = to; F.apply(view); dirty = true; done && done(); return; }
    const t0 = performance.now();
    anim = (now) => {
      const t = clamp((now - t0) / ms, 0, 1);
      view = F.mix(from, to, ease(t));
      F.apply(view);
      if (t >= 1) { anim = null; done && done(); }
    };
  }
  function placeLabels(mode) {
    labels.forEach(({ el, r }, i) => {
      el.classList.toggle("pin", mode !== "photo");
      if (mode === "photo") {
        const [W, H] = F.size, s = Math.max(W / frame.w, H / frame.h), ox = (frame.w * s - W) / 2, oy = (frame.h * s - H) / 2;
        const [x0, y0, x1, y1] = r.box;
        Object.assign(el.style, { left: x0 * s - ox + "px", top: y0 * s - oy + "px", width: (x1 - x0) * s + "px", height: (y1 - y0) * s + "px" });
      } else {
        const [x, y] = F.project(r.x, r.y, 0.42);
        Object.assign(el.style, { left: x - 1 + "px", top: y + "px", width: "0px", height: "0px" });
      }
    });
  }
  let labelMode = "photo", dirty = true;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!visible) return;
    let moved = false;
    if (anim) { anim(now); moved = true; }
    else if (orbit && !dragging && idle && !STILL) { orbit.az += idle; view = orbitView(); F.apply(view); moved = true; }
    if (!moved && !dirty) return;
    dirty = false;
    if (labelMode === "three" || anim) placeLabels(labelMode);
    F.render();
  }
  // drag to orbit
  let px = 0, py = 0;
  canvas.addEventListener("pointerdown", (e) => {
    if (!orbit || anim) return;
    dragging = true; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    orbit.az -= (e.clientX - px) * 0.006; orbit.el = clamp(orbit.el + (e.clientY - py) * 0.004, 0.18, 1.1);
    px = e.clientX; py = e.clientY; view = orbitView(); F.apply(view); dirty = true;
  });
  const up = () => { dragging = false; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.style.cursor = "grab"; canvas.style.touchAction = "pan-y";
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
  addEventListener("resize", () => {
    F.resize();
    if (labelMode === "photo") { view = F.photoView(frame); }
    else if (orbit) view = orbitView();
    if (view) F.apply(view);
    placeLabels(labelMode); dirty = true;
  });
  setFrame(frame);
  view = F.photoView(frame); F.apply(view);
  requestAnimationFrame(loop);
  return {
    F, get frame() { return frame; },
    setFrame, placeLabels,
    setLabelMode(m) { labelMode = m; placeLabels(m); },
    toPhoto(ms, done) { orbit = null; labelMode = "photo"; fly(F.photoView(frame), ms, done); },
    toRest(ms, done, rest) { const o = rest || restFor(frame); orbit = o; const to = orbitView(); fly(to, ms, () => { done && done(); }); },
    snapPhoto() { orbit = null; view = F.photoView(frame); F.apply(view); dirty = true; },
    touch() { dirty = true; },
  };
}

/* ---------- hero: the real broadcast frame, then the same match in 3D ---------- */
const hero = $(".hero"), heroFrame = frames[0];
const photo = $("#h-photo"), hcanvas = $("#h-canvas"), hmarks = $("#h-marks");
// the photo's src is set by the inline script in index.html when the page opens on the front page, or by setView() later
const narrow = innerWidth < 760;
const H = lazyStage(() => stageField(hcanvas, hmarks, heroFrame, { idle: reduced ? 0 : 0.00045, fov: 30, target: narrow ? [0.1, -0.45, 0.2] : [-0.55, 0.55, 0.45] }));
const heroRest = { az: -0.62, el: 0.4, dist: 6.4 };
$("#h-now").innerHTML = `On the field: <b>${esc(heroFrame.match)}, ${esc(heroFrame.event)}</b>, with ${esc(heroFrame.clock)} left. <span class="r">${heroFrame.red.join(" &amp; ")}</span> vs <span class="b">${heroFrame.blue.join(" &amp; ")}</span>`;

let timers = [];
let quick = SKIP || document.documentElement.classList.contains("seen");
function intro() {
  timers.forEach(clearTimeout); timers = [];
  document.documentElement.dataset.hero = 1;
  const now = quick; quick = false;
  const T = (ms, f) => timers.push(setTimeout(f, reduced || now ? 0 : ms));
  hero.classList.remove("rest");
  photo.style.opacity = 1; hcanvas.style.transition = "none"; hcanvas.style.opacity = 0;
  H.snapPhoto(); H.setLabelMode("photo"); H.F.lineMat.opacity = 0;
  const boxes = [...hmarks.children];
  boxes.forEach((b) => b.classList.remove("on"));
  boxes.forEach((b, i) => T(250 + i * 120, () => b.classList.add("on")));            // the model finds the robots
  T(900, () => fadeLines(1, 450));                                                    // ... and the field
  T(1300, () => { hcanvas.style.transition = "opacity .7s ease"; hcanvas.style.opacity = 1; });
  T(1700, () => { photo.style.opacity = 0; boxes.forEach((b) => b.classList.remove("on")); fadeLines(0, 600); });
  T(1900, () => {
    H.toRest(reduced || now ? 0 : 1900, () => { H.setLabelMode("three"); boxes.forEach((b) => b.classList.add("on")); try { localStorage.setItem("vv-seen", "1"); } catch {} }, { ...heroRest });
    hero.classList.add("rest");
  });
}
function fadeLines(to, ms) {
  const m = H.F.lineMat, from = m.opacity, t0 = performance.now();
  const step = (now) => { const t = clamp((now - t0) / ms, 0, 1); m.opacity = from + (to - from) * t; H.touch(); if (t < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const startIntro = () => ensure3D().then(() => { H.placeLabels("photo"); intro(); });
// (an img with no src counts as "complete": the photo only gets its src on the front page, so wait for a real load)
if (photo.getAttribute("src") && photo.complete && photo.naturalWidth) startIntro(); else photo.addEventListener("load", startIntro, { once: true });
$("#h-replay").addEventListener("click", () => { document.documentElement.classList.remove("seen"); ensure3D().then(intro); });

// nav background after the hero
const nav = $("#nav");
{ const solid = () => nav.classList.toggle("solid", scrollY > 60); addEventListener("scroll", solid, { passive: true }); solid(); }

/* ---------- ticker ---------- */
const tick = videos.filter((v) => v.k === "match" && v.r?.length === 2 && v.b?.length === 2).slice(0, 18)
  .map((v) => { const inner = `<span class="r">${v.r.join(" ")}</span><span class="v">vs</span><span class="b">${v.b.join(" ")}</span><small>${esc((v.e || "").replace(/ Signature$/, ""))} · ${esc(v.m || "")}</small>`;
    // a match we rebuilt: the ticker item opens its replay (the ticker pauses under the pointer)
    return IDX.some((x) => x.id === v.id && x.replay !== false) ? `<button type="button" class="tk" data-replay="${esc(v.id)}" title="Watch this match rebuilt">${inner}</button>` : `<span class="tk">${inner}</span>`; }).join("");
$("#ticker").innerHTML = tick + `<span aria-hidden="true" style="display:contents">${tick.replace(/<button /g, '<button tabindex="-1" ')}</span>`;   // the second copy only makes the loop seamless

/* ---------- read a match ---------- */
const stage = $("#stage"), sphoto = $("#s-photo");
const S = lazyStage(() => stageField($("#s-canvas"), $("#s-marks"), frames[1] || frames[0], { idle: 0, fov: 32 }));
window.__S = S;
let sMode = "photo", sIndex = 1;
// Read a frame's broadcast photos (about 100 KB each) are only fetched once that page is shown, so they don't
// compete with the scouting data when the site opens on another page
let readSeen = false, s3d = false;   // s3d: the 3D library is in, so Read a frame's 3D view can be built
const readImg = (img, src) => { if (readSeen) img.src = src; else img.dataset.lazySrc = src; };
let readIO = null;
function revealRead() {
  // in Labs, Read a frame sits at the bottom: wait until it's nearly on screen, so its photos and the 3D library don't
  // hold up the tools above it on slow wifi
  if (!readSeen && location.hash !== "#read" && "IntersectionObserver" in window) {
    if (!readIO) { readIO = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { readIO.disconnect(); readIO = "done"; revealRead(); } }, { rootMargin: "600px 0px" }); readIO.observe(document.getElementById("read")); }
    if (readIO !== "done") return;
  }
  const first = !readSeen; readSeen = true;
  document.querySelectorAll("#read img[data-lazy-src]").forEach((i) => { i.src = i.dataset.lazySrc; delete i.dataset.lazySrc; });
  if (first) ensure3D().then(() => { s3d = true; pickMatch(sIndex); });   // builds the 3D view and puts the chosen frame on it
}
function pickMatch(i) {
  sIndex = i; const f = frames[i];
  $("#matches").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.i === String(i)));
  readImg(sphoto, f.img); sphoto.alt = `${f.match} at ${f.event}, as broadcast`;
  if (s3d) { S.setFrame(f); setMode("photo", true); }   // the 3D view is built once Read a frame is shown (revealRead)
  $("#s-tag").textContent = `${f.event} · ${f.match}${f.clock ? " · " + f.clock + " left" : ""}`;
  $("#s-vs").innerHTML = f.red.length || f.blue.length
    ? `<span class="r">${f.red.map(esc).join(" &amp; ")}</span><span class="m">vs</span><span class="b">${f.blue.map(esc).join(" &amp; ")}</span>` : "";
  $("#s-facts").innerHTML = f.robots.map((r, k) => `<div class="fact" style="--c:var(--${r.side || "mute"})"><div class="k"><i></i>${r.side ? (r.side === "red" ? "Red" : "Blue") + " alliance" : "Alliance colour not read"}</div><b>${esc(r.team || "Robot " + (k + 1))}</b><span>${where(r)}</span></div>`).join("");
  if (s3d) requestAnimationFrame(() => S.placeLabels("photo"));
}
function setMode(m, instant) {
  if (!s3d) return;
  sMode = m;
  [...document.querySelectorAll("#read .seg button")].forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === m));
  const boxes = [...$("#s-marks").children];
  if (m === "three") {
    S.snapPhoto(); S.setLabelMode("photo");
    stage.classList.add("three"); boxes.forEach((b) => b.classList.remove("on"));
    setTimeout(() => S.toRest(1500, () => { S.setLabelMode("three"); boxes.forEach((b) => b.classList.add("on")); }), instant || reduced ? 0 : 450);
  } else {
    boxes.forEach((b) => b.classList.remove("on"));
    const finish = () => { stage.classList.remove("three"); S.setLabelMode("photo"); setTimeout(() => boxes.forEach((b) => b.classList.add("on")), 300); };
    if (instant) { S.snapPhoto(); finish(); } else S.toPhoto(1100, finish);
  }
}
function renderMatchList() {
  $("#matches").innerHTML = `<button type="button" class="mine" id="own" aria-pressed="false"><span class="up">Your screenshot</span><span><b>Try your own</b><span>Drop, paste or pick a broadcast frame</span></span></button>` +
    frames.map((f, i) => `<button type="button" aria-pressed="false" data-i="${i}"><img ${readSeen ? "src" : "data-lazy-src"}="${f.img}" alt="" loading="lazy"><span><b>${esc(f.match)}</b><span>${esc(f.event)}</span></span></button>`).join("");
  $("#matches").querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => pickMatch(+b.dataset.i)));
  $("#own").addEventListener("click", () => $("#own-file").click());
}
renderMatchList();
const ownStatus = (m, err) => { const s = $("#own-status"); s.textContent = m; s.classList.toggle("err", !!err); s.hidden = !m; };
async function useFile(file) {
  if (!file || !file.type.startsWith("image/")) return ownStatus("That isn't an image. Use a PNG or JPG screenshot of a broadcast.", true);
  setView("labs"); $("#read").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  stage.classList.add("busy");
  try {
    await ensure3D(); s3d = true;
    const { analyzeImage } = await import("./analyze.js");
    const f = await analyzeImage(file, (m) => ownStatus(m));
    stage.classList.remove("busy");
    if (f.error) { sphoto.src = f.url; stage.classList.remove("three"); $("#s-marks").innerHTML = ""; return ownStatus(f.error, true); }
    const at = frames.findIndex((x) => x.mine);
    if (at >= 0) frames.splice(at, 1);
    frames.unshift(f); renderMatchList(); pickMatch(0);
    ownStatus(f.robots.length ? `Found ${f.robots.length} robot${f.robots.length === 1 ? "" : "s"} and lined up the field. Switch to "Rebuilt in 3D" to walk around it.` : "Lined up the field but didn't find robots in this shot.");
    setTimeout(() => setMode("three"), 600);
  } catch (e) {
    console.error(e); stage.classList.remove("busy");
    ownStatus("This browser couldn't run the models. The rest of the site still works.", true);
  }
}
$("#own-file").addEventListener("change", (e) => useFile(e.target.files[0]));
["dragenter", "dragover"].forEach((t) => stage.addEventListener(t, (e) => { e.preventDefault(); stage.classList.add("over"); }));
["dragleave", "drop"].forEach((t) => stage.addEventListener(t, (e) => { e.preventDefault(); stage.classList.remove("over"); }));
stage.addEventListener("drop", (e) => useFile(e.dataTransfer.files[0]));
document.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f) useFile(f); });
document.querySelectorAll("#read .seg button").forEach((b) => b.addEventListener("click", () => b.dataset.v !== sMode && setMode(b.dataset.v)));
pickMatch(1 < frames.length ? 1 : 0);
// open on the rebuilt view the first time the section is seen
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); setTimeout(() => sMode === "photo" && setMode("three"), 700); } }, { threshold: 0.5 }).observe(stage);

/* ---------- team lookup ---------- */
const T = new Map();
for (const v of videos) for (const t of v.tm || []) {
  if (!T.has(t)) T.set(t, { id: t, vids: [], with: new Map(), vs: new Map(), events: new Set() });
  const r = T.get(t); r.vids.push(v); if (v.e) r.events.add(v.e);
  if (v.k === "match" && v.r && v.b) {
    const mine = v.r.includes(t) ? v.r : v.b, other = mine === v.r ? v.b : v.r;
    for (const p of mine) if (p !== t) r.with.set(p, (r.with.get(p) || 0) + 1);
    for (const o of other) r.vs.set(o, (r.vs.get(o) || 0) + 1);
  }
}
const top = [...T.values()].sort((a, b) => b.vids.length - a.vids.length).slice(0, 6).map((t) => t.id);
$("#picks").innerHTML = `<span>Most filmed so far</span>` + top.map((t) => `<a href="#team-${t}">${t}</a>`).join("");
const yt = (id) => `https://www.youtube.com/watch?v=${id}`;
const rank = (m) => { const x = (m || "").match(/^(R16|QF|SF|Final) (\d+)-(\d+)/); if (x) return { R16: 1, QF: 2, SF: 3, Final: 4 }[x[1]] * 1000 + +x[2] * 10 + +x[3]; const q = (m || "").match(/Qual (\d+)/); return q ? -1000 + +q[1] : 900; };
const tlink = (t, me) => `<a href="#team-${t}"${t === me ? ' style="color:var(--gold)"' : ""}>${t}</a>`;
const pct = (v) => `${Math.round(v * 100)}%`;
/* autonomous bonus from the official results: AP is 12 per bonus won (6 for a tie), counted over qualification matches */
const autonShare = (n) => {
  let ap = 0, q = 0;
  for (const e of OFF.teams?.[n]?.events || []) { const k = (e.played || 0) - (e.elim_played || 0); if (e.ap != null && k > 0) { ap += e.ap; q += k; } }
  return q >= 4 ? { share: Math.min(1, ap / (12 * q)), n: q } : null;
};
let AUTON_ALL = null;
const autonRank = (v) => { AUTON_ALL ??= Object.keys(OFF.teams || {}).map(autonShare).filter(Boolean).map((x) => x.share).sort((a, b) => a - b); const below = AUTON_ALL.filter((x) => x < v).length; return AUTON_ALL.length > 1 ? below / (AUTON_ALL.length - 1) : null; };
/* ---------- your own notes, kept on this device ---------- */
const NOTES = (() => { try { return JSON.parse(localStorage.getItem("vv-notes") || "{}"); } catch { return {}; } })();
const saveNotes = () => { try { localStorage.setItem("vv-notes", JSON.stringify(NOTES)); } catch {} };
const noteBox = (id) => `<div class="notes"><label for="note-${esc(id)}">Your notes on ${esc(id)}</label>
  <textarea id="note-${esc(id)}" data-note="${esc(id)}" rows="3" placeholder="What you saw in the pits or from the stands: drivetrain, intake, what they told you. Saved on this device only.">${esc(NOTES[id] || "")}</textarea>
  <div class="note-quick" role="group" aria-label="Quick notes">${QUICK_NOTES.map((x) => `<button type="button" class="chipbtn" data-quick="${esc(id)}">${esc(x)}</button>`).join("")}</div></div>`;
const QUICK_NOTES = ["Fast drive", "Slow drive", "Good intake", "Auton worked", "Auton missed", "Plays defence", "Broke down", "Easy to work with"];
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-quick]"); if (!b) return;
  const t = document.getElementById(`note-${b.dataset.quick}`); if (!t) return;
  t.value = `${t.value.trim() ? t.value.trim().replace(/[.;,]?$/, ";") + " " : ""}${b.textContent.toLowerCase()}`;
  t.dispatchEvent(new Event("input", { bubbles: true }));
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest(".copy-notes"); if (!b) return;
  const ev = OFF.events[b.dataset.ev];
  const sl = (STARS[b.dataset.ev] || []);
  const text = `${(ev.short || ev.name).replace(/ \(Fall 2026\)$/, "")}, ${ev.date}\n\n` + (sl.length ? `Shortlist: ${sl.join(", ")}\n\n` : "") + ev.teams.filter((t) => NOTES[t.n]).map((t) => `${t.n}${t.name ? ` (${t.name})` : ""}: ${NOTES[t.n].trim()}`).join("\n\n");
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: "Scouting notes", text }); return; } catch (err) { if (err?.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Couldn't copy here"; }
  setTimeout(() => (b.textContent = "Copy my notes for this event"), 2000);
});
document.addEventListener("input", (e) => {
  const t = e.target.closest?.("textarea[data-note]"); if (!t) return;
  const v = t.value.trim(); if (v) NOTES[t.dataset.note] = t.value; else delete NOTES[t.dataset.note]; saveNotes();
});
/* ---------- which matches we have for a team: one list for 3D replays and YouTube ---------- */
const IDXM = new Map(IDX.map((x) => [x.id, x]));
const evKey = (s) => (s || "").replace(/ \(Fall 2026\)$/, "").replace(/ Signature$/, "").trim().toLowerCase();
const evName = (s) => (s || "").replace(/ \(Fall 2026\)$/, "");
const ytAt = (v, t) => `https://www.youtube.com/watch?v=${v}${t ? `&t=${Math.max(0, Math.floor(t))}s` : ""}`;
const EVD = new Map(Object.values(OFF.events).map((x) => [evKey(x.short), x.date]));
const evDate = (e) => EVD.get(evKey(e)) || "9";
function teamRows(id) {
  // one row per match, keyed by event and match name, whether we have a 3D replay, a YouTube video or both
  const rows = new Map();
  const get = (event, match) => { const k = evKey(event) + "|" + match; if (!rows.has(k)) rows.set(k, { event: evName(event) || "Other videos", match }); return rows.get(k); };
  for (const m of TS[id]?.matches || []) {
    const x = IDXM.get(m.id) || {}, r = get(m.event, m.match);
    Object.assign(r, { red: x.red || r.red, blue: x.blue || r.blue, yt: r.yt || (x.yt ? ytAt(x.yt[0], x.yt[1]) : null), replay: NOREP.has(m.id) ? null : m.id, named: !!m.named, tracked: true });
  }
  for (const v of T.get(id)?.vids || []) if (v.k === "match") {
    const r = get(v.e, v.m || "Match");
    r.yt = r.yt || v.u || yt(v.id); r.red = r.red || v.r; r.blue = r.blue || v.b;
  }
  return [...rows.values()].sort((a, b) => evDate(a.event).localeCompare(evDate(b.event)) || a.event.localeCompare(b.event) || rank(a.match) - rank(b.match));
}
function coverage(id) {
  const rows = teamRows(id), played = OFF.teams[id]?.season?.matches;
  const used = new Set((REP[id]?.matches || []).map((m) => m.id));
  const named = used.size || TS[id]?.n || 0;
  for (const r of rows) r.used = !!(r.replay && used.has(r.replay)) || (!!r.tracked && r.named && !REP[id]);
  const cnt = (f) => rows.filter(f).length;
  const unread = cnt((r) => !r.tracked), unnamed = cnt((r) => r.tracked && !r.named), unclear = cnt((r) => r.tracked && r.named && !r.used);
  const s = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const gaps = [];
  if (played && played > rows.length) gaps.push(s(played - rows.length, "wasn't filmed", "weren't filmed"));
  if (unread) gaps.push(s(unread, "is on YouTube but we haven't read it yet", "are on YouTube but we haven't read them yet"));
  if (unnamed) gaps.push(`in ${unnamed} we couldn't tell which robot was ${id}`);
  if (unclear) gaps.push(s(unclear, "was too unclear on video to use", "were too unclear on video to use"));
  const nums = [played && played >= rows.length ? [played, "played this season"] : null, [rows.length, "on video"], [named, `used for scouting`]].filter(Boolean);
  return { rows, named, html: `<div class="basis">${nums.map(([v, k]) => `<div><b>${v}</b><span>${esc(k)}</span></div>`).join("")}</div>${gaps.length ? `<p class="basis-note">${named ? `Scouting uses the ${named} where we could tell which robot is ${esc(id)}. Of the rest, ` : "None can be used for scouting yet: "}${gaps.join(", ").replace(/, ([^,]*)$/, " and $1")}.</p>` : ""}` };
}
const sideLine = (r, id) => {
  const mine = r.red?.includes(id) ? ["r", r.red, r.blue] : r.blue?.includes(id) ? ["b", r.blue, r.red] : null;
  if (!mine) return "";
  return `<span class="side-${mine[0]}">${mine[0] === "r" ? "Red" : "Blue"}</span> with ${mine[1].filter((x) => x !== id).map((x) => tlink(x)).join(" & ") || "partner not named"} <span class="mute">vs</span> ${(mine[2] || []).map((x) => tlink(x)).join(" & ")}`;
};
function matchList(id, rows, show = 6) {
  if (!rows.length) return "";
  let i = 0, ev = null, html = "";
  for (const r of rows) {
    const more = i >= show ? " more" : "";
    if (r.event !== ev) { ev = r.event; html += `<li class="ml-ev${more}">${esc(ev)}</li>`; }
    html += `<li class="ml-row${more}"><div class="ml-m"><b>${esc(r.match)}</b><span class="ml-al">${sideLine(r, id)}</span>${r.tracked && !r.named ? `<small>Couldn't tell which robot was ${esc(id)}</small>` : r.tracked && !r.used ? `<small>Too unclear to use for scouting</small>` : !r.tracked ? `<small>Not read yet</small>` : ""}</div>
      <div class="ml-a">${r.replay && IDX.find((x) => x.id === r.replay)?.yt ? `<button type="button" class="watch" data-replay="${esc(r.replay)}" data-mode="video">Video with data</button>` : ""}${r.replay ? `<button type="button" class="watch" data-replay="${esc(r.replay)}" data-mode="3d">3D replay</button>` : ""}${r.yt && !r.replay ? `<a class="watch" href="${esc(r.yt)}" target="_blank" rel="noopener">YouTube</a>` : ""}</div></li>`;
    i++;
  }
  return `<ul class="ml${rows.length > show ? " clip" : ""}">${html}</ul>${rows.length > show ? `<button type="button" class="btn ghost ml-all" aria-expanded="false">Show all ${rows.length} matches</button>` : ""}`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".ml-all"); if (!b) return;
  const ul = b.previousElementSibling, open = ul.classList.toggle("clip") === false;
  b.setAttribute("aria-expanded", open); b.textContent = open ? "Show fewer" : `Show all ${ul.querySelectorAll(".ml-row").length} matches`;
});
/* numbers the team page and the report share, so they always agree */
const repAvg = (R, f) => R.matches.reduce((a, m) => a + f(m), 0) / Math.max(1, R.matches.length);
function scoutBlock(id) {
  const st = TS[id];
  if (!st) return "";
  if (!st.n) {
    return `<div class="scout"><div class="scout-head"><b>Scouting</b></div>
    <p class="scout-note">We follow both robots on ${esc(id)}'s alliance in ${st.matches.length} match${st.matches.length === 1 ? "" : "es"}, but the stream is too small to read robot plates, so we can't yet say which one is ${esc(id)}. Scouting shows up once a match names it.</p></div>`;
  }
  const R = REP[id];
  if (!R) return "";
  const W = watchouts(R);
  return `<div class="scout"><div class="scout-head"><b>Scouting</b><span>from ${nOn(R)} where we could tell which robot is ${esc(id)}</span></div>
    ${R.tags?.length ? `<div class="tags">${R.tags.map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : ""}
    ${W.length ? `<ul class="watch-list">${W.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${fightLine(R)}
    <a class="btn solid report-btn" href="#report-${esc(id)}">Full scouting report</a>
    <p class="scout-note small">The report has its autonomous routes, where it drives, which Goals it goes to, its Toggle fight and every match it's based on.</p></div>`;
}
function fieldLines(g, W) {
  g.strokeStyle = "rgba(239,233,221,.55)"; g.lineWidth = 1.5;
  const P = (x, y) => [(x / 1.8288 + 1) / 2 * W, (1 - (y / 1.8288 + 1) / 2) * W];
  const line = (pts) => { g.beginPath(); pts.forEach((p, i) => { const [u, v] = P(...p); i ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke(); };
  line([[-1.79, -1.79], [-0.3, -0.3]]); line([[0.3, 0.3], [1.79, 1.79]]); line([[-1.79, 1.79], [-0.3, 0.3]]); line([[0.3, -0.3], [1.79, -1.79]]);
  line([[0.61, 0], [0, 0.61], [-0.61, 0], [0, -0.61], [0.61, 0]]);
  g.strokeRect(1, 1, W - 2, W - 2);
  return P;
}
function drawAutons(c, st) {
  const g = c.getContext("2d"), W = c.width;
  g.fillStyle = "#1c1a17"; g.fillRect(0, 0, W, W);
  const P = fieldLines(g, W);
  const col = ["#f2c230", "#ef3b45", "#4c86ff", "#5fd08a", "#c792ea", "#ff9e57"];
  st.autons.forEach((a, i) => {
    g.strokeStyle = col[i % col.length]; g.lineWidth = 2.5; g.lineJoin = "round"; g.globalAlpha = 0.9;
    g.beginPath(); a.path.forEach(([x, y], j) => { const [u, v] = P(x, y); j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke();
    const [u0, v0] = P(...a.path[0]); g.fillStyle = col[i % col.length]; g.beginPath(); g.arc(u0, v0, 4.5, 0, 7); g.fill();
    const [u1, v1] = P(...a.path[a.path.length - 1]); g.beginPath(); g.arc(u1, v1, 3, 0, 7); g.lineWidth = 2; g.stroke();
  });
  g.globalAlpha = 1;
}
function drawHeat(c, st) {
  if (c.classList.contains("auton")) return REP[c.dataset.team] && c.classList.contains("big") ? drawRoutes(c, REP[c.dataset.team]) : drawAutons(c, st);
  const g = c.getContext("2d"), W = c.width, n = st.heat.length, k = W / n;
  g.fillStyle = "#1c1a17"; g.fillRect(0, 0, W, W);
  const red = true;                         // turned to its own side, which sits where red's does
  const off = document.createElement("canvas"); off.width = off.height = n;
  const og = off.getContext("2d"), im = og.createImageData(n, n), col = red ? [239, 59, 69] : [76, 134, 255];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = st.heat[i][j], o = (i * n + j) * 4;
    im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = Math.min(255, Math.pow(v, 0.4) * 460);
  }
  og.putImageData(im, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.filter = "blur(4px)";
  g.drawImage(off, 0, 0, W, W); g.filter = "none";
  const P = fieldLines(g, W);
  for (const [x, y, c2] of [[-0.6, -1.2, "#ef3b45"], [-1.2, -0.6, "#ef3b45"], [0.6, 1.2, "#4c86ff"], [1.2, 0.6, "#4c86ff"]]) { const [u, v] = P(x, y); g.fillStyle = c2; g.beginPath(); g.arc(u, v, 4, 0, 7); g.fill(); }
}

/* ---------- official results ---------- */
const ord = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const statsLink = (id) => OFF.teams[id]?.id ? `https://stats.2360arachnid.com/#/team/${OFF.teams[id].id}` : "https://stats.2360arachnid.com";
const shortEv = (n) => (n || "").replace(/:.*$/, "").replace(/ VEX V5 Robotics Competition.*$/, "").replace(/ \(Fall 2026\)$/, "").replace(/ Signature( Event)?$/, "");
function officialBlock(id) {
  const o = OFF.teams[id]; if (!o) return "";
  const s = o.season || {}, evs = o.events.filter((e) => e.played);
  const avg = evs.length ? evs.reduce((a, e) => a + e.avg_scored * e.played, 0) / evs.reduce((a, e) => a + e.played, 0) : null;
  const tiles = [
    ["Season rank", s.rank ? `${ord(s.rank)}` : "–", s.of ? `of ${s.of.toLocaleString()} High School teams` : ""],
    ["Record", s.record || "–", s.matches ? `${s.matches} matches this season` : ""],
    ["Points a match", avg != null ? Math.round(avg) : "–", evs.length ? `Its alliance's average at the events below` : "No results yet"],
    ["Best skills", s.skills ?? "–", "Driver plus programming"],
  ];
  return `<div class="off"><div class="off-head"><b>Official results</b><span>${esc(o.name || "")}${s.region ? ` · ${esc(s.region)}` : ""}</span><a href="${statsLink(id)}">More on stats.2360arachnid.com</a></div>
    <div class="off-tiles">${tiles.map(([k, v, d]) => `<div class="fact"><div class="k">${k}</div><b>${v}</b><span>${d}</span></div>`).join("")}</div>
    ${o.events.length ? `<div class="scroll"><table class="cmp off-ev"><thead><tr><th>Event</th><th class="n">Rank</th><th class="n">Record</th><th class="n">Scored</th><th class="n">Allowed</th></tr></thead><tbody>
    ${o.events.map((e) => `<tr><td>${OFF.events[e.event_id] ? `<a href="#event-${e.event_id}-${esc(id)}">${esc(shortEv(e.event))}</a>` : esc(shortEv(e.event))}<small style="display:block;color:var(--mute)">${esc(e.date)}</small></td><td class="n" data-k="Rank">${e.rank ? `${ord(e.rank)} of ${e.teams}` : "–"}</td><td class="n" data-k="Record">${esc(e.record || "–")}</td><td class="n" data-k="Scored">${e.avg_scored != null ? Math.round(e.avg_scored) : "–"}</td><td class="n" data-k="Allowed">${e.avg_allowed != null ? Math.round(e.avg_allowed) : "–"}</td></tr>`).join("")}
    </tbody></table></div>` : ""}</div>`;
}
/* ---------- event prep ---------- */
const evList = Object.entries(OFF.events).sort((a, b) => b[1].date.localeCompare(a[1].date));
const fillEvents = () => { $("#prep-ev").innerHTML = alt("evpick") ? alt("evpick")(evList) : evList.map(([k, e]) => `<option value="${k}">${esc(e.short.replace(/ \(Fall 2026\)$/, ""))} · ${esc(e.date)}${e.matches.length ? "" : " · no schedule yet"}</option>`).join(""); };
fillEvents();
// the event Event prep opens on: the saved team's next event (2360A by default), else its latest one, else Cornfield
const cornfield = (() => {
  let me = "2360A"; try { me = localStorage.getItem("vv-me") || me; } catch {}
  const today = new Date().toISOString().slice(0, 10);
  const mine = evList.filter(([, e]) => e.teams.some((t) => t.n === me)).sort((a, b) => a[1].date.localeCompare(b[1].date));
  // a team at none of our events: the next event coming up (the biggest if two share a date), else the latest one
  const next = evList.filter(([, e]) => e.date >= today).sort((a, b) => a[1].date.localeCompare(b[1].date) || b[1].teams.length - a[1].teams.length)[0];
  return mine.find(([, e]) => e.date >= today) || mine[mine.length - 1] || next || [...evList].sort((a, b) => b[1].date.localeCompare(a[1].date))[0];
})();
if (cornfield) $("#prep-ev").value = cornfield[0];
// the front page starts with your team: a first visit asks which team you are (Event prep, plans and the pick list are
// all about it); after that it's one tap into your next event
function startPanel(edit) {
  const el = document.getElementById("h-start"), go = document.getElementById("h-go"); if (!el) return;
  let me = null; try { me = localStorage.getItem("vv-me"); } catch {}
  const ev = cornfield && OFF.events[cornfield[0]], at = !!(ev && me && ev.teams.some((t) => t.n === me));
  if (go && cornfield) go.href = `#event-${cornfield[0]}${me ? "-" + me : ""}`;
  el.innerHTML = me && !edit
    ? `<span>You're <b>${esc(me)}</b>${at ? `. Next: <a href="#event-${cornfield[0]}-${esc(me)}">${esc(ev.short.replace(/ \(Fall 2026\)$/, ""))}</a>, ${esc(evDay(ev.date))}` : ""}.</span><button type="button" class="chipbtn" data-start-edit>Change team</button>`
    : `<label for="h-start-in">Which team are you?</label><input id="h-start-in" placeholder="Like 2360A" spellcheck="false" autocomplete="off" value="${esc(me || "")}"><button type="button" class="btn ghost" data-start-save>Go</button><small>Event prep, your match plans and the pick list are all about your team.</small>`;
}
startPanel();
trackPanel();
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-start-edit]")) { startPanel(true); document.getElementById("h-start-in")?.focus(); }
  if (e.target.closest("[data-start-save]")) { const v = document.getElementById("h-start-in")?.value.trim().toUpperCase(); if (!v) return; try { localStorage.setItem("vv-me", v); } catch {} location.reload(); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "h-start-in") document.querySelector("[data-start-save]")?.click(); });
// the 3D library: right away on the pages that show 3D, otherwise a few seconds after the scouting data, ready for later
// (warming it up only once the page's own per-team files have landed, so it never competes with them on slow wifi)
const settled = async () => { for (let i = 0; i < 6; i++) { const p = [...Object.values(RM_P), ...Object.values(TS_P)]; await Promise.allSettled(p); await new Promise((r) => setTimeout(r, 1500)); if ([...Object.values(RM_P), ...Object.values(TS_P)].length === p.length) return; } };
if (viewOf0(decodeURIComponent(location.hash.slice(1))) === "3d") ensure3D(); else P_REP.then(() => new Promise((r) => setTimeout(r, 3000))).then(settled).then(ensure3D);
// start the per-team match files for the page being opened as soon as the reports land, instead of after the rest of
// the page has been set up (registered before the main reports handler, so REP isn't filled yet: pass the reports)
P_REP.then((r) => {
  if (!r || !Object.keys(r).length) return;
  const h = decodeURIComponent(location.hash.slice(1));
  const evTeams = (eid) => { const ev = OFF.events[eid]; return ev ? [...ev.teams.map((t) => t.n), ...ev.matches.flatMap((m) => [...m.r, ...m.b])] : []; };
  let teams = [];
  if (h.startsWith("event-")) { const [, eid, ...rest] = h.split("-"); teams = [...evTeams(eid), rest.join("-").toUpperCase()]; }
  else if (h.startsWith("plan-")) teams = h.slice(5).toUpperCase().split("-");
  else if (/^(team|report)-./.test(h)) teams = [h.slice(h.indexOf("-") + 1).toUpperCase()];
  else if (cornfield && viewOfEarly(h) !== "teams") teams = evTeams(cornfield[0]);   // Event prep for your next event is drawn on other pages too
  loadMatches(teams, r);
});
$("#prep-team").value = (() => { try { return localStorage.getItem("vv-me") || "2360A"; } catch { return "2360A"; } })();
$("#plan-change").addEventListener("click", () => { $("#plan").classList.add("editing"); document.getElementById("plan-partner")?.focus(); });
document.getElementById("plan-form").addEventListener("submit", () => $("#plan").classList.remove("editing"));
document.getElementById("plan-pick").addEventListener("change", () => $("#plan").classList.remove("editing"));
$("#prep-change").addEventListener("click", () => { $("#prep").classList.add("editing"); $("#prep-team").focus(); });
$("#prep-form").addEventListener("submit", (e) => { e.preventDefault(); $("#prep").classList.remove("editing"); try { const t = $("#prep-team").value.trim().toUpperCase(); if (t) localStorage.setItem("vv-me", t); } catch {} location.hash = `event-${$("#prep-ev").value}-${$("#prep-team").value.trim().toUpperCase()}`; });
function watchouts(R) {
  const S = R.sections || {}, out = [];
  const r0 = S.auton?.routes?.[0];
  if (r0 && r0.steps.moved_m >= 0.6) {
    const goal = [...r0.steps.stops.map(([, p]) => p), r0.steps.end].find((p) => GKEY[p]);
    out.push(`Auton${r0.count >= 2 ? " usually" : ""} goes to ${goal ? goal.replace(/^its own/, "their own") : r0.steps.end.replace(/^its own/, "their own")}${r0.steps.crosses ? " and crosses the Autonomous Line" : ""}`);
  }
  const d = S.defence || {};
  if (d.other_side >= 0.55 && d.near_opp_their_side >= 0.15) out.push("Expect them on your side for much of driver control");
  else if (d.other_side >= 0.45) out.push("Spends a lot of driver control on your side");
  else if (d.other_side <= 0.15) out.push("Hardly ever crosses to your side");
  const F = S.fight, tg = S.toggles || {};
  if (F && (F.trips >= 2 || F.lock_share >= 0.2)) out.unshift(`Comes for your Toggles, ${F.trips.toFixed(1)} trips a match${F.late >= 0.5 ? ", often late" : ""}`);
  else if (!F && (tg.opp_flips || 0) >= 2) out.push("Comes for your Toggles");
  else if (F && F.late >= 0.5) out.push("Goes for a Toggle late in the match");
  if (S.endgame?.midfield >= 0.5) out.push("Ends in the Midfield");
  else if (S.scoring?.carry?.yellow >= 0.4) out.push("Goes for yellows");
  // a habit from one or two matches is a sighting, not a habit: say how little it rests on
  const n = R.n ?? R.matches?.length ?? 0;
  if (n < 3) return out.slice(0, 3).map((x, i) => (i === 0 && x.startsWith("Auton") ? x : `${x} (from ${n === 1 ? "its one match" : "just 2 matches"} on video)`));
  return out.slice(0, 3);
}
/* how two autonomous routes meet: partners share a start or a Goal, opponents race to the same neutral Goal */
const GOALN = { C: "the Center Goal", SW: "its own bottom Alliance Goal", WS: "its own left Alliance Goal", NE: "the other alliance's top Goal", EN: "the other alliance's right Goal", NW: "the top-left neutral Goal", WN: "the left neutral Goal", ES: "the right neutral Goal", SE: "the bottom-right neutral Goal" };
const GKEY = Object.fromEntries(Object.entries(GOALN).map(([k, v]) => [v, k]));
const GFLIP = { C: "C", SW: "NE", WS: "EN", NE: "SW", EN: "WS", NW: "SE", WN: "ES", ES: "WN", SE: "NW" };
const shortGoal = (k) => GOALN[k].replace(/^its own /, "your ").replace(/^the other alliance's /, "their ");
function autonGoals(n) {
  const r = REP[n]?.sections?.auton?.routes?.[0]; if (!r) return null;
  const st = r.steps, all = [...st.stops.map(([, p]) => p), st.end].filter((p) => GKEY[p]);
  return { start: st.start, goals: new Set(all.map((p) => GKEY[p])), moved: st.moved_m };
}
const ORD = ["usual", "second", "third", "fourth", "fifth"];
const CK_CACHE = new Map();
function routeCheck(me, other) {   // usual pair: closest distance and time; a clear pair of routes each run twice, if any
  const key = me + "|" + other; if (CK_CACHE.has(key)) return CK_CACHE.get(key);
  const A = teamRoutes(me), B = teamRoutes(other); if (!A.length || !B.length) { CK_CACHE.set(key, null); return null; }
  const c = closest(A[0].path, B[0].path), clear = (x) => x.d >= 1 && x.start >= 0.6;
  let alt = null;
  if (!clear(c)) A.forEach((a, i) => B.forEach((b, j) => { if ((!i && !j) || a.count < 2 || b.count < 2) return; const x = closest(a.path, b.path); const use = Math.min(a.count, b.count); if (clear(x) && (!alt || use > alt.use || (use === alt.use && x.d > alt.x.d))) alt = { i, j, x, use }; }));
  const r = { c, clear: clear(c), bad: c.d < 0.6 || c.start < 0.6, start: c.start < 0.6, alt };
  CK_CACHE.set(key, r); return r;
}
function routeClash(me, other) {
  if (!rmHave(me) || !rmHave(other)) return null;
  const R = routeCheck(me, other); if (!R) return null;
  const { c, alt } = R, m = (d) => (Math.round(d * 10) / 10).toFixed(1);
  if (R.clear) return `Your usual autons don't overlap: they stay at least ${m(c.d)} m apart.`;
  const altTxt = alt ? ` Clear instead: ${esc(me)}'s ${ORD[alt.i] || "other"} auton with ${esc(other)}'s ${ORD[alt.j] || "other"} one (${m(alt.x.d)} m apart at the closest).` : " No other pair of routes they've each run twice stays clear, so agree who waits.";
  if (c.start < 0.6) return `Both autons start in the same spot.${altTxt}`;
  if (c.d < 0.6) return `Both autons come within ${m(c.d)} m of each other ${c.t.toFixed(1)} s in: a likely collision.${altTxt}`;
  return `Both autons pass within ${m(c.d)} m ${c.t.toFixed(1)} s in: close, so check the timing.${alt ? altTxt : ""}`;
}
function autonClash(me, other, partner) {
  const a = autonGoals(me), b = autonGoals(other);
  if (!a || !b || a.moved < 0.6 || b.moved < 0.6) return null;
  // a most-run auton that only ran once isn't much of a habit: say so on the line it drives
  const once = [me, other].filter((n) => (REP[n]?.sections?.auton?.routes?.[0]?.count ?? 0) < 2);
  const why = (n) => (REP[n]?.sections?.auton?.seen ?? 0) > 1 ? `${n} hasn't run the same auton twice yet` : `${n}'s auton was seen once`;
  const q = once.length ? ` (${once.map(why).join("; ")})` : "";
  if (partner) {
    if (a.start === b.start) return `Both autons start at ${a.start.replace(/^its own /, "your own ")}${q}. Agree on who takes that tile.`;
    // with both teams' tracked routes loaded, say how close the usual routes actually get (the Auton clock's check),
    // and if they'd collide, which pair of their other routes stays clear
    const ck = routeClash(me, other);
    if (ck) return ck + q;
    const both = [...a.goals].filter((g) => b.goals.has(g));
    return both.length ? `Both autons go to ${both.map(shortGoal).join(" and ")}${q}. Check they don't collide.` : `Your autons don't overlap${q}.`;
  }
  const theirs = new Set([...b.goals].map((g) => GFLIP[g]));
  const race = [...a.goals].filter((g) => theirs.has(g) && (g === "C" || /neutral/.test(GOALN[g])));
  return race.length ? `Races you to ${race.map(shortGoal).join(" and ")} in auton${q}.` : null;
}
const nOn = (R) => { const k = R.n ?? R.matches?.length ?? 0; return `${k} match${k === 1 ? "" : "es"}`; };
function teamCard(n, side, ev, me, partner) {
  const t = ev.teams.find((x) => x.n === n) || {}, R = REP[n];
  const A = R?.sections?.auton, route = A?.routes?.[0];
  const autonLine = route ? `<div class="line"><b>Auton${A.seen > 1 ? ` · ran it ${route.count} of ${A.seen}` : " · seen once"}:</b> ${esc(route.text)}.${A.routes.length > 1 ? ` <span class="role">${A.routes.length - 1} other route${A.routes.length > 2 ? "s" : ""} seen.</span>` : ""}</div>` : "";
  const W = R ? watchouts(R) : [];
  const clash = me ? autonClash(me, n, partner) : null;
  if (clash) W.unshift(clash);
  return `<div class="tc ${side}"><div class="n"><a href="#team-${esc(n)}">${esc(n)}</a><small>${esc(t.name || "")}</small></div>
    <div class="role">${t.rank ? `${ord(t.rank)} here · ` : ""}${esc(t.record || "")}${t.avg != null ? ` · ${Math.round(t.avg)} points a match` : ""}${t.skills ? ` · skills ${t.skills}` : ""}</div>
    ${histLine(me, n)}${(STARS[evId(ev)] || []).includes(n) ? `<div class="role pk-hasnote">On your shortlist</div>` : ""}
    ${R?.tags?.length ? `<div class="tags">${R.tags.map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : ""}
    ${route ? `<div class="tc-auton"><canvas class="heat auton big" width="200" height="200" data-team="${esc(n)}" aria-label="${esc(n)}'s autonomous routes"></canvas>${autonLine}</div>` : ""}
    ${W.length ? `<ul class="watch-list">${W.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    <details class="tc-notes"><summary>${NOTES[n] ? "Your note" : "Add a note"}</summary>${noteBox(n)}</details>
    ${R ? `<div class="tc-links">${route ? watchBtn({ id: route.typical }, -1, "Watch their auton") : ""}<a class="more" href="#report-${esc(n)}">Full report</a></div><div class="role tc-src">From ${nOn(R)} on video</div>` : `<div class="role">Not on video yet</div>`}</div>`;
}
/* ---------- match plan: all four most-run autons on one field ---------- */
const PLAN_COL = { me: "#f2c230", partner: "#5fd08a", opp1: "#ef6b8a", opp2: "#b48cff" };
function typicalPath(n) {
  const R = REP[n], r = R?.sections?.auton?.routes?.[0]; if (!r) return null;
  const m = R.matches.find((x) => x.id === r.typical && x.route?.length);
  return m ? { path: m.route, count: r.count, seen: R.sections.auton.seen } : null;
}
function planBlock(me, partner, op) {
  const who = [[me, "me", false], [partner, "partner", false], [op[0], "opp1", true], [op[1], "opp2", true]].filter(([n]) => n);
  const have = who.filter(([n]) => typicalPath(n));
  if (have.length < 2) return "";
  const data = esc(JSON.stringify(have.map(([n, k, flip]) => [n, k, flip])));
  return `<div class="pm-plan"><canvas class="plan" width="220" height="220" data-plan="${data}" aria-label="Most-run autons of the teams in this match"></canvas>
    <div><b class="pm-plan-h">Autons in this match</b><ul class="pm-legend">${who.map(([n, k]) => `<li><i style="background:${PLAN_COL[k]}"></i>${esc(n)}${typicalPath(n) ? "" : ` <span class="role">not seen</span>`}</li>`).join("")}</ul>
    <p class="role">Your side is bottom left. Each line is that team's most-run auton; a filled dot is where it starts.</p></div></div>`;
}
function drawPlan(c) {
  const g = c.getContext("2d"), W = c.width;
  g.fillStyle = "#1c1a17"; g.fillRect(0, 0, W, W);
  const P = fieldLines(g, W);
  JSON.parse(c.dataset.plan).forEach(([n, k, flip]) => {
    const t = typicalPath(n); if (!t) return;
    const pts = t.path.map(([x, y]) => flip ? [-x, -y] : [x, y]);
    g.strokeStyle = PLAN_COL[k]; g.fillStyle = PLAN_COL[k]; g.lineWidth = 3; g.lineJoin = "round"; g.globalAlpha = 0.95;
    g.beginPath(); pts.forEach(([x, y], j) => { const [u, v] = P(x, y); j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke();
    const [u0, v0] = P(...pts[0]); g.beginPath(); g.arc(u0, v0, 5, 0, 7); g.fill();
    const [u1, v1] = P(...pts[pts.length - 1]); g.beginPath(); g.arc(u1, v1, 3.5, 0, 7); g.lineWidth = 2; g.stroke();
  });
  g.globalAlpha = 1;
}
/* ---------- the Toggle plan for one match: what they'll come for, what to take, and when ---------- */
function togglePlan(me, partner, op) {
  const S = (n) => REP[n]?.sections || {};
  const opF = op.map((n) => [n, S(n).fight]).filter(([, F]) => F && F.n >= 2);
  // their top Toggle is our bottom one; their right Toggle is our left one
  const threat = { bottom: 0, left: 0 }, who = { bottom: [], left: [] };
  for (const [n, F] of opF) {
    const T = F.target || {}, tot = (T.far_top || 0) + (T.far_right || 0) || 1;
    const b = F.trips * (T.far_top || 0) / tot, l = F.trips * (T.far_right || 0) / tot;
    threat.bottom += b; threat.left += l;
    if (b >= 0.4) who.bottom.push(n); if (l >= 0.4) who.left.push(n);
  }
  // which of their Toggles to take: the quadrant holding their busiest Alliance Goals
  const fav = { left: 0, bottom: 0 };
  for (const n of op) for (const [g, k] of S(n).scoring?.favourites || []) { if (/its own left Alliance Goal/.test(g)) fav.left += k; else if (/its own bottom Alliance Goal/.test(g)) fav.bottom += k; }
  let target = fav.left + fav.bottom >= 1 ? (fav.left >= fav.bottom ? "right" : "top") : null;   // their left Toggle is our right one
  // agree with The calls: what they usually leave in that quadrant decides whether the trip is worth it
  const tcost = 20 * teamScore(me) / 2 / 120, tneed = Math.max(1, Math.ceil(tcost / (holdRate() * 20)));
  const tst = target ? stakeOf(op, target === "right" ? "left" : "bottom") : null;
  const tlvl = !tst || tst.n < 3 ? null : tst.all >= tneed ? 2 : tst.all >= tneed - 1 ? 1 : 0;
  const skipTarget = tlvl === 0 ? target : null;
  if (tlvl === 0) target = null;
  const targetWhy = target ? `The Alliance Goal in that quadrant is where ${op.filter((n) => (S(n).scoring?.favourites || []).some(([g]) => target === "right" ? /own left Alliance/.test(g) : /own bottom Alliance/.test(g))).join(" and ") || "they"} score most` : "";
  // who should travel: the weaker robot by rating keeps the stronger scorer on the Goals (both travelling late did best)
  const us = [me, partner].filter(Boolean);
  const rt = (n) => OFF.teams[n]?.season?.rating ?? null;
  const byRate = us.filter((n) => rt(n) != null).sort((a, b) => rt(a) - rt(b));
  const go = byRate.length === 2 && rt(byRate[1]) - rt(byRate[0]) >= 8 ? byRate[0] : (us.map((n) => [n, S(n).fight?.trips ?? -1]).sort((a, b) => b[1] - a[1])[0] || [partner || me])[0];
  const stays = us.find((n) => n !== go);
  const mine = S(me).fight, a = mine?.auton || {};
  // when their trips usually start, as time left on the driver-control clock
  const times = op.flatMap((n) => (REP[n]?.matches || []).flatMap((x) => (x.raids || []).map((r) => r[0]))).sort((x, y) => x - y);
  const when = times.length >= 4 ? (() => { const q1 = times[Math.floor(times.length / 4)], q3 = times[Math.floor(times.length * 3 / 4)];
    const left = (c) => { const k = Math.max(0, Math.round(120 - c)); return `${Math.floor(k / 60)}:${String(k % 60).padStart(2, "0")}`; };
    return ` Most of their trips come between ${left(q1)} and ${left(q3)} left on the clock.`; })() : "";
  const totalThreat = threat.bottom + threat.left;
  // how often alliances lose one of their Toggles against opponents who travel this much (tools/strategy_site.py)
  const oppTrips = op.reduce((a, n) => a + (S(n).fight?.n >= 3 ? S(n).fight.trips : NaN), 0);
  const band = Number.isFinite(oppTrips) ? (STRAT.risk || []).find((b) => oppTrips >= b.from && oppTrips < b.to && b.lost != null && b.n >= 20) : null;
  // same rule as the plan card's timing line (PB.when): teams with 3+ fights, and a lean only from 6+ lost Toggles
  const FF = op.map((n) => S(n).fight).filter((f) => f && f.n >= 3);
  const lostN = FF.reduce((a, f) => a + (f.lost_during || 0), 0), backN = FF.reduce((a, f) => a + (f.retook || 0), 0);
  const retakers = lostN >= 6 && backN / lostN >= 0.5, slow = lostN >= 6 && backN / lostN <= 0.34;
  const answer = retakers ? ` They took back ${backN} of the ${lostN} Toggles they lost, so go later and stay on it until 0:03.` : slow ? ` They took back only ${backN} of the ${lostN} Toggles they lost, so an earlier steal can hold.` : "";
  const parkers = opF.map(([n, F]) => [n, F.ends?.mid || 0, F.n]), theyPark = parkers.reduce((a, [, k, nn]) => a + k / nn, 0);
  const parkLine = parkers.length ? ` ${parkers.map(([n, k, nn], i) => i ? `${esc(n)} in ${k} of ${nn}` : `${esc(n)} parked in ${k} of ${nn} matches`).join(" and ")}: ${theyPark >= 1.3 ? "expect both of theirs, so you need both of yours there to tie" : theyPark >= 0.6 ? "expect one of theirs, so one of yours ties the count and two take the Center Goal" : "they rarely park, so one of yours takes the Center Goal's yellows"}.` : "";
  const lateBack = STRAT?.retakes?.[2]?.back ?? null, earlyBack = STRAT?.retakes?.[0]?.back ?? null;
  const goAt = retakers ? "About 0:20 left" : slow ? "About 0:45 left" : "About 0:30 left";
  if (!opF.length && !target) return "";
  const m = 30, s = 180, W = s + 2 * m, c = m + s / 2;
  const bar = (x, y, vert, cls) => vert ? `<rect class="${cls}" x="${x - 5}" y="${y - 26}" width="10" height="52" rx="5"/>` : `<rect class="${cls}" x="${x - 26}" y="${y - 5}" width="52" height="10" rx="5"/>`;
  const thr = (k, x2, y2) => threat[k] >= 0.2 ? `<path class="tp-in" d="M ${m + s * 0.74} ${m + s * 0.26} Q ${c + 6} ${c + 6} ${x2} ${y2}" stroke-width="${(2 + 6 * Math.min(1, threat[k] / 2)).toFixed(1)}"/>` : "";
  const svg = `<svg class="tp-field" viewBox="0 0 ${W} ${W}" role="img" aria-label="Toggle plan: they come for your bottom Toggle ${threat.bottom.toFixed(1)} and your left Toggle ${threat.left.toFixed(1)} times a match${target ? `; you take their ${target === "right" ? "left" : "bottom"} Toggle` : ""}">
    <rect x="${m}" y="${m}" width="${s}" height="${s}" rx="12" class="ff-floor"/><path d="M ${m} ${m + s} L ${m} ${m} L ${m + s} ${m + s} Z" class="ff-home"/>
    <line x1="${m}" y1="${m}" x2="${m + s}" y2="${m + s}" class="ff-line"/>
    ${thr("bottom", c, m + s - 12)}${thr("left", m + 12, c)}
    ${target ? `<path class="tp-out" d="M ${m + s * 0.28} ${m + s * 0.72} Q ${c - 6} ${c - 6} ${target === "top" ? `${c} ${m + 12}` : `${m + s - 12} ${c}`}"/>` : ""}
    ${bar(c, m + s, false, "ff-own")}${bar(m, c, true, "ff-own")}${bar(c, m, false, target === "top" ? "ff-far tp-target" : "ff-far")}${bar(m + s, c, true, target === "right" ? "ff-far tp-target" : "ff-far")}
    ${threat.bottom >= 0.2 ? `<text class="ff-t tp-n" x="${c}" y="${m + s + 22}">${threat.bottom.toFixed(1)} a match</text>` : ""}
    ${threat.left >= 0.2 ? `<text class="ff-t tp-n" x="${m - 16}" y="${c}" transform="rotate(-90 ${m - 16} ${c})">${threat.left.toFixed(1)} a match</text>` : ""}
    ${target ? (target === "top" ? `<text class="ff-t tp-g" x="${c}" y="${m - 14}">take</text>` : `<text class="ff-t tp-g" x="${m + s + 18}" y="${c}" transform="rotate(90 ${m + s + 18} ${c})">take</text>`) : ""}
  </svg>`;
  const steps = [
    `<li><b>Autonomous:</b> set both of your Toggles.${mine && (a.set || a.neutral) ? ` ${esc(me)} has set its own ${a.set || 0} of ${(a.set || 0) + (a.neutral || 0) + (a.wrong || 0)} times we could read.` : ""} Yellow you score in autonomous only counts toward the 12-point Bonus if that quadrant's Toggle is set to your colour when autonomous ends, and Center Goal yellow doesn't count at all then. A Toggle set in autonomous was still yours at the buzzer ${pct(STRAT.auton_set?.set?.held ?? 0.73)} of the time, against ${pct(STRAT.auton_set?.yellow?.held ?? 0.44)} when left yellow.</li>`,
    skipTarget ? `<li><b>Their Toggles:</b> usually not worth a trip here (about ${(Math.round(tst.all * 10) / 10)} ${Math.round(tst.all * 10) === 10 ? "yellow half rides" : "yellow halves ride"} on their ${skipTarget} Toggle). Keep scoring unless you count ${tneed} or more yellow halves in one of their quadrants at 0:45.</li>` :
    target ? `<li><b>${goAt}:</b> ${tlvl === 1 ? (goAt.includes("0:45") ? `if you count ${tneed} or more yellow halves there, ` : `if you counted ${tneed} or more yellow halves there at 0:45, `) : ""}${esc(go)} goes for their ${target} Toggle as you look at the field (in their own ${target === "right" ? "left" : "bottom"} quadrant). ${esc(targetWhy)}, so it decides their yellows.${answer}${stays ? ` ${esc(stays)} keeps scoring and joins if the steal turns into a fight.` : ""}</li>` : "",
    totalThreat >= 0.6 ? `<li><b>Watch your ${threat.left >= threat.bottom ? "left" : "bottom"} Toggle:</b> ${esc((threat.left >= threat.bottom ? who.left : who.bottom).join(" and ") || op.join(" and "))} come${(threat.left >= threat.bottom ? who.left : who.bottom).length === 1 ? "s" : ""} for it about ${Math.max(threat.left, threat.bottom).toFixed(1)} times a match.${when}${lateBack != null ? ` A Toggle taken in the last 20 seconds came back only ${Math.round(lateBack * 100)}% of the time (${Math.round(earlyBack * 100)}% earlier), so ${stays ? `${esc(stays)} should be scoring near it by 0:25` : "have a robot near it by 0:25"}${STRAT.guard?.open_threat && STRAT.guard?.guarded_threat ? `; with a robot near, a Toggle under attack was lost ${Math.round(STRAT.guard.guarded_threat.lost * 100)}% of the time instead of ${Math.round(STRAT.guard.open_threat.lost * 100)}%` : ""}.` : " Retake it after their last visit, not during it."}</li>`
      : `<li><b>Your Toggles:</b> these opponents rarely come for them (${totalThreat.toFixed(1)} trips a match between them), so keep both robots scoring until the raid.</li>`,
    `<li><b>Last 5 to 2 seconds:</b> ${stays ? esc(stays) : "the robot that isn't raiding"} drives into the Midfield unless it's still fighting for a Toggle. A Toggle can be worth far more than parking's 8 points, so the Toggles come first; parking is the last move.${parkLine}</li>`,
    `<li><b>Last 3 seconds:</b> everyone off the Toggles. A Toggle a robot is touching at the buzzer counts for nobody.</li>`,
  ].filter(Boolean);
  return `<div class="tp"><div class="tp-fig">${svg}<div class="tp-key"><span><i class="k-in"></i>They come for</span><span><i class="k-out"></i>You take</span></div></div>
    <div class="tp-body"><b class="pm-plan-h">Toggle plan</b>${band ? `<p class="tp-risk ${band.lost >= 0.4 ? "hi" : band.lost >= 0.28 ? "mid" : "lo"}"><b>${band.lost >= 0.4 ? "High" : band.lost >= 0.28 ? "Medium" : "Low"} risk to your Toggles.</b> These two make ${oppTrips.toFixed(1)} trips a match to the other alliance's Toggles between them; against opponents like that, ${Math.round(band.lost * 100)}% of Toggles were lost at the buzzer.</p>` : ""}<ol class="tp-steps">${steps.join("")}</ol>
    <div class="tp-time" aria-hidden="true"><span class="tt-a">Auton</span><span class="tt-s">Score</span><span class="tt-r">Raid</span><span class="tt-o">Off</span></div>
    <p class="role">From these teams' tracked matches: trips are visits to the other alliance's Toggles. Your side is bottom left.</p></div></div>`;
}
/* ---------- pick list ---------- */
const PICK_SORTS = [["rating", "Rating"], ["avg", "Points"], ["skills", "Skills"], ["video", "Most on video"], ["tog", "Toggle trips"], ["pins", "Pins on video"], ["fit", "Fits with you"], ["still", "Best still there"], ["mix", "Your mix"]];
const togTrips = (n) => { const F = REP[n]?.sections?.fight; return F && F.n >= 2 ? F.trips : null; };
/* your own mix: each slider weighs one thing, compared only with the other teams at this event */
const MIX_KEYS = [["rating", "Rating", (t) => t.rating], ["avg", "Points a match", (t) => t.avg], ["skills", "Skills", (t) => t.skills],
  ["speed", "Speed on video", (t) => REP[t.n]?.sections?.robot?.top_fps], ["scored", "Pins scored on video", (t) => REP[t.n]?.sections?.scored?.pts], ["goals", "Busy at the Goals", (t) => REP[t.n]?.sections?.scoring?.visits_per_match],
  ["defence", "Time on the other side", (t) => REP[t.n]?.sections?.defence?.other_side]];
const MIX = (() => { try { return { rating: 2, avg: 2, skills: 1, speed: 1, scored: 1, goals: 0, defence: 0, ...JSON.parse(localStorage.getItem("vv-mix") || "{}") }; } catch { return { rating: 2, avg: 2, skills: 1, speed: 1, scored: 1, goals: 0, defence: 0 }; } })();
function mixScores(ev) {
  const pct = {};
  MIX_KEYS.forEach(([k, , f]) => {
    const vals = ev.teams.map((t) => f(t)).filter((v) => v != null).sort((a, b) => a - b);
    pct[k] = (v) => v == null || vals.length < 2 ? null : vals.filter((x) => x < v).length / (vals.length - 1);
  });
  const out = {};
  ev.teams.forEach((t) => {
    let sum = 0, w = 0, miss = 0;
    MIX_KEYS.forEach(([k, , f]) => { const wt = +MIX[k] || 0; if (!wt) return; const p = pct[k](f(t)); if (p == null) { miss += wt; return; } sum += wt * p; w += wt; });
    out[t.n] = w ? { score: sum / w, part: miss > 0 } : { score: -1, part: true };
  });
  return out;
}
const mixPanel = () => `<div class="pick-mix" id="pick-mix"><p class="role">Slide each one to say how much it matters to you. Teams are compared only with the others at this event; where we have no video for a team, the video sliders are left out of its score and its Mix is marked *.</p>
  ${MIX_KEYS.map(([k, label]) => `<label><span>${label}</span><output>${["Off", "A little", "Some", "A lot"][MIX[k]]}</output><input type="range" min="0" max="3" step="1" value="${MIX[k]}" data-mix="${k}"></label>`).join("")}</div>`;
function pickFit(me, n) {
  if (!me || n === me) return null;
  const a = autonGoals(me), b = autonGoals(n);
  if (!a || !b) return null;
  // either most-run auton ran only once: the auton part is a first read, not a habit
  const thin = [me, n].some((x) => (REP[x]?.sections?.auton?.routes?.[0]?.count ?? 0) < 2) ? " (autons not settled yet)" : "";
  // with both teams' tracked routes loaded: how close their usual autons actually get (the Auton clock's check)
  const ck = rmHave(me) && rmHave(n) ? routeCheck(me, n) : null;
  if (ck && ck.bad && !ck.alt) return { ok: false, text: (ck.start ? "Same start spot" : "Autons collide") + thin };
  if (!ck && a.start === b.start) return { ok: false, text: "Same start tile" + thin };
  if (!ck && a.moved >= 0.6 && b.moved >= 0.6 && [...a.goals].some((g) => b.goals.has(g))) return { ok: false, text: "Same auton Goals" + thin };
  const tm = togTrips(me), tn = togTrips(n);
  const tog = tm != null && tn != null ? (tn >= 2 && tm < 1.8 ? " · goes for Toggles while you score" : tn < 1 && tm < 1 ? " · neither of you goes for Toggles" : "") : "";
  const parkRate = (x) => { const F = REP[x]?.sections?.fight; return F && F.n >= 4 ? (F.ends?.mid || 0) / F.n : null; };
  const pm = parkRate(me), pn = parkRate(n);
  const park = pm != null && pn != null && !tog ? (pn >= 0.4 && pm < 0.25 ? " · parks at the end, which you rarely do" : pn < 0.15 && pm < 0.15 ? " · neither of you parks" : "") : "";
  return { ok: true, text: "Autons fit" + thin + tog + park };
}
/* season numbers, for events that haven't started: record and best skills from the season table, points as the average over every event played */
const seasonOf = (n) => OFF.teams?.[n]?.season || null;
const seasonAvg = (n) => { let s = 0, k = 0; for (const e of OFF.teams?.[n]?.events || []) if (e.avg_scored != null && e.played) { s += e.avg_scored * e.played; k += e.played; } return k ? s / k : null; };
const evStarted = (ev) => ev.teams.some((t) => t.record);
const rowNums = (ev, t) => evStarted(ev) ? { record: t.record, avg: t.avg, skills: t.skills }
  : { record: seasonOf(t.n)?.record ?? null, avg: seasonAvg(t.n), skills: seasonOf(t.n)?.skills ?? null };
/* ---------- alliance selection forecast ----------
   From the qualification rankings: each captain in turn takes a team, picked at random with odds fitted to
   308 real alliance selections from 20 finished divisions (rank counts most, then rating going in and skills).
   Run many times, it gives each team's chance of still being there when you pick. Checked on those divisions:
   teams given about 70% were still there 71% of the time, and so on across the range. Before rankings exist
   the guess is too rough to show (teams given 20% and 60% were both still there about half the time). */
const DRAFT_BETA = [4, 2, 2];
const allianceCount = (n) => n >= 32 ? 16 : n >= 24 ? 12 : 8;
function draftForecast(ev, me, gone = new Set()) {
  const T = ev.teams.filter((t) => t.rank != null && t.div !== null);
  if (T.length < Math.max(8, ev.teams.length * 0.6)) return null;
  const divs = new Set(T.map((t) => t.div)); if (divs.size > 1) return null;
  const N = T.length, mp = Math.max(...T.map((t) => t.pre ?? t.rating ?? 0)) || 1, ms = Math.max(...T.map((t) => t.skills ?? 0)) || 1;
  const U = new Map(T.map((t) => [t.n, Math.exp(DRAFT_BETA[0] * (1 - (t.rank - 1) / N) + DRAFT_BETA[1] * (t.pre ?? t.rating ?? 0) / mp + DRAFT_BETA[2] * (t.skills ?? 0) / ms)]));
  const ranked = T.map((t) => t.n).sort((a, b) => ev.teams.find((x) => x.n === a).rank - ev.teams.find((x) => x.n === b).rank);
  const nAll = allianceCount(ev.teams.length), done = gone.size;
  // alliances already formed: their picks are marked; their captains are taken to be the best-ranked unmarked teams
  const capsDone = ranked.filter((n) => !gone.has(n)).slice(0, done);
  if (me && (gone.has(me) || capsDone.includes(me))) return { me, settled: true };
  const R = 600, there = new Map(ranked.map((n) => [n, 0])), pickers = new Map();
  let cap = 0, picked = 0, seedSum = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < R; r++) {
    const used = new Set([...gone, ...capsDone]);
    for (let k = done; k < nAll; k++) {
      const c = ranked.find((n) => !used.has(n)); if (!c) break;
      used.add(c);
      if (c === me) { cap++; seedSum += k + 1; ranked.forEach((n) => { if (!used.has(n)) there.set(n, there.get(n) + 1); }); }
      const pool = ranked.filter((n) => !used.has(n)); if (!pool.length) break;
      let x = rnd() * pool.reduce((a, n) => a + U.get(n), 0), p = pool[pool.length - 1];
      for (const n of pool) { x -= U.get(n); if (x <= 0) { p = n; break; } }
      used.add(p);
      if (p === me) { picked++; pickers.set(c, (pickers.get(c) || 0) + 1); }
      if (c === me || p === me) { /* your alliance is set; keep going so later captains are right */ }
    }
  }
  const mine = ev.teams.find((t) => t.n === me);
  return { me, rank: mine?.rank ?? null, nAll, done, cap: cap / R, picked: picked / R, seed: cap ? seedSum / cap : null,
    there: new Map([...there].map(([n, c]) => [n, cap ? c / cap : null])),
    pickers: [...pickers].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, c]) => [n, c / R]),
    final: ev.status === "done" };
}
function draftLine(D, me, ev) {
  if (!D || !me) return "";
  if (D.settled) return `<p class="draft"><b>${esc(me)} is already on an alliance.</b></p>`;
  const when = D.final ? "the final rankings" : `the rankings as of ${esc(new Date(OFF.fetched).toLocaleString([], { hour: "numeric", minute: "2-digit" }))}; they can still move until qualifications end`;
  const ord = (k) => { const r = Math.round(k); return r + (["th", "st", "nd", "rd"][(r % 100 > 10 && r % 100 < 14) ? 0 : r % 10] || "th"); };
  if (D.cap >= 0.3) return `<p class="draft"><b>${esc(me)} is ${ord(D.rank)} in the rankings: about ${pct(D.cap)} to choose as a captain, usually ${ord(D.seed)} to choose.</b> ${(() => { const best = ev ? ev.teams.filter((t) => t.n !== me && (D.there.get(t.n) ?? 0) >= 0.5).sort((a, b) => D.there.get(b.n) * (b.rating ?? 0) - D.there.get(a.n) * (a.rating ?? 0)).slice(0, 3) : [];
    const fits = ev ? ev.teams.filter((t) => t.n !== me && (D.there.get(t.n) ?? 0) >= 0.5 && pickFit(me, t.n)?.ok).sort((a, b) => D.there.get(b.n) * (b.rating ?? 0) - D.there.get(a.n) * (a.rating ?? 0))[0] : null;
    const fitLine = fits && !best.slice(0, 3).some((t) => t.n === fits.n) ? ` Best likely there whose auton fits yours: <a href="#team-${esc(fits.n)}">${esc(fits.n)}</a> (${pct(D.there.get(fits.n))}, rated ${Math.round(fits.rating ?? 0)}).` : "";
    const sl = ev ? (STARS[evId(ev)] || []).filter((n) => n !== me && D.there.get(n) != null) : [];
    const slLine = sl.length ? ` Your shortlist: ${sl.map((n) => `<a href="#team-${esc(n)}">${esc(n)}</a> (${D.there.get(n) < 0.03 ? "likely gone" : pct(D.there.get(n)) + " there"})`).join(", ")}.` : "";
    return slLine + (best.length ? ` Best bets still likely there: ${best.map((t) => { const f = pickFit(me, t.n); return `<a href="#team-${esc(t.n)}">${esc(t.n)}</a> (${pct(D.there.get(t.n))}${f && !f.ok ? `, ${esc(f.text[0].toLowerCase() + f.text.slice(1))} as you` : ""})`; }).join(", ")}.` : "") + fitLine; })()} Still there is each team's chance of being available when you choose${D.picked >= 0.05 ? `; ${pct(D.picked)} of the time a higher captain takes you first` : ""}. From ${when}.</p>`;
  return `<p class="draft"><b>${esc(me)} is ${D.rank ? ord(D.rank) : "unranked"}: about ${pct(D.picked)} to be picked${D.pickers.length ? `, most often by ${D.pickers.map(([n, p]) => `${esc(n)} (${pct(p)})`).join(", ")}` : ""}.</b> From ${when}.</p>`;
}
/* teams already picked during alliance selection, per event, on this device */
const TAKEN = (() => { try { return JSON.parse(localStorage.getItem("vv-taken") || "{}"); } catch { return {}; } })();
const saveTaken = () => { try { localStorage.setItem("vv-taken", JSON.stringify(TAKEN)); } catch {} };
const STARS = (() => { try { return JSON.parse(localStorage.getItem("vv-stars") || "{}"); } catch { return {}; } })();
const saveStars = () => { try { localStorage.setItem("vv-stars", JSON.stringify(STARS)); } catch {} };
// shortlist from a team page, for your next event
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-shortlist]"); if (!b) return;
  const [eid, n] = b.dataset.shortlist.split("|"), set = new Set(STARS[eid] || []);
  set.has(n) ? set.delete(n) : set.add(n); STARS[eid] = [...set]; saveStars();
  b.setAttribute("aria-pressed", set.has(n)); b.textContent = set.has(n) ? `On your ${b.dataset.evname} shortlist` : `Shortlist for ${b.dataset.evname}`;
});
document.addEventListener("click", (e) => {
  const b = e.target.closest(".star[data-n]"); if (!b) return;
  const w = document.getElementById("pick-wrap"), eid = w?.dataset.ev; if (!eid) return;
  const set = new Set(STARS[eid] || []); set.has(b.dataset.n) ? set.delete(b.dataset.n) : set.add(b.dataset.n); STARS[eid] = [...set]; saveStars();
  w.innerHTML = pickList(OFF.events[eid], w.dataset.me || null, curSort()); refocus(".star", b.dataset.n);
});
// after the pick list redraws, put keyboard focus back on the same button for the same team (the visible copy)
function refocus(sel, n) { const el = [...document.querySelectorAll(`#pick-wrap ${sel}[data-n="${CSS.escape(n || "")}"]`)].find((x) => x.offsetParent);
  if (el) el.focus({ preventScroll: true }); else { const w = document.getElementById("pick-wrap"); if (w) { w.tabIndex = -1; w.focus({ preventScroll: true }); } } }  // a picked team can drop out of the top 12
const evId = (ev) => Object.keys(OFF.events).find((k) => OFF.events[k] === ev);
const curSort = () => document.querySelector(".pick-sort button[aria-pressed=true]")?.dataset.sort || "rating";
const pickList = (ev, me, key) => (alt("pick") || pickTable)(ev, me, key);
const PICK_ALL = new Set();   // events whose pick list is shown in full
document.addEventListener("click", (e) => {
  const b = e.target.closest(".pick-all"); if (!b) return;
  const w = document.getElementById("pick-wrap"); PICK_ALL.add(w.dataset.ev);
  w.innerHTML = pickList(OFF.events[w.dataset.ev], w.dataset.me || null, curSort());
});
/* printing gives the whole pick list, not the top 12 shown on screen */
{ let undo = null;
  addEventListener("beforeprint", () => { const w = document.getElementById("pick-wrap"); if (!w || PICK_ALL.has(w.dataset.ev)) return;
    PICK_ALL.add(w.dataset.ev); w.innerHTML = pickList(OFF.events[w.dataset.ev], w.dataset.me || null, curSort()); undo = w.dataset.ev; });
  addEventListener("afterprint", () => { const w = document.getElementById("pick-wrap"); if (!w || undo == null) return;
    PICK_ALL.delete(undo); undo = null; w.innerHTML = pickList(OFF.events[w.dataset.ev], w.dataset.me || null, curSort()); }); }
// your record against each team, from every official match
var VREC = new Map();
function vsRec(me) {
  if (VREC.has(me)) return VREC.get(me);
  const out = new Map();
  for (const e of Object.values(OFF.events || {})) for (const m of e.matches || []) {
    if (m.rs == null || (!m.rs && !m.bs) || m.rs === m.bs) continue;
    const side = m.r.includes(me) ? "r" : m.b.includes(me) ? "b" : null; if (!side) continue;
    const won = side === "r" ? m.rs > m.bs : m.bs > m.rs;
    for (const t of side === "r" ? m.b : m.r) { const v = out.get(t) || [0, 0]; v[won ? 0 : 1]++; out.set(t, v); }
  }
  VREC.set(me, out); return out;
}
const histLine = (me, n) => { if (!me || n === me) return ""; const w = partnerRec(me).get(n), a = vsRec(me).get(n);
  return w || a ? `<div class="role tc-hist">${[w ? `Partnered with ${esc(me)}: ${w[0]}–${w[1]}` : "", a ? `${esc(me)} against it: ${a[0]}–${a[1]}` : ""].filter(Boolean).join(" · ")}</div>` : ""; };
// how your team did when it was on the same alliance as each team, from every official match
var PREC = new Map();
function partnerRec(me) {
  if (PREC.has(me)) return PREC.get(me);
  const out = new Map();
  for (const e of Object.values(OFF.events || {})) for (const m of e.matches || []) {
    if (m.rs == null || (!m.rs && !m.bs) || m.rs === m.bs) continue;
    const al = m.r.includes(me) ? m.r : m.b.includes(me) ? m.b : null; if (!al) continue;
    const won = al === m.r ? m.rs > m.bs : m.bs > m.rs;
    for (const t of al) if (t !== me) { const v = out.get(t) || [0, 0]; v[won ? 0 : 1]++; out.set(t, v); }
  }
  PREC.set(me, out); return out;
}
function pickTable(ev, me, key) {
  const tk = new Set(TAKEN[evId(ev)] || []);
  const SN = !evStarted(ev), D = draftForecast(ev, me, tk);
  const num = (t, k) => rowNums(ev, t)[k];
  const val = { rating: (t) => t.rating ?? -1, avg: (t) => num(t, "avg") ?? -1, skills: (t) => num(t, "skills") ?? -1,
    still: (t) => t.n === me || !D?.there?.get(t.n) ? -1 : D.there.get(t.n) * (t.rating ?? 0), video: (t) => REP[t.n] ? (REP[t.n].n ?? 0) : -1,
    fit: (t) => { if (t.n === me) return -1e9; const f = pickFit(me, t.n); return (f ? (f.ok ? 2 : 0.5) : REP[t.n] ? 1 : 0) * 1000 + (t.rating ?? 0); },
    tog: (t) => togTrips(t.n) ?? -1, pins: (t) => REP[t.n]?.sections?.scored?.pts ?? -1, mix: (t) => MS[t.n].score }[key];
  const MS = key === "mix" ? mixScores(ev) : null;
  const st = new Set(STARS[evId(ev)] || []);   // your shortlist sits above everyone else still available
  const all = [...ev.teams].sort((a, b) => tk.has(a.n) - tk.has(b.n) || st.has(b.n) - st.has(a.n) || val(b) - val(a));
  const eid0 = evId(ev), full = PICK_ALL.has(eid0) || all.length <= 16;
  const list = full ? all : all.filter((t, i) => i < 12 || t.n === me);
  let rank = 0;
  const cmp = st.size >= 2 ? `<p class="cmp-link"><a href="#compare-${[...st].slice(0, 4).map(encodeURIComponent).join("-")}${me ? `~${encodeURIComponent(me)}` : ""}">Compare your shortlist side by side</a></p>` : "";
  return `${draftLine(D, me, ev)}${cmp}<table class="pick"><thead><tr><th class="n">#</th><th>Team</th><th class="n">Rating</th><th class="n">${SN ? "Season record" : "Record"}</th><th class="n" ${SN ? 'title="Average alliance score over the events it has played this season"' : ""}>Points</th><th class="n">${SN ? "Best skills" : "Skills"}</th>${D && D.cap >= 0.3 ? '<th class="n" title="Chance it is still available when you choose, from the rankings">Still there</th>' : ""}${MS ? '<th class="n">Mix</th>' : ""}<th class="n" title="How often its alliance won the autonomous bonus (official results)">Auton</th><th class="n" title="Pin points a match on video, scaled across streams">Pins</th><th class="n" title="Trips to the other alliance's Toggles a match">Trips</th><th>How it plays</th>${me && REP[me] ? "<th>With you</th>" : ""}<th><span class="sr">Picked</span></th></tr></thead><tbody>
    ${list.map((t) => { const f = pickFit(me, t.n), gone = tk.has(t.n), rn = rowNums(ev, t); return `<tr data-pick-n="${esc(t.n)}" class="${t.n === me ? "me" : ""}${gone ? " taken" : ""}${st.has(t.n) && !gone ? " starred" : ""}"><td class="n">${gone ? "–" : ++rank}</td><td><b><a href="#team-${esc(t.n)}">${esc(t.n)}</a></b><small style="display:block;color:var(--mute)">${esc(t.name || "")}</small>${NOTES[t.n] ? `<small class="pt-note" title="${esc(NOTES[t.n])}">${esc(NOTES[t.n].length > 60 ? NOTES[t.n].slice(0, 57) + "…" : NOTES[t.n])}</small>` : ""}</td><td class="n">${t.rating != null ? Math.round(t.rating) : "–"}</td><td class="n">${esc(rn.record || "–")}</td><td class="n">${rn.avg != null ? Math.round(rn.avg) : "–"}</td><td class="n">${rn.skills || "–"}</td>${D && D.cap >= 0.3 ? `<td class="n">${t.n === me || gone || D.there.get(t.n) == null ? "–" : D.there.get(t.n) < 0.03 ? `<span class="still gone">Gone</span>` : `<span class="still" style="--v:${D.there.get(t.n).toFixed(2)}">${pct(D.there.get(t.n))}</span>`}</td>` : ""}${MS ? `<td class="n">${MS[t.n].score >= 0 ? Math.round(MS[t.n].score * 100) + (MS[t.n].part ? "<small>*</small>" : "") : "–"}</td>` : ""}
      <td class="n">${autonShare(t.n) ? pct(autonShare(t.n).share) : "–"}</td><td class="n">${REP[t.n]?.sections?.scored ? Math.round(REP[t.n].sections.scored.pts) : "–"}</td><td class="n">${togTrips(t.n) != null ? togTrips(t.n).toFixed(1) : "–"}</td>
      <td>${REP[t.n] ? `<div class="tags">${(REP[t.n].tags.length ? REP[t.n].tags : ["Scouted"]).slice(0, 1).map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : `<span class="role" style="color:var(--mute);font-size:13px">Not on video yet</span>`}</td>${me && REP[me] ? `<td>${f ? `<span class="fit ${f.ok ? "ok" : "no"}">${f.text}</span>` : `<span class="role" style="color:var(--mute);font-size:13px">–</span>`}${(() => { const pr = partnerRec(me).get(t.n); return pr ? `<small class="pt-rec">Partners before: ${pr[0]}–${pr[1]}</small>` : ""; })()}</td>` : ""}<td>${t.n === me ? "" : `<span class="pk-btns"><button type="button" class="star" data-n="${esc(t.n)}" aria-pressed="${st.has(t.n)}">${st.has(t.n) ? "On your list" : "Shortlist"}</button><button type="button" class="take" data-n="${esc(t.n)}" aria-pressed="${gone}">${gone ? "Picked" : "Mark picked"}</button></span>`}</td></tr>`; }).join("")}
    </tbody></table>${full ? "" : `<button type="button" class="btn ghost pick-all">Show all ${all.length} teams</button>`}`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".take, .take-clear"); if (!b) return;
  const w = document.getElementById("pick-wrap"), eid = w.dataset.ev;
  if (b.classList.contains("take-clear")) delete TAKEN[eid];
  else { const set = new Set(TAKEN[eid] || []); set.has(b.dataset.n) ? set.delete(b.dataset.n) : set.add(b.dataset.n); TAKEN[eid] = [...set]; }
  saveTaken();
  w.innerHTML = pickList(OFF.events[eid], w.dataset.me || null, curSort()); if (b.dataset.n) refocus(".take", b.dataset.n);
  const c = document.querySelector(".take-clear"); if (c) c.hidden = !(TAKEN[eid] || []).length;
});
document.addEventListener("click", (e) => {
  const b = e.target.closest(".pick-sort button"); if (!b) return;
  const w = document.getElementById("pick-wrap"), ev = OFF.events[w.dataset.ev];
  b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  w.innerHTML = pickList(ev, w.dataset.me || null, b.dataset.sort);
  const mp = document.getElementById("pick-mix-slot"); if (mp) mp.innerHTML = b.dataset.sort === "mix" ? mixPanel() : "";
});
/* the pick list as it is sorted now, with your notes, as a CSV any spreadsheet opens */
document.addEventListener("click", (e) => {
  const b = e.target.closest(".pick-csv"); if (!b) return;
  const w = document.getElementById("pick-wrap"), ev = OFF.events[w.dataset.ev], me = w.dataset.me || null;
  const key = document.querySelector(".pick-sort button[aria-pressed=true]")?.dataset.sort || "rating";
  const MS = key === "mix" ? mixScores(ev) : null;
  // every team, even while the page shows only the top of the list
  const had = PICK_ALL.has(w.dataset.ev); PICK_ALL.add(w.dataset.ev);
  const tmp = document.createElement("div"); tmp.innerHTML = pickList(ev, me, key); if (!had) PICK_ALL.delete(w.dataset.ev);
  const order = [...tmp.querySelectorAll("[data-pick-n]")].map((a) => a.dataset.pickN);
  const byN = Object.fromEntries(ev.teams.map((t) => [t.n, t]));
  const q = (v) => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const head = ["Rank", "Team", "Name", "Rating", "Record", "Points a match", "Skills", ...(MS ? ["Your mix"] : []), "How it plays", "Matches on video", "Pin points a match on video", "Toggle trips a match", ...(me && REP[me] ? ["With " + me] : []), "Picked", "Shortlist", "Your notes"];
  const rows = order.map((n, i) => { const t = byN[n], f = pickFit(me, n);
    return [(TAKEN[w.dataset.ev] || []).includes(n) ? "" : i + 1, n, t.name, t.rating != null ? Math.round(t.rating) : "", rowNums(ev, t).record, rowNums(ev, t).avg != null ? Math.round(rowNums(ev, t).avg) : "", rowNums(ev, t).skills, ...(MS ? [MS[n].score >= 0 ? Math.round(MS[n].score * 100) : ""] : []),
      REP[n] ? (REP[n].tags.join("; ") || "Scouted") : "", REP[n]?.n ?? 0, REP[n]?.sections?.scored?.pts != null ? Math.round(REP[n].sections.scored.pts) : "", togTrips(n) != null ? Math.round(togTrips(n) * 10) / 10 : "", ...(me && REP[me] ? [f ? f.text : ""] : []), (TAKEN[w.dataset.ev] || []).includes(n) ? "Yes" : "", (STARS[w.dataset.ev] || []).includes(n) ? "Yes" : "", NOTES[n] || ""]; });
  const csv = "\ufeff" + [head, ...rows].map((r) => r.map(q).join(",")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `pick list ${(ev.short || "event").replace(/ \(Fall 2026\)$/, "")}${me ? " " + me : ""}.csv`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});
document.addEventListener("input", (e) => {
  const r = e.target.closest?.("input[data-mix]"); if (!r) return;
  MIX[r.dataset.mix] = +r.value; r.previousElementSibling.textContent = ["Off", "A little", "Some", "A lot"][+r.value];
  try { localStorage.setItem("vv-mix", JSON.stringify(MIX)); } catch {}
  const w = document.getElementById("pick-wrap"); w.innerHTML = pickList(OFF.events[w.dataset.ev], w.dataset.me || null, "mix");
});
/* a row of your matches to jump between; the first one without a score is marked as next */
function jumpStrip(mine, me) {
  if (mine.length < 2) return "";
  const played = (m) => m.rs != null && (m.rs || m.bs);
  let last = -1; mine.forEach((m, i) => { if (played(m)) last = i; });
  const next = last + 1 < mine.length ? last + 1 : -1;
  return `<nav class="pm-jump" aria-label="Jump to a match">${mine.map((m, i) => {
    const red = m.r.includes(me), my = red ? m.rs : m.bs, th = red ? m.bs : m.rs, done = m.rs != null && (m.rs || m.bs);
    const res = done ? (my > th ? "W" : my < th ? "L" : "T") : "";
    return `<button type="button" data-pm="${i}" class="${i === next ? "next" : ""}${res ? " r-" + res : ""}">${esc(m.m.replace(/^Qual(ifier|ification)? #?/i, "Q"))}${res ? ` <small>${res}</small>` : i === next ? " <small>next</small>" : ""}</button>`;
  }).join("")}</nav>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".pm-jump button"); if (!b) return;
  document.getElementById("pm-" + b.dataset.pm)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});
function evHeader(ev, eid, me) {
  const onVideo = ev.teams.filter((t) => REP[t.n]).length;
  return `<h3 class="tname disp ev-title">${esc(ev.short.replace(/ \(Fall 2026\)$/, ""))}</h3>
    <div class="ev-meta"><div class="tstats"><span>${esc(evDay(ev.date))}</span><span><b>${ev.teams.length}</b> teams</span><span><b>${onVideo}</b> scouted on video</span>${OFF.fetched ? `<span>Results updated <span data-ago="${esc(OFF.fetched)}">${esc(checkedAgo(OFF.fetched))}</span></span>` : ""}</div>
    <div class="ev-acts"><button type="button" class="btn ghost" onclick="print()">Print this page</button>${ev.teams.some((t) => NOTES[t.n]) || (STARS[eid] || []).length ? `<button type="button" class="btn ghost copy-notes" data-ev="${esc(eid)}">${CAN_SHARE ? "Send my notes for this event" : "Copy my notes for this event"}</button>` : ""}</div></div>
    ${me && !ev.teams.some((t) => t.n === me) ? `<p class="scout-note">${esc(me)} isn't on this event's team list.</p>` : ""}`;
}
/* one match from one team's point of view */
function matchView(m, me) {
  const red = m.r.includes(me), al = red ? m.r : m.b, op = red ? m.b : m.r;
  const done = m.rs != null && (m.rs || m.bs), my = red ? m.rs : m.bs, th = red ? m.bs : m.rs;
  return { red, side: red ? "r" : "b", oside: red ? "b" : "r", partner: al.filter((x) => x !== me), op, done, my, th,
    win: m.p != null ? (red ? m.p : 1 - m.p) : null, res: done ? (my > th ? "Won" : my < th ? "Lost" : "Tied") : "" };
}
function evMatches(ev, me, mine) {
  return `<div class="pm-sec"><h4 class="disp" style="font-size:34px;margin:30px 0 4px">${esc(me)}'s matches</h4>` + jumpStrip(mine, me) + mine.map((m, mi) => {
    const v = matchView(m, me);
    return `<div class="pm" id="pm-${mi}"><div class="pm-head"><b>${esc(m.m)}</b><span>${v.red ? "Red" : "Blue"} alliance${v.win != null ? ` · ${Math.round(v.win * 100)}% to win going in` : ""}</span>${v.done ? `<span class="res">${v.res} ${v.my}–${v.th}</span>` : ""}<a class="more pm-plan-link" href="#plan-${esc([me, v.partner[0], ...v.op].join("-"))}">Game plan</a></div>
      <div class="pm-plans">${planBlock(me, v.partner[0], v.op)}${togglePlan(me, v.partner[0], v.op)}</div>
      <div class="pm-grid">${v.partner.map((p) => teamCard(p, v.side, ev, me, true)).join("")}${v.op.map((o) => teamCard(o, v.oside, ev, me, false)).join("")}</div></div>`;
  }).join("") + "</div>";
}
function evPick(ev, eid, me) {
  return `<h4 class="disp" id="pick-list" style="font-size:34px;margin:40px 0 12px;scroll-margin-top:90px">Pick list</h4>
    <p class="scout-note">Every team here. Rating is from going into the event${evStarted(ev) ? "" : "; record, points and skills are from the season so far, since this event hasn't started"}; tags come from the matches we've watched.${me && REP[me] ? ` "With you" compares each team's most-run auton with ${esc(me)}'s.` : ""}</p>
    <div class="pick-sort" role="group" aria-label="Sort the pick list">${PICK_SORTS.filter(([k]) => (k !== "fit" || (me && REP[me])) && (k !== "still" || draftForecast(ev, me)?.cap >= 0.3)).map(([k, label]) => `<button type="button" data-sort="${k}" aria-pressed="${k === "rating"}">${label}</button>`).join("")}</div>
    <div id="pick-mix-slot"></div>
    <p class="scout-note pick-help">Shortlist the teams you want and they stay at the top. During alliance selection, mark each team as it's picked: the best teams left move up. <button type="button" class="take-clear" ${(TAKEN[eid] || []).length ? "" : "hidden"}>Clear picks</button></p>
    <p class="scout-note pick-key"><b>Auton</b> how often its alliance won the autonomous bonus · <b>Pins</b> Pin points a match on video · <b>Trips</b> visits to the other alliance's Toggles a match</p>
    <div class="scroll" id="pick-wrap" data-ev="${esc(eid)}" data-me="${esc(me || "")}">${pickList(ev, me, "rating")}</div>
    <button type="button" class="btn ghost pick-csv" style="margin-top:16px">Download the pick list as a spreadsheet</button>`;
}
// teams at this event we have no video of: the ones worth filming
function noVideo(ev, me) {
  const none = ev.teams.filter((t) => t.n !== me && !REP[t.n]).sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  if (!none.length) return "";
  return `<div class="novid"><b>No usable video yet of ${none.length} of the ${ev.teams.length} teams here,</b> so there's nothing to scout them from. Most of them only play at events nobody streams. If you can film their matches at a league night (one phone, up high, whole field in view, one clip per match), they can be read like any streamed match.
    <span class="novid-list">${none.slice(0, 24).map((t) => `<a href="#team-${esc(t.n)}">${esc(t.n)}</a>`).join("")}${none.length > 24 ? `<span>and ${none.length - 24} more</span>` : ""}</span>${watchLive(ev, none)}</div>`;
}
// teams seen in only one or two matches: their lines here rest on very little, so they're worth watching too
function thinVideo(ev, me) {
  const thin = ev.teams.filter((t) => t.n !== me && REP[t.n] && (REP[t.n].n ?? 0) < 3).sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  if (!thin.length) return "";
  return `<div class="novid"><b>Seen in only one or two matches: ${thin.length} team${thin.length === 1 ? "" : "s"} here,</b> so what the site says about them rests on very little.
    <span class="novid-list">${thin.slice(0, 24).map((t) => `<a href="#team-${esc(t.n)}">${esc(t.n)}</a>`).join("")}${thin.length > 24 ? `<span>and ${thin.length - 24} more</span>` : ""}</span>${watchLive(ev, thin)}</div>`;
}
// with a schedule out: the matches still to play where those teams are on the field, so a scout in the stands can watch them
function watchLive(ev, none) {
  const set = new Set(none.map((t) => t.n)), rows = [];
  for (const m of ev.matches || []) { if (m.rs != null && (m.rs || m.bs)) continue; const who = [...m.r, ...m.b].filter((n) => set.has(n)); if (who.length) rows.push({ m, who }); }
  if (!rows.length) return "";
  rows.sort((a, b) => rank(a.m.m) - rank(b.m.m));
  return `<p class="novid-watch"><b>Watch them in the stands:</b> ${rows.slice(0, 12).map((r) => `${esc(r.m.m)} (${r.who.map(esc).join(", ")})`).join(" · ")}${rows.length > 12 ? ` · and ${rows.length - 12} more` : ""}. Add what you see as a note on their card or team page.</p>`;
}
function showEvent(eid, me) {
  const ev = OFF.events[eid], out = $("#prep-out");
  if (!ev) { out.innerHTML = `<div class="empty"><p><b>We don't have that event yet.</b></p></div>`; return; }
  if (!withMatches([...ev.teams.map((t) => t.n), ...ev.matches.flatMap((m) => [...m.r, ...m.b]), me], out, `event ${eid} ${me}`, () => showEvent(eid, me))) return;
  $("#prep-ev").value = eid; if (me) $("#prep-team").value = me;
  const here = me && ev.teams.some((t) => t.n === me);
  const mine = me ? ev.matches.filter((m) => m.r.includes(me) || m.b.includes(me)) : [];
  const list = [...ev.teams].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  const known = list.filter((t) => t.n !== me && REP[t.n]?.sections?.auton).slice(0, 6);
  const matches = alt("prep")?.matches || evMatches;
  out.innerHTML = evHeader(ev, eid, me)
    + (here ? (mine.length ? matches(ev, me, mine) : `<p class="scout-note">The match schedule for this event isn't out yet.${known.length ? "" : " The pick list below is ready now."}</p>`) : "")
    + (!mine.length && known.length ? `<h4 class="disp" style="font-size:34px;margin:30px 0 4px">Teams to know</h4>
      <p class="scout-note">The highest-rated teams here that we've watched${ev.matches.length ? "" : ", so you know their autons before the schedule comes out"}.</p>
      <div class="pm-grid know">${known.map((t) => teamCard(t.n, "", ev, here ? me : null, false)).join("")}</div>` : "")
    + noVideo(ev, me) + thinVideo(ev, me)
    + evPick(ev, eid, me);
  alt("prep")?.after?.(out, ev, me, mine);
}
/* ---------- full scouting report ---------- */
const mmss2 = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const watchBtn = (m, t, label) => NOREP.has(m.id) ? "" : `<button type="button" class="watch" data-replay="${esc(m.id)}" ${t != null ? `data-t="${(+t).toFixed(1)}"` : ""}>${esc(label)}</button>`;
// a bar for a ranking: the number reads "beats 24%" so it isn't mistaken for the rate in the line beside it
const rankBar = (v) => `<span class="bar"><i style="width:${Math.min(100, Math.round(v * 100))}%"></i></span><b class="num rkn"><small>beats</small>${pct(v)}</b>`;
const bar = (v, cls = "", label = true) => `<span class="bar ${cls}"><i style="width:${Math.min(100, Math.round(v * 100))}%"></i></span>${label ? `<b class="num">${pct(v)}</b>` : ""}`;
/* which report section a summary sentence belongs to, so each sentence is said once, next to its detail */
const sentenceFor = (R) => {
  const by = { auton: [], goals: [], robot: [], driver: [] };
  for (const x of new Set(R.summary || [])) {
    if (/autonomous/i.test(x)) by.auton.push(x);
    else if (/speed|fastest|faster|quicker|slower/i.test(x)) by.robot.push(x);
    else if (/Goal|colour|yellow|gambler/i.test(x) && !/Toggle/.test(x)) by.goals.push(x);
    else by.driver.push(x);
  }
  return by;
};
const lead = (xs) => xs.length ? `<div class="lead">${xs.map((x) => `<p>${esc(x)}</p>`).join("")}</div>` : "";
const fromN = (k, what = "matches") => `<span class="from">from ${k} ${k === 1 ? what.replace(/^matches/, "match") : what}</span>`;
/* the report's sections, built once, so every layout of the team page shows the same sentences and numbers */
/* ---------- the Toggle fight: what a team does about Toggles, from tracked positions and readable Toggle colours ---------- */
const ROLE_N = { locker: "Locker", guard: "Guard", raider: "Raider", scorer: "Scorer" };
const ROLE_HOW = { locker: "sat on the other side's Toggles", guard: "stayed near its own Toggles", raider: "spent the match on the other side", scorer: "stayed home and scored" };
const ROLE_D = { locker: "sits on the other alliance's Toggles", guard: "sits on its own Toggles", raider: "works the other side's Goals", scorer: "stays home and scores" };
const END_N = { home: "home", mid: "Midfield", far_tog: "on their Toggle", own_tog: "on its own Toggle", far: "on the far side" };
const plural = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
/* which Toggle to take from a team: the one over its busiest Alliance Goal (its own left Goal sits under its left Toggle) */
function busiestToggle(S) {
  const fav = (S.scoring?.favourites || []).find(([g]) => /its own (left|bottom) Alliance Goal/.test(g));
  if (!fav) return null;
  return /left/.test(fav[0]) ? { theirs: "left", yours: "right", goal: "its own left Alliance Goal" } : { theirs: "bottom", yours: "top", goal: "its own bottom Alliance Goal" };
}
/* one line for the team page: its usual Toggle role and how often it travels */
function fightLine(R) {
  const F = R?.sections?.fight; if (!F || F.n < 2) return "";
  const r = F.roles || {}, top = Object.keys(ROLE_N).sort((a, b) => (r[b] || 0) - (r[a] || 0))[0];
  const own = F.own_end || {}, ownN = (own.ours || 0) + (own.theirs || 0);
  const SCd = R?.sections?.scored;
  return `<div class="fight-line"><span title="${esc(ROLE_HOW[top])}"><b>${ROLE_N[top]}</b> in ${r[top]} of ${F.n}<small class="fl-how">: ${esc(ROLE_HOW[top])}</small></span>${SCd ? `<span>scores about <b>${Math.round(SCd.pts)}</b> points of Pins a match on video${SCd.own + SCd.yellow > 0 ? ` (<b>${Math.round((100 * SCd.yellow) / (SCd.own + SCd.yellow))}%</b> yellow)` : ""}</span>` : ""}<span><b>${F.trips.toFixed(1)}</b> trips a match to their Toggles</span>${ownN ? `<span>kept its own Toggles at the buzzer <b>${own.ours} of ${ownN}</b> time${ownN === 1 ? "" : "s"} we could read</span>` : ""}<span>parked in the Midfield in <b>${F.ends?.mid || 0} of ${F.n}</b></span></div>`;
}
function fightTips(S) {
  const F = S.fight; if (!F) return [];
  const out = [], n = F.n, T = F.target || {}, tt = (T.far_top || 0) + (T.far_right || 0);
  // their top Toggle is your bottom one, their right Toggle is your left one
  const aim = tt >= 3 && Math.max(T.far_top, T.far_right) >= 0.65 * tt ? (T.far_top > T.far_right ? "your bottom Toggle" : "your left Toggle") : "your Toggles";
  if (F.trips >= 2 || F.lock_share >= 0.2) out.push(`Comes for ${aim}: ${F.trips.toFixed(1)} trips a match. Keep a robot scoring near home from 0:25: a Toggle taken in the last 20 seconds rarely comes back.`);
  else if (F.trips >= 1.2) out.push(`Visits ${aim} now and then (${F.trips.toFixed(1)} trips a match). Check your Toggles before the buzzer.`);
  if (F.late >= 0.5) out.push("Goes for Toggles in the last 25 seconds, so don't count a Toggle as safe until the buzzer.");
  const own = F.own_end || {}, ownN = (own.ours || 0) + (own.theirs || 0) + (own.neutral || 0);
  if (ownN >= 3 && own.theirs * 3 >= ownN) out.push(ownN >= 6 ? `Loses its own Toggles at the buzzer (${own.theirs} of ${ownN} we could read). A late raid has a real chance.` : `Lost its own Toggles at the buzzer ${own.theirs} of the ${ownN} times we could read, only a few, so a late raid may be worth a look.`);
  if ((F.roles?.guard || 0) * 2 >= n && n >= 2) out.push("Usually guards its own Toggles. That robot isn't scoring, so outscore it and take the Toggle it isn't sitting on.");
  else if (F.trips < 0.8 && F.guard_share < 0.15) out.push("Rarely touches Toggles. Take one of its Toggles late; it may not come back for it.");
  if (F.lost_during >= 3 && F.retook * 3 >= F.lost_during * 2) out.push(`${F.lost_during >= 6 ? "Takes its Toggles back" : "Took its Toggles back"} (${F.retook} of ${F.lost_during}${F.lost_during < 6 ? ", only a few seen" : ""}${F.retake_s != null ? `, usually within ${Math.round(F.retake_s)} s` : ""}). Steal late enough that it can't answer.`);
  else if (F.lost_during >= 3 && F.retook * 3 <= F.lost_during) out.push(F.lost_during >= 6 ? `Rarely takes a lost Toggle back (${F.retook} of ${F.lost_during}), so an earlier steal can stick.` : `Took a lost Toggle back ${F.retook} of the ${F.lost_during} times we saw, only a few, so an earlier steal might stick.`);
  if ((F.ends?.mid || 0) * 2 >= n && n >= 2) out.push("Parks in the Midfield at the end. That leaves its Toggles open in the last seconds, and you need as many robots in the Midfield to keep the Center Goal's yellows from going its way.");
  const b = busiestToggle(S);
  if (b) out.push(`Its busiest Goal is ${b.goal}. Take its ${b.yours} Toggle as you look at the field (its own ${b.theirs} one) and its yellows there are yours.`);
  const a = F.auton || {};
  if ((a.neutral || 0) + (a.wrong || 0) >= 2 && (a.neutral || 0) + (a.wrong || 0) >= (a.set || 0)) out.push("Often leaves its own Toggles unset in autonomous.");
  // tips from one or two tracked matches: say how little they rest on, the same as the watch-for lines
  return n < 3 ? out.map((x) => `${x} (From ${n === 1 ? "its one tracked match" : "just 2 tracked matches"}.)`) : out;
}
/* the field from this team's side: its own Toggles bottom and left, the other alliance's top and right */
function fightField(F) {
  const m = 40, s = 200, W = s + 2 * m, cx = m + s / 2, T = F.target || {};
  const trip = (k) => (T[k] || 0) / F.n;
  const wallBar = (x, y, vert, cls) => vert ? `<rect class="${cls}" x="${x - 5}" y="${y - 30}" width="10" height="60" rx="5"/>` : `<rect class="${cls}" x="${x - 30}" y="${y - 5}" width="60" height="10" rx="5"/>`;
  const arrow = (x2, y2, k) => { const w = trip(k); if (w < 0.05) return ""; return `<path class="ff-raid" d="M ${m + s * 0.27} ${m + s * 0.73} Q ${cx - 8} ${cx - 8} ${x2} ${y2}" stroke-width="${(2 + 8 * Math.min(1, w / 1.6)).toFixed(1)}"/>`; };
  return `<svg class="ff" viewBox="0 0 ${W} ${W}" role="img" aria-label="How often it goes for each of the other alliance's Toggles: top ${trip("far_top").toFixed(1)}, right ${trip("far_right").toFixed(1)} a match">
    <rect x="${m}" y="${m}" width="${s}" height="${s}" rx="14" class="ff-floor"/>
    <path d="M ${m} ${m + s} L ${m} ${m} L ${m + s} ${m + s} Z" class="ff-home"/>
    <line x1="${m}" y1="${m}" x2="${m + s}" y2="${m + s}" class="ff-line"/>
    <path d="M ${cx} ${cx - s / 6} L ${cx + s / 6} ${cx} L ${cx} ${cx + s / 6} L ${cx - s / 6} ${cx} Z" class="ff-mid"/>
    ${arrow(cx, m + 12, "far_top")}${arrow(m + s - 12, cx, "far_right")}
    ${wallBar(cx, m + s, false, "ff-own")}${wallBar(m, cx, true, "ff-own")}${wallBar(cx, m, false, "ff-far")}${wallBar(m + s, cx, true, "ff-far")}
    <text x="${cx}" y="${m - 14}" class="ff-t">${trip("far_top").toFixed(1)} a match</text>
    <text x="${m + s + 22}" y="${cx}" class="ff-t" transform="rotate(90 ${m + s + 22} ${cx})">${trip("far_right").toFixed(1)} a match</text>
    <text x="${cx}" y="${m + s + 26}" class="ff-t mute">its own Toggles</text>
    <text x="${m + 14}" y="${m + s - 14}" class="ff-t mute" text-anchor="start">home</text>
  </svg>`;
}
/* when in the match it goes for the other alliance's Toggles: one row per match, a dot per trip */
function raidTimeline(ms) {
  const rows = ms.filter((m) => m.raids);
  if (!rows.length || !rows.some((m) => m.raids.length)) return "";
  const W = 560, L = 16, R = 14, top = 22, rh = 9, H = top + rows.length * rh + 26, x = (t) => L + (t / 120) * (W - L - R);
  const med = (() => { const v = rows.flatMap((m) => m.raids.map((r) => r[0])).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; })();
  const mm = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
  return `<figure class="raid-tl"><figcaption>When it goes for their Toggles <span>Each row is a match. Half its trips start before ${mm(med)} into the match.</span></figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trips to the other alliance's Toggles by time in the match; half start before ${mm(med)}">
    <rect x="${x(0)}" y="${top - 6}" width="${x(15) - x(0)}" height="${rows.length * rh + 6}" class="rt-auto"/>
    <rect x="${x(95)}" y="${top - 6}" width="${x(120) - x(95)}" height="${rows.length * rh + 6}" class="rt-late"/>
    <text x="${x(7.5)}" y="${top - 10}" class="rt-lab">auton</text><text x="${x(107.5)}" y="${top - 10}" class="rt-lab">last 25 s</text>
    ${rows.map((m, i) => `<line x1="${x(15)}" x2="${x(120)}" y1="${top + i * rh + 3}" y2="${top + i * rh + 3}" class="rt-row"/>${m.raids.map(([t, w]) => `<circle cx="${x(t).toFixed(1)}" cy="${top + i * rh + 3}" r="3.6" class="rt-dot ${w === "far_top" ? "top" : "right"}"><title>${esc(m.match)}: ${mm(t)} into the match, their ${w === "far_top" ? "top" : "right"} Toggle</title></circle>`).join("")}`).join("")}
    <line x1="${x(med)}" x2="${x(med)}" y1="${top - 4}" y2="${top + rows.length * rh}" class="rt-med"/>
    ${[0, 30, 60, 90, 120].map((t) => `<text x="${x(t)}" y="${H - 6}" class="rt-ax" text-anchor="${t === 0 ? "start" : t === 120 ? "end" : "middle"}">${mm(t)}</text>`).join("")}
    </svg><div class="rt-key"><span><i class="top"></i>their top Toggle</span><span><i class="right"></i>their right Toggle</span></div></figure>`;
}
function fightPart(id, S, n) {
  const F = S.fight; if (!F || !F.n) return "";
  const R = F.roles || {}, roles = Object.keys(ROLE_N).filter((k) => R[k]);
  const top = roles.slice().sort((a, b) => R[b] - R[a])[0];
  const own = F.own_end || {}, ownN = (own.ours || 0) + (own.theirs || 0) + (own.neutral || 0);
  const far = F.far_end || {}, farN = (far.ours || 0) + (far.theirs || 0) + (far.neutral || 0);
  const a = F.auton || {}, aN = (a.set || 0) + (a.neutral || 0) + (a.wrong || 0);
  const rk = S.ranks?.trips;
  const lines = [
    n === 1 ? `A ${ROLE_N[top].toLowerCase()} in the one match seen: it ${ROLE_D[top]}.` : R[top] * 2 > n ? `Usually a ${ROLE_N[top].toLowerCase()} (${R[top]} of ${n} matches): it ${ROLE_D[top]}.` : n === 1 ? `A ${ROLE_N[top].toLowerCase()} in the one match seen: it ${ROLE_D[top]}.` : `No single role: ${roles.sort((x, y) => R[y] - R[x]).map((k) => `${ROLE_N[k].toLowerCase()} in ${R[k]}`).join(", ")} of ${n} matches.`,
    `Goes for the other alliance's Toggles ${F.trips.toFixed(1)} times a match${rk != null ? `, more than ${pct(rk)} of robots we tracked` : ""}${F.late >= 0.3 ? `, ${F.late.toFixed(1)} a match in the last 25 seconds` : ""}.`,
  ];
  const ends = Object.entries(F.ends || {}).sort((x, y) => y[1] - x[1]);
  const tips = fightTips(S);
  return `<section class="rep-sec rep-grid fight-sec">
    <div><h4>The Toggle fight</h4>${fromN(n)}${lead(lines)}
      <div class="roles-strip" role="img" aria-label="Its role in each match">${Object.keys(ROLE_N).map((k) => R[k] ? `<span class="rs-${k}" style="flex:${R[k]}" title="${ROLE_N[k]}: ${R[k]}">${R[k] / n >= 0.2 ? `${ROLE_N[k]} ${R[k]}` : R[k]}</span>` : "").join("")}</div>
      <p class="cap">Its role in each match: locker (a quarter or more of driver control at the far Toggles), guard (30% at its own), raider (mostly on the far side), scorer (the rest).</p>
      <dl class="fight-facts">
        <div><dt>Where it ends the match</dt><dd>${ends.map(([k, v]) => `${END_N[k]} ${v}`).join(" · ") || "not seen"}</dd></div>
        ${aN ? `<div><dt>Its own Toggles in autonomous</dt><dd>set in its colour ${a.set || 0} of ${aN}</dd></div>` : ""}
        ${ownN ? `<div><dt>Its own Toggles at the buzzer</dt><dd>kept ${own.ours || 0}, lost ${own.theirs || 0}${own.neutral ? `, neutral ${own.neutral}` : ""}</dd></div>` : ""}
        ${F.readable_trips >= 3 ? `<div><dt>Trips that took the Toggle</dt><dd>${F.took} of ${F.readable_trips}${F.took ? `, ${F.held} still its colour at the buzzer` : ""} <span class="role">(league: about ${LG.tripIn ? `1 in ${LG.tripIn}` : "1 in 4"}, and ${LG.holdWord} of those hold)</span></dd></div>` : ""}
        ${F.lost_during >= 2 ? `<div><dt>When one of its Toggles was taken</dt><dd>its alliance took it back ${F.retook} of ${F.lost_during} times${F.retake_s != null ? `, usually within ${Math.round(F.retake_s)} s` : ""} <span class="role">(league: about half)</span></dd></div>` : ""}
        ${farN ? `<div><dt>The other alliance's Toggles at the buzzer</dt><dd>taken ${far.ours || 0} of ${farN}</dd></div>` : ""}
      </dl>
      ${ownN + farN ? `<p class="cap">Toggle colours come from the walls the camera reads reliably, so some matches have none.</p>` : ""}</div>
    <div>${fightField(F)}<p class="cap">Seen from its own side, bottom left. Gold bars are the other alliance's Toggles; the thicker the path, the more often it goes for that one.</p>
      ${raidTimeline(REP[id].matches)}
      ${tips.length ? `<h5 class="vs-h">Playing against it</h5><ul class="vs-list">${tips.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <a class="more fight-cmp" href="#plan" data-plan-op="${esc(id)}">Plan a match against ${esc(id)}</a></div>
  </section>`;
}
function reportParts(id) {
  const R = REP[id], st = TS[id];
  if (!R) return null;
  const ms = R.matches, S = R.sections, L = sentenceFor(R), n = ms.length;
  const events = [...new Set(ms.map((m) => evName(m.event)))];
  const many = events.length > 1;
  const avg = (f) => repAvg(R, f);
  const RC = ["#f2c230", "#4c86ff", "#5fd08a", "#c792ea", "#ff9e57", "#ef3b45"];
  const A = S.auton, SC = S.scoring || {}, RB = S.robot || {}, RK = S.ranks || {};
  const byId = Object.fromEntries(ms.map((m) => [m.id, m]));
  const mLabel = (m) => many ? `${m.match} · ${shortEv(evName(m.event))}` : m.match;
  const cov = coverage(id);
  const routeOf = (m) => A ? A.routes.findIndex((r) => r.members.includes(m.id)) : -1;
  const score = (m) => { const o = OFF.matches[m.id]; if (!o || o.rs == null) return ""; const my = m.alliance === "red" ? o.rs : o.bs, th = m.alliance === "red" ? o.bs : o.rs; return `<span class="sc ${my > th ? "won" : my < th ? "lost" : ""}">${my > th ? "Won" : my < th ? "Lost" : "Tied"} ${my}–${th}</span>`; };
  // the matches this report is built from, grouped by event, each with its own numbers and moments to jump to
  let evPrev = null;
  const cards = [...ms].sort((a, b) => evDate(a.event).localeCompare(evDate(b.event)) || a.event.localeCompare(b.event) || rank(a.match) - rank(b.match)).map((m) => {
    const ri = routeOf(m), head = evName(m.event) !== evPrev ? `<li class="ml-ev">${esc(evPrev = evName(m.event))}</li>` : "";
    return `${head}<li class="mc"><div class="mc-top"><b>${esc(m.match)}</b>${score(m)}</div>
      <div class="mc-al"><span class="side-${m.alliance[0]}">${m.alliance === "red" ? "Red" : "Blue"}</span>${m.partner ? ` with ${tlink(m.partner)}` : ""}</div>
      <div class="mc-n">${ri >= 0 ? `<span class="rt"><i style="background:${RC[ri % 6]}"></i>Route ${A.routes[ri].label}</span>` : ""}<span>${pct(m.other_side)} on the other side</span><span>${Math.round(m.ft)} ft driven</span></div>
      <div class="watches">${watchBtn(m, -1, "Auton")}${watchBtn(m, m.driver_at, "Driver control")}${m.defence_len >= 4 ? watchBtn(m, m.defence_t, "Crossing over") : ""}${m.toggle_first.opp != null ? watchBtn(m, m.toggle_first.opp, "Their Toggle") : ""}</div></li>`;
  }).join("");
  const autonHtml = A ? A.routes.map((r, i) => `<div class="variant">
      <div class="v-head"><i style="background:${RC[i % 6]}"></i><b>Route ${r.label}</b><span>${r.count === 1 ? "run once" : `run in ${r.count} of ${A.seen}`}</span></div>
      <ol class="steps"><li>Starts at ${esc(r.steps.start)}</li>${r.steps.moved_m < 0.6 ? "<li>Barely moves</li>" : r.steps.stops.map(([t, p]) => `<li>Stops at ${esc(p)} <small>${t.toFixed(0)} s</small></li>`).join("") + `<li>Ends at ${esc(r.steps.end)}</li>`}${r.steps.crosses ? "<li>Crosses the Autonomous Line</li>" : ""}</ol>
      <div class="watches">${r.members.map((mid) => byId[mid] ? watchBtn(byId[mid], -1, mLabel(byId[mid])) : "").join("")}</div></div>`).join("") : "";
  // the auton sentence just restates Route A, so say how often instead
  const AS = autonShare(id);
  const autonLead = A ? [A.seen === 1 ? "Seen once." : A.routes[0].count >= 2 ? `Runs Route ${A.routes[0].label} in ${A.routes[0].count} of them.` : "Ran a different autonomous every time."] : [];
  const kinds = SC.by_kind || {}, ktot = Object.values(kinds).reduce((a, v) => a + v, 0) || 1;
  const KN = { own: "Its own Alliance Goals", neutral: "Neutral Goals", center: "Center Goal", opp: "The other alliance's Goals" };
  const cm = SC.carry;
  const rankLine = (k, label, sub) => RK[k] != null ? `<div class="meter"><span class="k">${label}<small>${sub}</small></span>${rankBar(RK[k])}</div>` : "";
  const drive = [
    ["On the other side", S.defence?.other_side ?? avg((m) => m.other_side), "Past the Autonomous Line"],
    ["Up against an opponent there", S.defence?.near_opp_their_side ?? avg((m) => m.near_opp_their_side), "Within a robot's length of one of them"],
    st?.midfield != null ? ["In the Midfield", st.midfield, "Inside the diamond"] : null,
    ["Ends in the Midfield", S.endgame?.midfield ?? avg((m) => (m.midfield_end ? 1 : 0)), "Share of matches, last 10 seconds"],
  ].filter(Boolean);
  return { R, n, A, AS, cov, events, cards, autonLead, kinds, ktot, fight: fightPart(id, S, n),
    basis: `<section class="rep-sec basis-sec"><h4>What this is based on</h4>${cov.html}
      <details class="used"><summary>The ${n} match${n === 1 ? "" : "es"} used${events.length ? `, at ${events.map((e) => esc(shortEv(e))).join(", ")}` : ""}</summary><ul class="ml cards">${cards}</ul></details>
      <p class="cap">Everything below comes from where the robot drove and what it carried in these matches, so it mostly says how ${esc(id)} plays. Scoring is read only where the stream shows the Goals clearly.</p></section>`,
    auton: A ? `<section class="rep-sec rep-grid">
      <div><h4>Autonomous</h4>${fromN(A.seen, "matches where we saw it")}${lead(autonLead)}${AS ? `<div class="meters"><div class="meter"><span class="k">Its alliance wins the autonomous bonus<small>${pct(AS.share)} of its ${AS.n} qualification matches, ties counted as half (official results)</small></span>${rankBar(autonRank(AS.share) ?? 0)}</div></div><p class="cap">The bar and number are the share of teams this season it beats at that.</p>` : ""}<canvas class="heat auton big" width="360" height="360" data-team="${esc(id)}" aria-label="${esc(id)}'s autonomous routes"></canvas>
        <p class="cap">Its own side is at the bottom left. A filled dot is where it starts.${st?.auton_ft ? ` Moves about ${Math.round(st.auton_ft)} ft in the first 15 seconds.` : ""}</p></div>
      <div class="variants">${autonHtml}</div>
    </section>` : "",
    goals: `<section class="rep-sec rep-grid">
      <div><h4>Which Goals it goes to</h4>${fromN(n)}${lead(L.goals.filter((x) => !/colour|yellow|gambler/i.test(x)))}
        <div class="meters">${["own", "neutral", "center", "opp"].map((k) => { const v = (kinds[k] ?? 0) / ktot; return `<div class="meter"><span class="k">${KN[k]}<small>${v >= 0.45 ? "Most of the time" : v >= 0.25 ? "Often" : v >= 0.1 ? "Sometimes" : v > 0.02 ? "Rarely" : "Hardly ever"}</small></span>${bar(v, "", false)}</div>`; }).join("")}</div>
        <p class="cap">From where it parks next to a Goal.</p>
        ${S.scored ? `<h4 class="sub">What it scores</h4><div class="meters"><div class="meter"><span class="k">Scores more than this share of teams we read<small>about ${(S.scored.own + S.scored.yellow).toFixed(1)} Pin halves a match: ${S.scored.own.toFixed(1)} of its colour, ${S.scored.yellow.toFixed(1)} yellow</small></span>${bar(RK.scored ?? 0)}</div></div>
        ${S.scored.when ? `<div class="when" role="img" aria-label="When it scores: ${S.scored.when.map((v, i) => `${WHEN[i]} ${Math.round(v * 100)}%`).join(", ")}">${S.scored.when.map((v, i) => `<span style="flex:${Math.max(v, 0.001)}" class="w${i}"></span>`).join("")}</div>
        <div class="when-k">${S.scored.when.map((v, i) => `<span><i class="w${i}"></i>${WHEN[i]} <b>${Math.round(v * 100)}%</b></span>`).join("")}</div>` : ""}
        ${S.scored.where ? `<p class="sc-where">Where its Pins go: its own Alliance Goals <b>${pct(S.scored.where.own)}</b>, neutral Goals <b>${pct(S.scored.where.neutral)}</b>, the Center Goal <b>${pct(S.scored.where.center)}</b>.</p>` : ""}
        ${(() => { const ws = (S.scored.watch || []).filter((w) => { const x = IDXM.get(w.id); return x && !x.error && x.replay !== false; }); const mm = (c) => `${Math.floor(c / 60)}:${String(c % 60).padStart(2, "0")}`;
          return ws.length ? `<div class="sc-watch"><span>Watch it score</span>${ws.map((w) => `<button type="button" class="rt-jump" data-replay="${esc(w.id)}" data-t="${w.t}"><b>${esc(w.match || "Match")}</b> ${mm(w.clock)}, about ${Math.round(w.halves)} ${Math.round(w.halves) === 1 ? "half" : "halves"}</button>`).join("")}</div>` : ""; })()}
        <p class="cap">From ${S.scored.n} matches: every time a Goal's stack grew, the robot at that Goal gets the credit (spot checks against the footage: close to 9 in 10 went to the right robot). Counts are the halves the camera can see, so they run low; compare teams with each other, not with the scoreboard. The strip shows when in the match it added them; autonomous runs low, because robots at a Goal block the camera's view of it while they score.</p>` : `<p class="cap">What it scores is only read where the stream shows the Goals clearly.</p>`}</div>
      <div><h4>What it carries</h4>${lead(L.goals.filter((x) => /colour|yellow|gambler/i.test(x) && !/Pin halves on Goals/.test(x)))}${cm ? `<div class="colours"><span class="c-own" style="flex:${cm.own}"></span><span class="c-yel" style="flex:${cm.yellow}"></span><span class="c-oth" style="flex:${cm.other}"></span></div>
        <div class="meters"><div class="meter"><span class="k">Its own colour</span>${bar(cm.own, "own")}</div><div class="meter"><span class="k">Yellow</span>${bar(cm.yellow, "yel")}</div><div class="meter"><span class="k">The other alliance's colour</span>${bar(cm.other, "oth")}</div></div>
        <p class="cap">A rough read of the colour on and around the robot. Plates and flags still count a little.</p>` : `<p class="cap">Not enough clear views of the robot yet.</p>`}</div>
    </section>`,
    driver: `<section class="rep-sec rep-grid">
      <div><h4>Driver control</h4>${fromN(n)}${lead(L.driver)}<div class="meters">${drive.map(([k, v, d]) => `<div class="meter"><span class="k">${k}<small>${d}</small></span>${bar(v)}</div>`).join("")}</div></div>
      <div>${st && st.heat ? `<canvas class="heat big" width="360" height="360" data-team="${esc(id)}" aria-label="Where ${esc(id)} drives"></canvas><p class="cap">Where it drives during driver control, with its own side at the bottom left.</p>` : ""}</div>
    </section>`,
    robot: `<section class="rep-sec"><h4>The robot</h4>${fromN(n)}${lead(L.robot)}<div class="meters two">
      ${rankLine("top_fps", "Top speed", "Faster than this share of robots we tracked")}
      ${S.scored ? "" : rankLine("visits", "Busy at the Goals", "Busier than this share of robots we tracked")}
      ${rankLine("cycle", "Quick between Goals", "Quicker than this share of robots we tracked")}
      ${RB.moving != null ? `<div class="meter"><span class="k">Time spent moving<small>Share of driver control</small></span>${bar(RB.moving)}</div>` : ""}</div>
      ${RB.ft ? `<p class="cap">Drives about ${Math.round(RB.ft)} ft a match.</p>` : ""}</section>` };
}
const WHEN = ["Autonomous", "First 45 s of driver", "Next 30 s", "Last 30 s"];
function showReport(id) {
  if (!withMatches([id], $("#result"), `report ${id}`, () => showReport(id), [id])) return;
  addRecent(id);
  if (alt("team")?.report) return alt("team").report(id);
  const P = reportParts(id), out = $("#result");
  if (!P) { out.innerHTML = `<div class="empty"><p><b>No scouting report for ${esc(id)} yet.</b> A report needs at least one match where we can tell which robot is ${esc(id)}.</p><a class="btn ghost" href="#team-${esc(id)}">Back to ${esc(id)}</a></div>`; return; }
  out.innerHTML = `<div class="report">
    <a class="back" href="#team-${esc(id)}">Back to ${esc(id)}</a>
    <div class="rep-head"><span class="kicker">Scouting report</span><h3 class="tname disp">${esc(id)}</h3>${OFF.teams[id]?.name ? `<p class="rep-sub">${esc(OFF.teams[id].name)}</p>` : ""}</div>
    ${P.basis}
    ${P.auton}
    ${P.goals}
    ${P.driver}
    ${P.fight}
    ${P.robot}
  </div>`;
}
function drawRoutes(c, R) {
  const g = c.getContext("2d"), W = c.width;
  g.fillStyle = "#1c1a17"; g.fillRect(0, 0, W, W);
  const P = fieldLines(g, W);
  const col = ["#f2c230", "#ef3b45", "#4c86ff", "#5fd08a", "#c792ea", "#ff9e57"];
  const col2 = ["#f2c230", "#4c86ff", "#5fd08a", "#c792ea", "#ff9e57", "#ef3b45"], routes = R.sections.auton?.routes || [];
  R.matches.filter((m) => m.route).forEach((m) => {
    const i = Math.max(0, routes.findIndex((r) => r.members.includes(m.id)));
    g.strokeStyle = col2[i % 6]; g.lineWidth = m.id === routes[i]?.typical ? 4 : 2; g.lineJoin = "round"; g.globalAlpha = m.id === routes[i]?.typical ? 0.95 : 0.55;
    g.beginPath(); m.route.forEach(([x, y], j) => { const [u, v] = P(x, y); j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke();
    const [u0, v0] = P(...m.route[0]); g.fillStyle = col2[i % 6]; g.beginPath(); g.arc(u0, v0, 5, 0, 7); g.fill();
  });
  g.globalAlpha = 1;
}

/* the Teams page before a search: teams you looked at, and the teams at your next event */
const recent = () => { try { return JSON.parse(localStorage.getItem("vv-recent") || "[]"); } catch { return []; } };
const addRecent = (id) => { try { localStorage.setItem("vv-recent", JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 8))); } catch {} };
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-set-me]")) { const f = document.querySelector(".th-me-form"); if (f) { f.hidden = false; f.querySelector("input").focus(); } return; }
  if (e.target.closest("[data-save-me]")) { const v = document.getElementById("th-me-in")?.value.trim().toUpperCase(); if (!v) return;
    try { localStorage.setItem("vv-me", v); } catch {} location.reload(); }   // the next event and every record depend on it, so start fresh
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "th-me-in") document.querySelector("[data-save-me]")?.click(); });
function teamsHome() {
  const out = $("#result"); if (!out) return;
  let me = "2360A"; try { me = localStorage.getItem("vv-me") || me; } catch {}
  const R = recent();
  const ev = cornfield ? OFF.events[cornfield[0]] : null;
  const list = ev ? ev.teams.filter((t) => t.n !== me).sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1)).slice(0, 12) : [];
  const row = (t) => { const r = REP[t.n], tag = r ? (r.tags[0] || "Scouted") : null;
    return `<a class="th-row" href="#team-${esc(t.n)}"><b>${esc(t.n)}</b><small>${esc(t.name || "")}${cornfield && (STARS[cornfield[0]] || []).includes(t.n) ? ` · <span class="pk-hasnote">on your shortlist</span>` : ""}${NOTES[t.n] ? ` · <span class="pk-hasnote">your note</span>` : ""}</small><span class="th-rt">${t.rating != null ? Math.round(t.rating) : "–"}</span>${tag ? `<span class="tag">${esc(tag)}</span>` : `<span class="th-none">Not on video yet</span>`}</a>`; };
  const meLine = `<p class="th-me"><span>Records and fits on this site are shown for <b>${esc(me)}</b>.</span> <button type="button" class="chipbtn" data-set-me>Not your team?</button><span class="th-me-form" hidden><label class="vh" for="th-me-in">Your team</label><input id="th-me-in" placeholder="Your team, like 2360A" spellcheck="false"><button type="button" class="chipbtn" data-save-me>Save</button></span></p>`;
  out.innerHTML = meLine + (R.length ? `<div class="picks th-recent"><span>You looked at</span>${R.map((n) => `<a href="#team-${esc(n)}">${esc(n)}</a>`).join("")}</div>` : "")
    + (list.length ? `<div class="th-next"><div class="th-head"><h3 class="disp">At ${esc(ev.short.replace(/ \(Fall 2026\)$/, ""))}</h3><span>${esc(evDay(ev.date))} · the ${list.length} highest-rated of ${ev.teams.length} teams${ev.teams.some((t) => t.n === me) ? ` (${esc(me)} is entered too)` : ""}. The number is each team's season rating.</span><a class="more" href="#event-${esc(cornfield[0])}-${esc(me)}">All of them in Event prep</a></div>
      <div class="th-grid"><div class="th-cols" aria-hidden="true"><span>Team</span><span>Rating</span><span>How it plays</span></div>${list.map(row).join("")}</div></div>` : "");
}
function showTeam(id) {
  if (!withMatches([id], $("#result"), `team ${id}`, () => showTeam(id), [id])) return;
  addRecent(id);
  if (alt("team")?.team) return alt("team").team(id);
  const t = T.get(id), out = $("#result");
  if (!t && !OFF.teams[id] && !TS[id]) {
    const near = [...T.keys()].filter((k) => k.startsWith(id.replace(/[A-Z]+$/, ""))).slice(0, 8);
    out.innerHTML = `<div class="empty"><p><b>No Override video names ${esc(id)} yet.</b> A team shows up once a match, reveal or skills video title includes its number.</p>${near.length ? `<div class="picks"><span>Same club</span>${near.map((k) => `<a href="#team-${k}">${k}</a>`).join("")}</div>` : ""}</div>`;
    return;
  }
  const cov = coverage(id), other = (t?.vids || []).filter((v) => v.k !== "match");
  const pc = new Map();
  for (const r of cov.rows) { const mine = r.red?.includes(id) ? r.red : r.blue?.includes(id) ? r.blue : []; for (const p of mine) if (p !== id) pc.set(p, (pc.get(p) || 0) + 1); }
  const partners = [...pc].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
  out.innerHTML = `<h3 class="tname disp">${esc(id)}</h3>
    ${partners.length ? `<div class="tstats"><span>Partnered with ${partners.map((p) => tlink(p)).join(", ")}</span></div>` : ""}
    ${officialBlock(id)}
    ${noteBox(id)}
    ${scoutBlock(id)}
    <section class="tm-matches"><div class="scout-head"><b>Matches on video</b></div>${cov.html}
    ${cov.rows.length ? matchList(id, cov.rows) : `<p class="scout-note">No Override video of ${esc(id)} yet.</p>`}</section>
    ${other.length ? `<div class="scout-head" style="margin-top:34px"><b>Other videos</b></div><div class="vids">${other.map((v) => `<a class="vid" href="${v.u || yt(v.id)}"><span class="th">${thumb(v.id)}</span>${esc(v.t)}<br><small>${esc(v.c)}</small></a>`).join("")}</div>` : ""}`;
}
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-plan-op]"); if (c) { e.preventDefault(); planWith({ op1: c.dataset.planOp }); }
  const b = e.target.closest("[data-replay]"); if (!b) return;
  if (document.body.dataset.view !== "home" && location.hash !== "#replay") history.pushState(null, "", "#replay");   // Back returns to where you were
  setView("home");
  toStage();
  loadReplay(b.dataset.replay, true, b.dataset.t != null ? +b.dataset.t : null, b.dataset.mode || null);
});
// phones: the broadcast corner is small; tap it to see it bigger, tap again to shrink it
document.querySelector(".rp-pip")?.addEventListener("click", (e) => { if (matchMedia("(max-width: 640px)").matches) e.currentTarget.classList.toggle("big"); });
const drawNew = () => { document.querySelectorAll("canvas.heat:not([data-drawn])").forEach((c) => { c.dataset.drawn = 1; drawHeat(c, TS[c.dataset.team]); }); document.querySelectorAll("canvas.plan:not([data-drawn])").forEach((c) => { c.dataset.drawn = 1; drawPlan(c); }); };
for (const el of [document.getElementById("result"), document.getElementById("prep-out")]) new MutationObserver(drawNew).observe(el, { childList: true, subtree: true });
const q = $("#q"), sugg = $("#sugg");
let list = [], cur = 0;
q.addEventListener("input", () => {
  const s = q.value.trim().toUpperCase();
  const ids = new Set([...T.keys(), ...Object.keys(OFF.teams || {})]);
  const nm = (id) => OFF.teams?.[id]?.name || "";
  list = s ? [...ids].map((id) => ({ id, by: id.startsWith(s) ? 2 : s.length >= 3 && nm(id).toUpperCase().includes(s) ? 1 : 0, v: T.get(id)?.vids.length || 0 }))
    .filter((x) => x.by).sort((a, b) => b.by - a.by || b.v - a.v || a.id.localeCompare(b.id, undefined, { numeric: true })).slice(0, 6) : [];
  cur = 0;
  sugg.innerHTML = list.map((t, i) => `<a href="#team-${t.id}" class="${i ? "" : "cur"}"><b>${t.id}</b><span class="mute">${esc(nm(t.id))}${nm(t.id) ? " · " : ""}${t.v ? `${t.v} video${t.v === 1 ? "" : "s"}` : "no video yet"}</span></a>`).join("");
  sugg.classList.toggle("open", list.length > 0);
});
q.addEventListener("keydown", (e) => {
  if (!list.length || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
  e.preventDefault(); cur = (cur + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length;
  [...sugg.children].forEach((a, i) => a.classList.toggle("cur", i === cur));
});
q.addEventListener("blur", () => setTimeout(() => sugg.classList.remove("open"), 150));
$("#find").addEventListener("submit", (e) => {
  e.preventDefault();
  // "499R vs 355V" (or "499R, 355V") opens the side-by-side compare
  const many = q.value.trim().toUpperCase().split(/\s*(?:,|\bVS\.?\b|\bAND\b|&)\s*|\s+/).filter((x) => /^\d{1,5}[A-Z]?$/.test(x));
  if (many.length >= 2) { location.hash = "compare-" + many.slice(0, 4).join("-"); return; }
  const s = q.value.trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return q.focus();
  location.hash = "team-" + (T.has(s) || OFF.teams?.[s] || !list[cur] ? s : list[cur].id);
});
/* scroll a section into view and keep it there while content above it is still loading,
   unless the reader starts scrolling on their own */
let landTimer = null;
function land(el) {
  const sec = el.closest("section.sec, header.hero");
  if (sec) setView(sec.id === "replay" || sec.classList.contains("hero") ? "home" : sec.id === "teams" ? "teams" : sec.id);
  if (el === sec) { window.scrollTo(0, 0); return; }     // a whole page: start at its top
  el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  clearInterval(landTimer);
  let left = 12; const stop = () => { clearInterval(landTimer); ["wheel", "touchstart", "keydown"].forEach((k) => removeEventListener(k, stop)); };
  ["wheel", "touchstart", "keydown"].forEach((k) => addEventListener(k, stop, { passive: true, once: true }));
  landTimer = setInterval(() => {
    const top = el.getBoundingClientRect().top, want = parseFloat(getComputedStyle(el).scrollMarginTop) || 72;
    if (Math.abs(top - want) > 40) el.scrollIntoView({ behavior: "auto" });
    if (--left <= 0) stop();
  }, 250);
}
/* ---------- what to score where: which Pin halves to show in each Goal, from how likely you are to own each Toggle at the buzzer ---------- */
// A visible yellow half is worth +10 to whoever owns its Toggle at the buzzer and -10 to you if they do; your colour's half is a sure 5.
// Each Cup in a stack hides one Pin half under its gray side, so every Cup is a choice of which half to give up.
function riskBand(trips) { const R = (STRAT.risk || []).filter((b) => b.kept != null); return R.find((b) => trips >= b.from && trips < b.to) || null; }
function yellowValue(b, guard) {
  if (!b) return null;
  const G = STRAT.guard || {}, gf = G.guarded_threat && G.open_threat?.lost ? G.guarded_threat.lost / G.open_threat.lost : 0.55;
  const lost = guard ? b.lost * gf : b.lost, kept = b.kept + (b.lost - lost);
  return 10 * (kept - lost);
}
function midfieldOdds(op, ourParks) {   // chance you end with more / fewer robots in the Midfield than them
  const rate = op.map((n) => { const F = REP[n]?.sections?.fight; return F && F.n >= 3 ? (F.ends?.mid || 0) / F.n : 0.15; });
  const theirs = [(1 - rate[0]) * (1 - rate[1]), rate[0] * (1 - rate[1]) + rate[1] * (1 - rate[0]), rate[0] * rate[1]];
  const ours = ourParks;   // [P(0), P(1), P(2)] of yours there
  let more = 0, fewer = 0;
  ours.forEach((pu, u) => theirs.forEach((pt, t) => { if (u > t) more += pu * pt; else if (u < t) fewer += pu * pt; }));
  return { more, fewer, rate };
}
// which of your Toggles these opponents come for most ("left" / "bottom"), or null when it's about even
function hotSide(op) {
  const thr = { bottom: 0, left: 0 };
  for (const n of op) { const F = REP[n]?.sections?.fight, T = F?.target || {}, tot = (T.far_top || 0) + (T.far_right || 0); if (F && tot) { thr.bottom += F.trips * T.far_top / tot; thr.left += F.trips * T.far_right / tot; } }
  const hot = thr.bottom + thr.left > 0.5 ? (thr.left > thr.bottom * 1.4 ? "left" : thr.bottom > thr.left * 1.4 ? "bottom" : null) : null;
  return { hot, cold: hot === "left" ? "bottom" : hot === "bottom" ? "left" : null };
}
function scorePlan(me, partner, op) {
  const S = (n) => REP[n]?.sections || {};
  const known = op.every((n) => S(n).fight?.n >= 3), trips = op.reduce((a, n) => a + (S(n).fight?.trips || 0), 0);
  const b = known ? riskBand(trips) : null;
  if (!b) return "";
  const vOpen = yellowValue(b, false), vGuard = yellowValue(b, true);
  const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const { hot, cold } = hotSide(op);
  const showYellow = vOpen >= 6 ? "yes" : vGuard >= 6 ? "guard" : "no";
  const decision = showYellow === "yes" ? `<b>Show yellow</b> in your own quadrants: each yellow half is worth about ${r1(vOpen)} against these two, more than your colour's 5.`
    : showYellow === "guard" ? `<b>Show your colour unless you'll guard.</b> A yellow half in your quadrants is worth about ${r1(vOpen)} against these two, ${vOpen >= 5 ? "barely more than your colour's sure 5, and it can swing to −10" : "less than your colour's sure 5"}. With a robot near the Toggle when they come it rises to about ${r1(vGuard)}, so show yellow only in a quadrant you'll guard${cold ? `. They mostly come for your ${hot} Toggle: yellow is safest in your ${cold} quadrant, and in your ${hot} one only if a robot will stay near that Toggle at the end` : ""}.`
    : `<b>Show your colour.</b> These two make ${trips.toFixed(1)} trips a match to the other alliance's Toggles between them; against pairs like that, alliances kept their own Toggle ${pct(b.kept)} of the time and lost it ${pct(b.lost)}. That makes a yellow half in your quadrants worth about ${r1(vOpen)} (about ${r1(vGuard)} even with a guard), ${vGuard >= 5 ? "not enough above your colour's sure 5 to risk the −10" : "less than your colour's sure 5"}.`;
  PB.show = showYellow === "yes" ? "Show yellow in your own quadrants." : showYellow === "guard" ? `Show your colour, except yellow in a quadrant you'll guard${cold ? ` (safest: your ${cold} one)` : ""}.` : "Show your colour in your own quadrants; hide yellow under the Cups.";
  const cup = showYellow === "no" ? "Put the yellow half of each Pin where the next Cup's gray side covers it, so your colour stays showing. Leave yellow/yellow Pins out of your quadrants."
    : showYellow === "guard" ? `In the quadrant you guard, hide your colour's half under the gray side and keep yellow showing; yellow/yellow Pins go there too. Everywhere else, hide yellow.`
    : "Hide your colour's half under each Cup's gray side and keep yellow showing; this is where yellow/yellow Pins pay best.";
  // Center Goal: owned by whoever has more robots in the Midfield at the buzzer
  const mo = midfieldOdds(op, [0.02, 0.18, 0.8]), vCenter = 10 * (mo.more - mo.fewer);
  const center = vCenter >= 6 ? `Worth loading with yellow if both your robots will end in the Midfield: you'd likely win the count (these two parked ${op.map((n, i) => `${esc(n)} ${pct(mo.rate[i])}`).join(", ")} of the time), so a yellow half there is worth about ${r1(vCenter)}.`
    : `Show your colour: these two park often enough (${op.map((n, i) => `${esc(n)} ${pct(mo.rate[i])}`).join(", ")}) that a yellow half there is only worth about ${r1(vCenter)} even with both your robots parked.`;
  return `<div class="gp-card sp"><h4>What to score where</h4>
    <p class="sp-lead">Every visible Pin half scores: your colour's half is a sure 5, a yellow half is +10 if you own that Toggle at the buzzer and −10 if they do. A Cup between two Pins hides one of their halves under its gray side, so every Cup is a choice of which half to give up.</p>
    <dl class="sp-rows">
      <div><dt>Your two quadrants<small>Alliance Goals and the neutral Goals beside them</small></dt><dd>${decision}<span class="sp-how">${cup}</span></dd></div>
      <div><dt>Center Goal<small>yellow goes to whoever has more robots in the Midfield</small></dt><dd>${center}<span class="sp-how">No placing on it in the last 10 seconds, so load it before then.</span></dd></div>
      <div><dt>Their quadrants</dt><dd><b>Your colour only.</b> A yellow half there scores for them unless you take that Toggle and keep it, which happened on about 1 trip in ${STRAT.trip_success?.took ? Math.round(STRAT.trip_success.trips / Math.max(1, STRAT.trip_success.held)) : 7}. Hide yellow under the gray side.</dd></div>
      <div><dt>Neutral Goals</dt><dd>Either alliance can add to them, so the other side can cover your top half with a gray-down Cup. Put your best halves in your Alliance Goals, which they can't touch, and cover their exposed halves on neutral Goals when you can.</dd></div>
    </dl></div>`;
}
/* ---------- The calls: when their Toggles are worth a trip, read from what they leave on their own Goals ---------- */
// A Toggle you take and keep turns every yellow half in that quadrant from +10 for them into +10 for you: 20 points of margin each.
// Steals in the last minute at local events stuck about 1 time in 6, and a trip costs roughly 20 seconds of scoring.
const FT = 3.281;
let PB = {};   // short versions of each call, collected while the plan's cards are built, for the plan-on-one-card at the top
function holdRate() {
  const L = STRAT.trip_success?.by_level?.local || [], last = L.slice(1);
  const t = last.reduce((a, b) => a + b.trips, 0), h = last.reduce((a, b) => a + b.held, 0);
  return t >= 30 ? h / t : 0.15;
}
function teamScore(n) {   // this team's alliance's usual score, from this season's results
  const xs = [];
  for (const m of Object.values(OFF.matches || {})) { if (m.rs == null) continue; if (m.red?.includes(n)) xs.push(m.rs); else if (m.blue?.includes(n)) xs.push(m.bs); }
  if (xs.length < 4) return 52;
  xs.sort((a, b) => a - b); return xs[xs.length >> 1];
}
function stakeOf(op, side) {   // yellow halves usually left in their own quadrant on that side: their Alliance Goal and the neutral Goal beside it
  const G = op.map((n) => REP[n]?.sections?.goals).filter(Boolean);
  if (!G.length) return null;
  const avg = (k) => G.reduce((a, g) => a + g[k], 0) / G.length;
  return { own: avg(side), all: avg(side + "_stake"), yellow: G.reduce((a, g) => a + g.yellow_matches, 0), n: G.reduce((a, g) => a + g.n, 0), teams: G.length };
}
function autonRow(me, partner, op) {
  // the 12-point autonomous bonus, from official results: how often each team's alliances won it
  const sh = (n) => autonShare(n);
  const all = [me, partner, ...op].map((n) => [n, sh(n)]);
  if (all.some(([, x]) => !x)) return "";
  const us = (all[0][1].share + all[1][1].share) / 2, them = (all[2][1].share + all[3][1].share) / 2;
  const each = all.map(([n, x]) => `${esc(n)} ${pct(x.share)}`).join(", ");
  PB.auton = us - them >= 0.15 ? `Run your best routine: your alliance wins the bonus more often (${pct(us)} to ${pct(them)}).`
    : them - us >= 0.15 ? `Play it safe and set both your Toggles: they win the bonus more often (${pct(them)} to ${pct(us)}).` : `About even on the bonus (${pct(us)} to ${pct(them)}): run the routine that runs cleanest.`;
  // named, not "you": a plan link sent to the partner team reads right for them too
  { const c = autonClash(me, partner, true); if (c && /likely collision|same spot|start at/.test(c)) PB.auton = PB.auton.replace(/^([^:]+):/, (m, h) => `${h}, but not both usual autons:`); if (c && !/don't overlap/.test(c)) PB.auton += ` ${c.replace(/^Both autons start/, `${me} and ${partner} both start`).replace(/^Both autons go/, `${me} and ${partner} both go`).replace(/^Both autons (come|pass)/, `${me}'s and ${partner}'s usual autons $1`).replace(/your own /g, "your alliance's ").replace(/\byour (?!alliance)/g, "your alliance's ").replace("Check they don't collide", "Check they won't collide")}`; }
  const say = us - them >= 0.15 ? "Your autons win the bonus more often. Run your best routine and don't take risks for it."
    : them - us >= 0.15 ? "Their autons win the bonus more often. Don't chase it: a safe routine that sets both your Toggles is worth more than a risky one that loses the bonus anyway."
    : "About even on the bonus, so it comes down to which autons run clean on the day.";
  return `<div><dt>Autonomous bonus<small>12 points, official results</small></dt><dd>${say} Share of qualification matches each team's alliance won it: ${each}.</dd></div>`;
}
function whoScores(op) {
  // which opponent carries their scoring, and where it puts its Pins
  const sc = op.map((n) => ({ n, s: REP[n]?.sections?.scored })).filter((x) => x.s && x.s.n >= 3);
  if (sc.length < 2) return "";
  const tot = sc[0].s.pts + sc[1].s.pts; if (tot <= 0) return "";
  const [a, b] = sc[0].s.pts >= sc[1].s.pts ? sc : [sc[1], sc[0]];
  const share = a.s.pts / tot;
  const W = a.s.where, place = W ? (W.own >= 0.5 ? "mostly on its own Alliance Goals" : W.neutral >= 0.5 ? "mostly on the neutral Goals" : W.center >= 0.35 ? "a lot of it on the Center Goal" : "spread across its Alliance Goals and the neutral Goals") : "";
  if (share >= 0.62) PB.who = `Get in ${esc(a.n)}'s way: it does most of their scoring (about ${Math.round(a.s.pts)} of ${Math.round(tot)} Pin points).`;
  const say = share >= 0.62 ? `<b>${esc(a.n)} does most of their scoring</b>: about ${Math.round(a.s.pts)} of their ${Math.round(tot)} Pin points a match${place ? `, ${place}` : ""}. Getting in ${esc(a.n)}'s way costs them more than getting in ${esc(b.n)}'s.`
    : `They share the scoring: ${esc(a.n)} about ${Math.round(a.s.pts)} Pin points a match, ${esc(b.n)} about ${Math.round(b.s.pts)}. Slowing down either one costs them about the same.`;
  return `<div><dt>Who scores for them<small>Pins, from video</small></dt><dd>${say}</dd></div>`;
}
function race(me, partner, op) {
  // Pins scored, as credited from video: which alliance usually adds more to the Goals
  const pts = (ns) => { const xs = ns.map((n) => REP[n]?.sections?.scored?.pts).filter((x) => x != null); return xs.length === ns.length ? xs.reduce((a, b) => a + b, 0) : null; };
  const us = pts([me, partner]), them = pts(op);
  if (us == null || them == null) return "";
  const d = us - them, od = planOdds(me, partner, op);
  const clash = od && ((d <= -10 && od.win >= 0.55) || (d >= 10 && od.win <= 0.45));
  const say = clash ? (d < 0 ? `They put more Pins up (about ${Math.round(them)} points a match to your ${Math.round(us)}), yet season ratings still favour you. Either you win your points somewhere else (Toggles, the Midfield, autonomous) or the video misses some of your stacking; either way, don't try to out-stack them, play the Toggles.`
      : `You put more Pins up (about ${Math.round(us)} points a match to their ${Math.round(them)}), yet season ratings favour them. Either they make it up somewhere else (Toggles, the Midfield, autonomous) or the video misses some of their stacking; either way, keep scoring and protect your Toggles.`)
    : Math.abs(d) < 5 ? "About even on Pins, so the Toggles and the Midfield decide it." : d > 0 ? "You usually out-score them on Pins. Keep scoring, protect your Toggles, and only go for theirs when the count says so." : "They usually out-score you on Pins. Their Toggles and the Midfield are where you make it up.";
  return `<div><dt>Scoring race<small>Pins only, from video</small></dt><dd>${say}${clash ? "" : ` Your pair adds about ${Math.round(us)} points of Pins a match, theirs about ${Math.round(them)}.`}<span class="sp-how">Credited stack growth on video, with yellow counted as owned. Each kind of stream misses some Pins (hidden inside Goals and behind other stacks), so counts are scaled up by how far that stream's readings fell short of official scores. Use the gap more than the totals.</span></dd></div>`;
}
function callSheet(me, partner, op) {
  const S = (n) => REP[n]?.sections || {};
  const p = holdRate(), tripS = 20, cost = tripS * teamScore(me) / 2 / 120;
  const need = Math.max(1, Math.ceil(cost / (p * 20)));
  const oneIn = Math.round(1 / p);
  const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "");
  // how they defend their own Toggles
  const F = op.map((n) => S(n).fight).filter((f) => f && f.n >= 3);
  const guards = F.some((f) => (f.roles?.guard || 0) * 2 >= f.n);
  const lost = F.reduce((a, f) => a + (f.lost_during || 0), 0), back = F.reduce((a, f) => a + (f.retook || 0), 0);
  const fast = F.map((f) => f.retake_s).filter((x) => x != null);
  const retakes = lost >= 3 ? back / lost : null;
  const RL = STRAT.retakes_level?.local || [];
  const when = retakes != null && retakes >= 0.5 ? `They take lost Toggles back (${back} of ${lost}${fast.length ? `, often within ${Math.round(Math.min(...fast))} s` : ""}), so get there in the last 25 seconds, when a taken Toggle came back only ${pct(RL[2]?.back ?? 0.06)} of the time here.`
    : retakes != null && retakes <= 0.34 ? (lost >= 6 ? `They rarely take a lost Toggle back (${back} of ${lost}), so you can go as early as 0:45 and get back to scoring.` : `They took a lost Toggle back ${back} of the ${lost} times we saw. That's only a few, but it points to going as early as 0:45 and getting back to scoring.`)
    : `Decide at 0:45 and be on it by 0:30. Earlier than that, taken Toggles came back ${pct(RL[0]?.back ?? 0.57)} of the time here; in the last 20 seconds only ${pct(RL[2]?.back ?? 0.06)}.`;
  // the one-line plan only leans on their habit once there's enough of it to go on
  PB.when = lost < 6 ? "mid" : retakes >= 0.5 ? "late" : retakes <= 0.34 ? "early" : "mid";
  // when they put Pins on: if they stack late, a quadrant keeps growing after the 0:45 count
  const W = op.map((n) => S(n).scored).filter((x) => x?.when && x.n >= 3);
  const wTot = W.reduce((a, x) => a + x.own + x.yellow, 0);
  const wLate = wTot > 0 ? W.reduce((a, x) => a + (x.own + x.yellow) * x.when[3], 0) / wTot : null;
  const lateLine = wLate == null ? "" : wLate >= 0.28 ? ` They keep stacking late: about ${pct(wLate)} of the Pins we saw them add came in the last 30 seconds, so a quadrant usually grows after you count. On a close call, lean toward going.`
    : wLate <= 0.12 ? ` They do most of their stacking early (only ${pct(wLate)} of their Pins in the last 30 seconds), so what you count at 0:45 is close to what they'll finish with.` : "";
  const row = (side, label) => {
    const st = stakeOf(op, side);
    if (!st) return `<div><dt>${label}</dt><dd>We haven't seen these two in a match where the stream shows their Goals clearly. Use the count at 0:45 below.</dd></div>`;
    const ev = p * 20 * st.all - cost;
    (PB.tog = PB.tog || []).push({ side, n: st.n, lvl: st.n < 3 ? -1 : st.all >= need + 1 ? 3 : st.all >= need ? 2 : st.all >= need - 1 ? 1 : 0, halves: st.all, label: side === "left" ? "their right Toggle as you see it (it decides their own left quadrant)" : "their top Toggle as you see it (it decides their own bottom quadrant)" });
    const verdict = st.all >= need + 1 ? (guards ? `<b>Go if it's open.</b>` : `<b>Go for it.</b>`) : st.all >= need ? `<b>Worth a look.</b>` : st.all >= need - 1 ? `<b>Close call: go if you count ${need} or more at 0:45.</b>` : `<b>Usually not worth the trip.</b>`;
    return `<div><dt>${label}<small>their own ${side} quadrant</small></dt><dd>${verdict} They usually finish with about ${r1(st.all)} ${r1(st.all) == 1 ? "yellow half" : "yellow halves"} there (${r1(st.own)} on their Alliance Goal, the rest on the neutral Goal beside it). Taking that Toggle swings about ${Math.round(20 * st.all)} points; with steals sticking about 1 time in ${oneIn}, a trip is worth about ${ev >= 0 ? "+" : "−"}${r1(Math.abs(ev))} on average.<span class="sp-how">From ${st.n} matches of ${st.teams === 2 ? "these two" : "one of them"} where we could see the Goals at the buzzer; yellow was on their Alliance Goals in ${st.yellow}. These are the halves the camera can see; a few more usually hide inside Goals and Cups.</span></dd></div>`;
  };
  // your own quadrants: what they'd win by taking your Toggles
  const mine = [me, partner].map((n) => S(n).goals).filter(Boolean);
  const trips = op.reduce((a, n) => a + (S(n).fight?.trips || 0), 0), b = op.every((n) => S(n).fight?.n >= 3) ? riskBand(trips) : null;
  const myLine = mine.length ? (() => {
    const side = mine.reduce((a, g) => a + g.left, 0) >= mine.reduce((a, g) => a + g.bottom, 0) ? "left" : "bottom";
    const h = mine.reduce((a, g) => a + g[side + "_stake"], 0) / mine.length;
    const hs = hotSide(op).hot;
    PB.mine = `Watch your ${side} Toggle${hs === side ? ", the one they come for" : ""}: with ${need + 1} or more yellow halves showing there at 0:30, keep a robot near it until 0:05.`;
    { // your own history: if your losses on video keep ending with a Toggle of yours in their colour, say so here
      const L = typeof lossesBlock === "function" ? lossesBlock(me) : null, t = L?.tally, w = L?.wins;
      if (L && L.n >= 3 && t.read >= 3 && w.read >= 3 && t.lost / t.read >= w.lost / w.read + 0.25)
        PB.mine += ` This is where ${esc(me)} has been losing: one of its Toggles ended in their colour in ${t.lost} of its ${t.read} losses on video, against ${w.lost} of ${w.read} wins.`; }
    return `You usually leave about ${r1(h)} yellow halves in your ${side} quadrant${hs === side ? `, and that's the Toggle these two come for most` : hs ? ` (they come for your ${hs} Toggle more)` : ""}${b ? `. Against pairs that make ${trips.toFixed(1)} trips a match, alliances lost their own Toggle ${pct(b.lost)} of the time` : ""}. If you see ${need + 1} or more yellow halves showing there at 0:30, keep a robot near that Toggle until 0:05, then park.`;
  })() : `If you have ${need + 1} or more yellow halves showing in one of your quadrants at 0:30, keep a robot near that Toggle until 0:05, then park.`;
  PB.need = need;
  return `<div class="gp-card sp calls"><h4>The calls</h4>
    <p class="sp-lead">Every yellow half in a quadrant is 20 points of margin to whoever holds its Toggle at the buzzer. A trip to their Toggle costs about ${tripS} seconds of scoring (about ${Math.round(cost)} points for your alliance) and sticks about 1 time in ${oneIn}, so it pays once there are about <b>${need} or more</b> yellow halves in that quadrant.</p>
    <dl class="sp-rows">
      ${row("left", "Their right Toggle")}
      ${row("bottom", "Their top Toggle")}
      ${autonRow(me, partner, op)}
      ${race(me, partner, op)}
      ${whoScores(op)}
      <div><dt>When to go</dt><dd>${when}${lateLine}${guards ? " One of them usually sits by its own Toggles: go for the one it isn't on." : ""}</dd></div>
      <div><dt>Your Toggles</dt><dd>${myLine}</dd></div>
    </dl>
    <div class="calls-check"><b>At 0:45, look up and count</b><ol>
      <li>Yellow halves showing in each of their quadrants (their Alliance Goal and the neutral Goal next to it). ${need} or more: send a robot for that Toggle.</li>
      <li>Where their robots are. If one is sitting on that Toggle, pick the other quadrant or keep scoring.</li>
      <li>Yellow showing in your quadrants. ${need + 1} or more and they've been coming over: one robot stays near that Toggle.</li>
      <li>The score. Behind by less than the yellow in one of their quadrants: that Toggle is your way back.</li>
    </ol></div></div>`;
}
/* ---------- Compare: two to four teams side by side, for a pick decision (#compare-A-B[-C-D]) ---------- */
function compareTeams(ids, me) {
  const out = $("#result"); if (!out) return;
  ids = [...new Set(ids.filter(Boolean))].slice(0, 4);
  if (ids.length < 2) { out.innerHTML = `<p class="scout-note">Pick at least two teams to compare.</p>`; return; }
  const cell = (n, f) => { try { const v = f(n); return v == null || v === "" ? "–" : v; } catch { return "–"; } };
  const S = (n) => REP[n]?.sections || {};
  const own = (n) => { const o = S(n).fight?.own_end || {}, k = (o.ours || 0) + (o.theirs || 0) + (o.neutral || 0); return k ? `${o.ours || 0} of ${k}` : null; };
  const rows = [
    ["Season rating", (n) => OFF.teams?.[n]?.season?.rating != null ? Math.round(OFF.teams[n].season.rating) : null],
    ["Season record", (n) => OFF.teams?.[n]?.season?.record],
    ["Best skills", (n) => OFF.teams?.[n]?.season?.skills],
    ["Matches on video", (n) => REP[n]?.n ?? 0],
    ["Auton with " + me, (n) => n === me ? "–" : pickFit(me, n)?.text],
    ["Most-run auton", (n) => { const r = S(n).auton?.routes?.[0]; return r ? `${r.text} (${r.count} of ${S(n).auton.seen})` : null; }],
    ["Pin points a match, on video", (n) => S(n).scored ? Math.round(S(n).scored.pts) : null],
    ["Top speed, tracked", (n) => S(n).robot?.top_fps ? `${(S(n).robot.top_fps * FT).toFixed(1)} ft/s` : null],
    ["Time between Goals", (n) => S(n).scoring?.cycle_s ? `${S(n).scoring.cycle_s.toFixed(1)} s` : null],
    ["Trips to the other side's Toggles", (n) => togTrips(n)?.toFixed(1)],
    ["Kept its own Toggles at the buzzer (of the times read)", own],
    ["Partnered with " + me, (n) => { const r = partnerRec(me).get(n); return r ? `${r[0]}–${r[1]}` : null; }],
    [me + " against it", (n) => { const r = vsRec(me).get(n); return r ? `${r[0]}–${r[1]}` : null; }],
    ["How its losses went", (n) => { const L = lossesBlock(n); if (!L) return null; return L.tally.read ? `${L.tally.lost} of the ${L.tally.read} losses with Toggles read ended with one of its own in the other colour` : `${L.n} loss${L.n === 1 ? "" : "es"} on video, Toggles not read`; }],
    ["Your note", (n) => NOTES[n] ? esc(NOTES[n]) : null],
  ];
  out.innerHTML = `<h3 class="tname disp" style="font-size:clamp(44px,7vw,84px)">${ids.map(esc).join(" · ")}</h3>
    <p class="scout-note">Side by side for a pick. Video numbers come from the matches on video (counts shown); records are official results.${(() => { const u = ids.filter((n) => !OFF.teams?.[n] && !REP[n]); return u.length ? ` We don't have ${u.map(esc).join(" or ")} in this season's results; check the number.` : ""; })()}</p>
    <p class="tcmp-hint">Swipe the table sideways to see every team.</p><div class="tcmp-wrap"><table class="tcmp"><thead><tr><th></th>${ids.map((n) => `<th><a href="#team-${esc(n)}">${esc(n)}</a><small>${esc(OFF.teams?.[n]?.name || "")}</small></th>`).join("")}</tr></thead>
    <tbody>${rows.map(([k, f]) => `<tr><th>${esc(k)}</th>${ids.map((n) => `<td>${typeof cell(n, f) === "string" && /<|&/.test(String(cell(n, f))) ? cell(n, f) : esc(String(cell(n, f)))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
/* ---------- Played before: every official match where you met these opponents, newest first ---------- */
function metBefore(me, partner, op, skip = null) {
  const opp = new Set(op.filter(Boolean)), rows = [];
  const rp = new Map(IDX.map((x) => [`${evKey(x.event)}|${x.match}`, x]));
  for (const [, e] of Object.entries(OFF.events || {})) for (const m of e.matches || []) {
    const side = m.r.includes(me) ? "r" : m.b.includes(me) ? "b" : null; if (!side || (skip && skip === `${evKey(e.short)}|${m.m}`)) continue;
    const them = side === "r" ? m.b : m.r, vs = them.filter((t) => opp.has(t)); if (!vs.length) continue;
    const done = m.rs != null && (m.rs || m.bs), my = side === "r" ? m.rs : m.bs, th = side === "r" ? m.bs : m.rs;
    rows.push({ e, m, vs, done, my, th, mates: (side === "r" ? m.r : m.b).filter((t) => t !== me), x: rp.get(`${evKey(e.short)}|${m.m}`) });
  }
  if (!rows.length) return "";
  rows.sort((a, b) => b.e.date.localeCompare(a.e.date) || rank(b.m.m) - rank(a.m.m));
  const played = rows.filter((r) => r.done), w = played.filter((r) => r.my > r.th).length;
  return `<div class="gp-card met"><h4>${skip ? "Other meetings" : "Played before"}<small>official results</small></h4>
    ${played.length ? `<p class="sp-lead">${esc(me)} is ${w}–${played.length - w} against ${[...opp].filter((t) => rows.some((r) => r.vs.includes(t))).map(esc).join(" and ")} in matches already played.</p>` : ""}
    <ul class="met-list">${rows.slice(0, 6).map((r) => `<li><b>${esc(evName(r.e.short).replace(/ Signature$/, ""))} ${esc(r.m.m)}</b> <span class="mute">with ${esc(r.mates.join(" & ") || "–")}, against ${esc(r.vs.join(" & "))}</span>${r.done ? ` <span class="rp-res ${r.my > r.th ? "w" : r.my < r.th ? "l" : ""}">${r.my > r.th ? "Won" : r.my < r.th ? "Lost" : "Tied"} ${r.my}–${r.th}</span>` : " <span class=\"mute\">not played yet</span>"}${r.x && r.x.replay !== false ? ` ${watchBtn(r.x, null, "Watch")}` : ""}</li>`).join("")}</ul></div>`;
}
/* ---------- Speed check: who gets where first ---------- */
function speedCard(me, partner, op) {
  const row = (n, k) => { const R = S_(n); return { n, k, top: R.robot?.top_fps, cru: R.robot?.cruise_fps, cyc: R.scoring?.cycle_s, vis: R.scoring?.visits_per_match, sc: R.scored?.pts ?? null }; };
  const S_ = (n) => REP[n]?.sections || {};
  const rows = [row(me, "you"), row(partner, "partner"), ...op.map((n) => row(n, "op"))];
  const f = (v, d = 1) => (v == null ? "–" : (Math.round(v * 10 ** d) / 10 ** d).toFixed(d));
  const meR = rows[0], fastOp = rows.slice(2).filter((r) => r.top != null).sort((a, b) => b.top - a.top)[0];
  let note = "";
  if (meR.top != null && fastOp) {
    const d = (meR.top - fastOp.top) * FT;
    note = d >= 0.6 ? `${esc(me)} is quicker than ${rows.slice(2).filter((r) => r.top != null).length > 1 ? "both of them" : esc(fastOp.n)} in a sprint. If it leaves for their Toggle when they're at the far end, it gets there first.`
      : d <= -0.6 ? `${esc(fastOp.n)} is about ${f(-d)} ft/s faster than ${esc(me)} flat out. Don't race it to a Toggle; go when it's busy at a Goal on the far side.`
      : `Flat-out speeds are close, so position decides races: whoever is nearer at 0:30 gets there first.`;
    const c = meR.cyc, oc = rows.slice(2).filter((r) => r.cyc != null).sort((a, b) => a.cyc - b.cyc);
    if (c != null && oc.length) { const best = oc[0].cyc, who = oc.length > 1 ? "both" : esc(oc[0].n);
      note += c <= best - 1 ? ` ${esc(me)} also gets between Goals faster than ${who} (${f(c)} s against ${f(best)} s), so a scoring race favours it: keep scoring unless the yellow count says go.`
        : c >= best + 1.5 ? ` ${esc(oc[0].n)} scores faster than ${esc(me)} (${f(best)} s between Goals against its ${f(c)} s), so a straight scoring race favours them. Their Toggles are where your alliance can make it up.` : ""; }
  }
  return `<div class="gp-card speed"><h4>Speed check<small>from tracked video</small></h4>
    <table class="spd"><thead><tr><th><span class="vh">Team</span></th><th>Top speed</th><th>Cruising</th><th>Between Goals</th><th>Pin points a match</th></tr></thead><tbody>
    ${rows.map((r) => `<tr class="${r.k}"><th>${esc(r.n)}</th><td>${r.top == null ? "–" : f(r.top * FT) + " ft/s"}</td><td>${r.cru == null ? "–" : f(r.cru * FT) + " ft/s"}</td><td>${r.cyc == null ? "–" : f(r.cyc) + " s"}</td><td>${r.sc == null ? "–" : Math.round(r.sc)}</td></tr>`).join("")}
    </tbody></table>${note ? `<p class="spd-note">${note}</p>` : ""}</div>`;
}
/* ---------- Robots like yours: what worked for robots with your speed and scoring pace ---------- */
let LIKE = null;
function likeData() {
  if (LIKE) return LIKE;
  const T = [], X = [];
  for (const [t, r] of Object.entries(REP)) {
    const S = r.sections || {}, rt = seasonRating(t);
    if ((r.n || 0) < 4 || !S.scoring?.cycle_s || !S.robot?.top_fps || !S.robot?.cruise_fps || rt == null) continue;
    T.push(t); X.push([S.scoring.cycle_s, S.scoring.visits_per_match, S.robot.cruise_fps, S.robot.top_fps, rt / 10]);
  }
  const mu = X[0].map((_, j) => X.reduce((a, x) => a + x[j], 0) / X.length);
  const sd = X[0].map((_, j) => Math.sqrt(X.reduce((a, x) => a + (x[j] - mu[j]) ** 2, 0) / X.length) || 1);
  return (LIKE = { T, X, mu, sd });
}
function likeYou(me, ov = {}) {
  const D = likeData(), S = REP[me]?.sections || {}, rt = seasonRating(me);
  const base = [ov.cyc ?? S.scoring?.cycle_s, ov.vis ?? S.scoring?.visits_per_match, ov.top != null ? ov.top * 0.5 : S.robot?.cruise_fps /* cruising is about half of top speed across tracked robots */, ov.top ?? S.robot?.top_fps, (rt ?? 50) / 10];
  if (base.some((v) => v == null)) return null;
  const z = (x) => x.map((v, j) => (v - D.mu[j]) / D.sd[j]), zm = z(base);
  const near = D.T.map((t, i) => [t, Math.hypot(...z(D.X[i]).map((v, j) => v - zm[j]))]).filter(([t]) => t !== me).sort((a, b) => a[1] - b[1]).slice(0, 40).map(([t]) => t);
  const K = STRAT.points_per_rating || 1.28, rows = [];
  // the compact per-match rows in reports_lite.json (tools/split_reports.py): [id, alliance, role, trips, late trip, end]
  for (const t of near) for (const [id, al, role, trips, late, end] of REP[t].mm || []) {
    const o = OFF.matches?.[id]; if (!o || o.rs == null) continue;
    const oa = al === "red" ? "blue" : "red", rr = [...o[al], ...o[oa]].map(seasonRating); if (rr.some((x) => x == null)) continue;
    const mar = (o.rs - o.bs) * (al === "red" ? 1 : -1);
    rows.push({ t, role, trips, late: !!late, end, res: mar - K * (rr[0] + rr[1] - rr[2] - rr[3]) });
  }
  const group = (key, names) => {
    const g = {}; for (const r of rows) { const k = key(r); if (k == null) continue; (g[k] ||= []).push(r.res); }
    return Object.entries(g).filter(([, v]) => v.length >= 12).map(([k, v]) => ({ k, name: names[k] || k, n: v.length, m: v.reduce((a, b) => a + b, 0) / v.length, se: Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length - (v.reduce((a, b) => a + b, 0) / v.length) ** 2) / Math.sqrt(v.length) })).sort((a, b) => b.m - a.m);
  };
  const tripN = { 0: "No trips to their Toggles", 1: "One trip to their Toggles", 2: "Two or more trips" };
  const roleN = { locker: "Sat on their Toggles", guard: "Guarded its own Toggles", raider: "Played on their side", scorer: "Stayed home and scored" };
  return { near, n: rows.length, base, roles: group((r) => r.role, roleN), trips: group((r) => String(Math.min(2, r.trips)), tripN), ends: group((r) => (r.end === "mid" ? "mid" : r.end ? "other" : null), { mid: "Ended in the Midfield", other: "Ended somewhere else" }) };
}
function likeCard(me, ov) {
  const L = likeYou(me, ov);
  const S = REP[me]?.sections || {}, cyc = ov?.cyc ?? S.scoring?.cycle_s, top = ov?.top ?? S.robot?.top_fps;
  const form = `<form class="like-form"><label>Seconds between Goals<input name="cyc" type="number" step="0.1" min="3" max="30" value="${cyc != null ? (Math.round(cyc * 10) / 10) : ""}"></label><label>Top speed, ft/s<input name="top" type="number" step="0.1" min="2" max="12" value="${top != null ? (Math.round(top * FT * 10) / 10) : ""}"></label><button class="btn ghost" type="submit">Find robots like this</button></form>`;
  if (!L) return `<div class="gp-card like"><h4>Robots like yours</h4><p class="scout-note">We don't have ${esc(me)} on video yet. Put in your robot's numbers to find robots like it.</p>${form}</div>`;
  const line = (g) => `<li><span>${esc(g.name)}</span><b class="${g.m >= 2 ? "up" : g.m <= -2 ? "down" : ""}">${Math.round(g.m) > 0 ? "+" : Math.round(g.m) < 0 ? "−" : ""}${Math.abs(Math.round(g.m))}</b><small>${g.n} matches</small></li>`;
  const best = [...L.roles, ...L.trips].filter((g) => g.n >= 20).sort((a, b) => b.m - a.m)[0], worst = [...L.roles, ...L.trips].filter((g) => g.n >= 20).sort((a, b) => a.m - b.m)[0];
  return `<div class="gp-card like"><h4>Robots like yours<small>the 40 closest in speed, scoring pace and rating</small></h4>
    <p class="sp-lead">Closest: ${L.near.slice(0, 6).map((t) => `<a href="#report-${esc(t)}">${esc(t)}</a>`).join(", ")}. Across ${L.n} of their matches, here's how each way of playing did against what their ratings predicted (points of margin).</p>
    <div class="like-cols"><ul>${L.roles.map(line).join("")}</ul><ul>${L.trips.map(line).join("")}${L.ends.map(line).join("")}</ul></div>
    ${best && worst && best.m - worst.m >= 4 ? (best.m - worst.m >= 2 * Math.hypot(best.se, worst.se)
      ? `<p class="spd-note">For robots like yours, <b>${esc(best.name.toLowerCase())}</b> did best and <b>${esc(worst.name.toLowerCase())}</b> did worst, by about ${Math.round(best.m - worst.m)} points: more than luck would explain.</p>`
      : `<p class="spd-note"><b>${esc(best.name)}</b> came out ahead and <b>${esc(worst.name.toLowerCase())}</b> behind, but a ${Math.round(best.m - worst.m)}-point gap over this many matches could easily be luck (it would need to be about ${Math.round(2 * Math.hypot(best.se, worst.se))}), so treat it as a hint, not a rule.</p>`) : `<p class="spd-note">No way of playing clearly beat the others for robots like yours, so go with the calls above.</p>`}
    <details class="like-new"><summary>New robot? Use its numbers</summary>${form}</details></div>`;
}
/* ---------- Robot Lab: your robot as the video measures it, next to teams a level above ----------
   The model check (tools/lab/model_check.py) found these measures explain about 29% of rating differences on teams it never
   saw, but its weights mix cause and effect (weaker teams park more), so nothing here uses them. Instead: compare with teams
   rated 5–20 points higher, and only put points on a gap where the arithmetic is direct (Goal visits × your points per visit). */
/* What decided each loss on video, in points: own Toggles that ended in the other colour (20 points of margin per yellow
   half riding on them, from the stack reader's count at the buzzer; tools/buzzer.py checked that against official scores),
   the Midfield count (the Center Goal's yellow), and what's left over. `gain` is Robot Lab's biggest robot target in points
   a match, to compare: which fix would have flipped more of these losses. */
/* Points riding on the buzzer for one alliance in one replayed match: its own Toggles that ended in the other colour (or
   unset), the other alliance's Toggles it held, and the Midfield count (the Center Goal's yellow). 20 points of margin per
   yellow half on a Toggle that changed hands (10 if left unset); where a quadrant wasn't read, the team's usual count. */
function buzzPts(x, A, team) {
  const WALL = { red: [["S", "bottom"], ["W", "left"]], blue: [["N", "bottom"], ["E", "left"]] }, O = A === "red" ? "blue" : "red";
  const G = REP[team]?.sections?.goals || {}, usual = { bottom: G.bottom_stake, left: G.left_stake };
  const clock = (l) => `${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")} left`, r1 = (v) => (Math.round(v * 10) / 10).toString();
  const out = { bits: [], lost: 0, won: 0, guess: false, steal: null, read: false };
  for (const [w, name] of WALL[A]) {
    const t = x.bz?.t?.[w]; if (!t) continue; out.read = true;
    if (t[0] === A) continue;
    const seen = x.bz.y?.[w], y = seen ?? usual[name]; if (y == null) { out.bits.push(`your ${name} Toggle ended ${t[0] === O ? O : "unset"}, and we couldn't count what rode on it`); continue; }
    const pts = Math.round((t[0] === O ? 20 : 10) * y); out.lost += pts; if (seen == null) out.guess = true;
    if (t[2] != null && out.steal == null) out.steal = t[2];
    out.bits.push(`your ${name} Toggle ended ${t[0] === O ? O : "unset"}${t[1] != null ? ` (taken with ${clock(t[1])})` : ""} with ${seen != null ? `${r1(y)} yellow ${y === 1 ? "half" : "halves"} on it` : `about ${r1(y)} yellow halves usually on it`}: <b>${pts} points</b>`);
  }
  for (const [w, name] of WALL[O]) {
    const t = x.bz?.t?.[w]; if (!t) continue; out.read = true;
    if (t[0] !== A) continue; const y = x.bz.y?.[w]; if (!y) continue;
    const pts = Math.round(20 * y); out.won += pts; if (t[2] != null && out.steal == null) out.steal = t[2];
    out.bits.push(`you held their ${name} Toggle with ${r1(y)} yellow ${y === 1 ? "half" : "halves"} on it: <b>${pts} points</b> your way`);
  }
  if (x.bz?.m) { const [r, b] = x.bz.m, mine = A === "red" ? r : b, their = A === "red" ? b : r, yc = x.bz.y?.C;
    if (yc && their !== mine) { const pts = Math.round(20 * yc), you = mine > their;
      if (you) out.won += pts; else out.lost += pts;
      out.bits.push(`${you ? "you" : "they"} had more robots in the Midfield (${Math.max(mine, their)} to ${Math.min(mine, their)}), which gave ${you ? "you" : "them"} the Center Goal's ${r1(yc)} yellow ${yc === 1 ? "half" : "halves"}: <b>${pts} points</b>`); } }
  return out;
}
function lossBreak(me, gain) {
  const rows = [];
  for (const x of IDX) {
    if (!x.bz) continue;
    const A = (x.red || []).includes(me) ? "red" : (x.blue || []).includes(me) ? "blue" : null; if (!A) continue;
    const o = OFF.matches?.[x.id]; if (!o || o.rs == null || (!o.rs && !o.bs)) continue;
    const my = o[A === "red" ? "rs" : "bs"], th = o[A === "red" ? "bs" : "rs"];
    if (my >= th) continue;
    const mar = th - my, P = buzzPts(x, A, me), bits = P.bits, swing = P.lost, guess = P.guess, steal = P.steal, readAny = P.read;
    const verdict = my === 0 ? `You scored 0, which usually means a disqualification or a robot that didn't run, so this one wasn't decided on the field.`
      : swing >= mar ? `${bits.filter((b) => !/your way|^you had more/.test(b)).length > 1 ? "Getting these right" : /Midfield/.test(bits[0]) ? "Winning the Midfield count" : "Holding it"} would have won it${guess ? " (probably; one count is a usual figure)" : ""}.`
      : gain && gain >= mar ? `Your top robot target alone (+${Math.round(gain)}) would have closed it.`
      : swing + (gain || 0) >= mar && swing ? `Holding the Toggles plus your top robot target would have closed it.`
      : readAny ? `Not close: they outscored you by more than the Toggles${gain ? " or the robot gaps" : ""} explain.` : `The camera couldn't read the Toggles at the end.`;
    rows.push({ x, my, th, mar, swing, guess, bits, verdict, steal, flipTog: my > 0 && swing >= mar, flipBot: my > 0 && !!gain && gain >= mar, ev: evName(x.event || "") });
  }
  if (!rows.length) return { n: 0, html: "" };
  rows.sort((a, b) => evDate(b.x.event).localeCompare(evDate(a.x.event)) || rank(b.x.match) - rank(a.x.match));
  let offL = 0; for (const e of Object.values(OFF.events || {})) for (const m of e.matches || []) { if (m.rs == null || (!m.rs && !m.bs)) continue;
    const sd = m.r.includes(me) ? "r" : m.b.includes(me) ? "b" : null; if (sd && (sd === "r" ? m.rs < m.bs : m.bs < m.rs)) offL++; }
  const n = rows.length, kT = rows.filter((r) => r.flipTog).length, kB = rows.filter((r) => r.flipBot).length;
  const so = kT > kB ? `So for ${esc(me)}, the next wins come from the last 30 seconds more than the robot: keep your Toggles and the Midfield. Game plan has the plan for each match.`
    : kB > kT ? `So the robot is what's costing ${esc(me)} matches. The targets below are where to start.`
    : kT ? `Toggles and the robot would have flipped the same number, so work on both.`
    : `None of them were close: these were scoring losses, so the robot targets below are the longer-term fix.`;
  const head = `<p class="rl-big">Of ${esc(me)}'s ${n} loss${n === 1 ? "" : "es"} on video${offL > n ? ` (${offL} official)` : ""}, winning the buzzer (its Toggles and the Midfield count) would have won <b>${kT}</b>${gain ? `, and its top robot target (+${Math.round(gain)} a match) would have won <b>${kB}</b>` : ""}.</p><p class="sp-lead">${so}${n < 4 ? " Only a few losses, so read them one by one." : ""}</p>`;
  const list = `<ul class="rl-losses">${rows.map((r) => `<li><div class="rl-lh"><span><b>${esc(r.x.match)}</b> <span class="mute">${esc(r.ev.replace(/ Signature$/, ""))}</span> · lost by ${r.mar} (${r.my}–${r.th})</span>${watchBtn(r.x, r.steal != null ? Math.max(0, r.steal - 6) : null, r.steal != null ? "Watch the steal" : "Watch")}</div><p class="rl-v${r.flipTog ? " flip" : ""}">${esc(r.verdict)}</p>${r.bits.length ? `<p class="rl-d">${r.bits.join("; ").replace(/^./, (c) => c.toUpperCase())}.</p>` : ""}</li>`).join("")}</ul>`;
  return { n, kT, kB, html: head + list };
}
const RL_M = [
  { k: "vis", name: "Goal visits a match", get: (S) => S.scoring?.visits_per_match, fmt: (v) => v.toFixed(1) },
  { k: "ppv", name: "Points each Goal visit", get: (S) => (S.scored?.pts != null && S.scoring?.visits_per_match > 0 ? S.scored.pts / S.scoring.visits_per_match : null), fmt: (v) => v.toFixed(1) },
  { k: "cyc", name: "Seconds between Goals", get: (S) => S.scoring?.cycle_s, fmt: (v) => v.toFixed(1) + " s", low: true },
  { k: "top", name: "Top speed", get: (S) => S.robot?.top_fps, fmt: (v) => (v * FT).toFixed(1) + " ft/s" },
  { k: "mov", name: "Time spent moving", get: (S) => S.robot?.moving, fmt: (v) => Math.round(v * 100) + "%" },
];
const rlMed = (a) => { const b = [...a].sort((x, y) => x - y), q = (p) => b[Math.min(b.length - 1, Math.max(0, Math.round(p * (b.length - 1))))]; return { m: q(0.5), lo: q(0.25), hi: q(0.75) }; };
function robotLab(me) {
  const S = REP[me]?.sections, n = REP[me]?.n || 0, rt = seasonRating(me);
  if (rt == null) return `<p class="scout-note">${esc(me)} has no season rating yet, so there's no "level above" to compare with. Try another team number.</p>`;
  const pool = Object.entries(REP).filter(([t, r]) => t !== me && (r.n || 0) >= 6 && seasonRating(t) != null && r.sections?.scored?.pts != null && RL_M.every((m) => m.get(r.sections) != null));
  let up = pool.filter(([t]) => seasonRating(t) >= rt + 5 && seasonRating(t) <= rt + 20), top = false;
  if (up.length < 15) { up = pool.filter(([t]) => seasonRating(t) > rt).sort((a, b) => seasonRating(b[0]) - seasonRating(a[0])).slice(0, 15); top = true; }
  if (up.length < 8) return `<p class="scout-note">${esc(me)} is rated near the top of everyone on video, so there's no clear level above to compare with. What's left is driving, strategy and partners, which Game plan covers.</p>`;
  const rs = up.map(([t]) => seasonRating(t)), lo = Math.round(Math.min(...rs)), hi = Math.round(Math.max(...rs));
  const ptsU = rlMed(up.map(([, r]) => r.sections.scored.pts));
  if (!S || n < 3 || RL_M.some((m) => m.get(S) == null))
    return `<p class="sp-lead">We don't have ${esc(me)} on video yet${n ? ` (only ${n} match${n === 1 ? "" : "es"})` : ""}, so there's nothing to measure. For reference, teams rated ${lo}–${hi} score about <b>${Math.round(ptsU.m)} Pin points a match</b>, with ${RL_M.map((m) => `${m.name.toLowerCase()} around ${m.fmt(rlMed(up.map(([, r]) => m.get(r.sections))).m)}`).join(", ")}.</p>`;
  const vis = S.scoring.visits_per_match, ppv = S.scored?.pts != null && vis > 0 ? S.scored.pts / vis : null;
  const rows = RL_M.map((m) => {
    const you = m.get(S), d = rlMed(up.map(([, r]) => m.get(r.sections))), spread = Math.max(1e-6, d.hi - d.lo);
    const behind = (m.low ? you - d.m : d.m - you) / spread; // in "middle half of the next level" widths
    const below = m.low ? you > d.hi + 0.05 * spread : you < d.lo - 0.05 * spread; // worse than three quarters of the next level
    return { ...m, you, d, behind, below };
  });
  const pts = (r) => {
    if (ppv == null) return null;
    if (r.k === "vis") return (r.d.m - r.you) * ppv;
    if (r.k === "cyc") return vis * (r.you / r.d.m - 1) * ppv;
    if (r.k === "ppv") return (r.d.m - r.you) * vis;
    return null;
  };
  const why = {
    vis: (r, p) => `The next level makes <b>${r.fmt(r.d.m)}</b> Goal visits a match; you make ${r.fmt(r.you)}.${p >= 1 ? ` At your ${ppv.toFixed(1)} points a visit, that's about <b>+${Math.round(p)} points a match</b>.` : ""} Usually a faster intake or shorter routes between Goals.`,
    cyc: (r, p) => `They take <b>${r.fmt(r.d.m)}</b> from one Goal to the next; you take ${r.fmt(r.you)}.${p >= 1 ? ` Matching that, with everything else the same, is about <b>+${Math.round(p)} points a match</b>.` : ""} Look at how long the robot sits at a Goal versus driving between them.`,
    ppv: (r, p) => `Each time they reach a Goal they score about <b>${r.fmt(r.d.m)}</b> points; you score ${r.fmt(r.you)}.${p >= 1 ? ` At your ${vis.toFixed(1)} visits a match, that's about <b>+${Math.round(p)} points a match</b>.` : ""} Usually carrying more per trip, or fewer misses at the Goal.`,
    top: (r) => `Their top speed is <b>${r.fmt(r.d.m)}</b>; yours is ${r.fmt(r.you)}. Speed doesn't score by itself, but it cuts the time between Goals. Usually a drive gearing or wheel change.`,
    mov: (r) => `They're moving <b>${r.fmt(r.d.m)}</b> of the match; you're moving ${r.fmt(r.you)}. Time standing still usually means waiting on the intake, lining up, or waiting on a partner.`,
  };
  // gaps we can put points on come first, biggest points first; the rest (speed, time moving) by how far behind
  const targets = rows.filter((r) => r.below).map((r) => ({ ...r, p: pts(r) })).sort((a, b) => (b.p ?? -1e9) - (a.p ?? -1e9) || b.behind - a.behind).slice(0, 3);
  const watch = (r) => [...up].sort((a, b) => (r.low ? 1 : -1) * (r.get(a[1].sections) - r.get(b[1].sections))).slice(0, 3).map(([t]) => `<a href="#report-${esc(t)}">${esc(t)}</a>`).join(", ");
  const bare = (t) => t.replace(/ (s|ft\/s)$/, "");
  const sheet = `<table class="rl-sheet"><thead><tr><th>What the video measures</th><th class="num">${esc(me)}</th><th class="num">Next level</th></tr></thead><tbody>
    <tr><td>Pin points a match</td><td class="num ${S.scored.pts < ptsU.lo ? "gap" : S.scored.pts >= ptsU.m ? "ahead" : ""}">${Math.round(S.scored.pts)}</td><td class="num">${Math.round(ptsU.m)} <small>(${Math.round(ptsU.lo)}–${Math.round(ptsU.hi)})</small></td></tr>
    ${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num ${r.below ? "gap" : r.behind <= 0 ? "ahead" : ""}">${r.fmt(r.you)}</td><td class="num">${r.fmt(r.d.m)} <small>(${bare(r.fmt(r.d.lo))}–${bare(r.fmt(r.d.hi))})</small></td></tr>`).join("")}
    </tbody></table>`;
  const lead = `<p class="sp-lead">${top ? `The ${up.length} highest-rated teams on video (rated ${lo}–${hi})` : `${up.length} teams rated ${lo}–${hi}, a level above ${esc(me)}'s ${Math.round(rt)}`}, compared on what the video measures. The middle half of them falls in the brackets; red means you're below three quarters of them.${n < 6 ? ` <b>${esc(me)} has only ${n} matches on video, so treat these as rough.</b>` : ""}</p>`;
  const tg = targets.length
    ? `<h4 class="disp rl-h">Your targets for the next build</h4><ol class="rl-targets">${targets.map((r, i) => `<li><b class="rl-t"><span class="rl-n">${i + 1}</span>${esc(r.name)}</b><p>${why[r.k](r, r.p)}</p><p class="scout-note">Teams at the next level who do this best: ${watch(r)}.</p></li>`).join("")}</ol>`
    : `<p class="spd-note">${esc(me)} is at or above the next level on everything the video measures. The gap is in driving, strategy and partners, which Game plan covers.</p>`;
  const LB = lossBreak(me, targets.length ? Math.max(0, ...targets.map((r) => r.p || 0)) : 0);
  const losses = LB.n ? `<h4 class="disp rl-h">What decided your losses</h4>${LB.html}` : `<p class="sp-lead">No losses of ${esc(me)}'s on video, so there's nothing to break down yet.</p>`;
  return losses + `<h4 class="disp rl-h">Your robot against the next level</h4>` + lead + sheet + tg + `<p class="scout-note">This compares what robots do, not how they're built, and robot ability explains only part of why teams win. Loss points: each yellow half on a Toggle is 20 points of margin to whoever holds it at the buzzer, counted from video, which misses a few halves hidden in Goals and Cups.</p>`;
}
/* ---------- Labs: the experimental tools, one page ---------- */
const LABS = [["lab-like", "Robot Lab"], ["lab-bracket", "Title odds by partner"], ["lab-clock", "Auton clock"], ["read", "Read a frame"]];
let labsTeam = null;
function labsPage() {
  const idx = document.getElementById("lab-index");
  if (idx && !idx.childElementCount) idx.innerHTML = LABS.map(([id, name]) => `<a href="#labs" data-lab="${id}">${esc(name)}</a>`).join("");
  const out = document.getElementById("lab-like-out"); if (!out) return;
  if (!window.__tsReady) { out.innerHTML = `<p class="scout-note">Loading the scouting data…</p>`; P_REP.then(() => document.body.dataset.view === "labs" && labsPage()); return; }
  const me = labsTeam || (() => { try { return localStorage.getItem("vv-me") || "2360A"; } catch { return "2360A"; } })();
  const inp = document.getElementById("lab-like-in"); if (inp && !inp.value) inp.value = me;
  const draw = (ov) => {
    const keep = out.querySelector(".rl-more")?.open;
    out.innerHTML = robotLab(me) + `<details class="rl-more"${keep || ov ? " open" : ""}><summary>How robots like ${esc(me)}'s play</summary>${likeCard(me, ov)}</details>`;
    out.querySelectorAll(".like-form").forEach((f) => f.addEventListener("submit", (e) => {
      e.preventDefault(); const fd = new FormData(f), cyc = parseFloat(fd.get("cyc")), top = parseFloat(fd.get("top"));
      draw({ cyc: isFinite(cyc) ? cyc : undefined, top: isFinite(top) ? top / FT : undefined });
      const d = out.querySelector(".like-new"); if (d) d.open = true;
    }));
  };
  draw();
  labsBracket(); labsClock();
}
const myTeamNow = () => { try { return localStorage.getItem("vv-me") || "2360A"; } catch { return "2360A"; } };

/* ---------- Labs: title odds by partner ----------
   Alliance selection as in the pick-list forecast (captains in ranking order; other captains pick with the odds fitted to
   308 real selections), except that you go for the partner being tested, or the best-rated team left if it's gone. Then
   single elimination seeded by captain order, each round one match, won with the probability season ratings gave real
   matches (STRAT.win_slope). Runs share their random numbers across partners, so the comparison is fair. */
function bracketOrder(size) { let s = [1]; while (s.length < size) { const n = s.length * 2; s = s.flatMap((x) => [x, n + 1 - x]); } return s; }
function simTitle(ev, me, goFor, R = 1500) {
  // your division once divisions are set (teams that didn't play have none); before that, everyone entered
  const myDiv = ev.teams.find((t) => t.n === me)?.div, anyDiv = ev.teams.some((t) => t.div != null);
  const T = anyDiv ? ev.teams.filter((t) => t.div != null && (myDiv == null || t.div === myDiv)) : ev.teams;
  const ranks = T.filter((t) => t.rank != null).length >= Math.max(8, T.length * 0.6);
  const str = new Map(T.map((t) => [t.n, seasonRating(t.n) ?? t.pre ?? t.rating ?? null]));
  const known = [...str.values()].filter((v) => v != null).sort((a, b) => a - b), med = known.length ? known[known.length >> 1] : 0;
  for (const [n, v] of str) if (v == null) str.set(n, med);
  const ranked = (ranks ? [...T].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9)) : [...T].sort((a, b) => str.get(b.n) - str.get(a.n))).map((t) => t.n);
  const N = ranked.length, mp = Math.max(...T.map((t) => t.pre ?? t.rating ?? 0)) || 1, ms = Math.max(...T.map((t) => t.skills ?? 0)) || 1;
  const pos = new Map(ranked.map((n, i) => [n, i]));
  const U = new Map(T.map((t) => [t.n, Math.exp(DRAFT_BETA[0] * (1 - pos.get(t.n) / N) + DRAFT_BETA[1] * (t.pre ?? t.rating ?? 0) / mp + DRAFT_BETA[2] * (t.skills ?? 0) / ms)]));
  const nAll = Math.min(allianceCount(N), Math.floor(N / 2)), size = 1 << Math.ceil(Math.log2(nAll)), order = bracketOrder(size);
  const slope = STRAT.win_slope || 0.04, sum = (a) => str.get(a[0]) + str.get(a[1]);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let title = 0, final = 0, cap = 0, got = 0, pickedBy = 0, out = 0; const avail = new Map();
  for (let r = 0; r < R; r++) {
    const used = new Set(), al = [];
    for (let k = 0; k < nAll; k++) {
      const c = ranked.find((n) => !used.has(n)); if (!c) break; used.add(c);
      const pool = ranked.filter((n) => !used.has(n)); if (!pool.length) break;
      let p, x = rnd() * pool.reduce((a, n) => a + U.get(n), 0);   // drawn every turn, so all partners see the same numbers
      if (c === me) pool.forEach((n) => avail.set(n, (avail.get(n) || 0) + 1));
      if (c === me) { cap++; if (goFor && pool.includes(goFor)) { p = goFor; got++; } else p = pool.reduce((b, n) => (str.get(n) > str.get(b) ? n : b), pool[0]); }
      else { p = pool[pool.length - 1]; for (const n of pool) { x -= U.get(n); if (x <= 0) { p = n; break; } } }
      used.add(p); al.push([c, p]);
    }
    const mi = al.findIndex((a) => a.includes(me));
    let round = order.map((sd) => (sd <= al.length ? sd - 1 : -1));
    while (round.length > 1) {
      const next = [];
      for (let i = 0; i < round.length; i += 2) {
        const a = round[i], b = round[i + 1], u = rnd();
        if (mi >= 0 && round.length === 2 && (a === mi || b === mi)) final++;
        next.push(a < 0 ? b : b < 0 ? a : u < 1 / (1 + Math.exp(-slope * (sum(al[a]) - sum(al[b])))) ? a : b);
      }
      round = next;
    }
    if (mi < 0) { out++; continue; }
    if (al[mi][0] !== me) pickedBy++;
    if (round[0] === mi) title++;
  }
  return { ranks, nAll, title: title / R, final: final / R, cap: cap / R, there: cap ? got / cap : null, pickedBy: pickedBy / R, out: out / R, str,
    avail: (n) => (cap ? (avail.get(n) || 0) / cap : 0) };
}
const BR = { eid: null, me: null, cands: [] };
function labsBracket() {
  const out = document.getElementById("lab-br-out"), sel = document.getElementById("lab-br-ev"); if (!out || !sel) return;
  const me = myTeamNow(), today = new Date().toISOString().slice(0, 10);
  // events still to come (or under way); played ones only if there's nothing ahead
  const all = evList.filter(([, e]) => e.teams.length >= 12 && e.teams.some((t) => t.n === me)), ahead = all.filter(([, e]) => e.status !== "done" && e.date >= new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10));
  const evs = (ahead.length ? ahead : all)
    .sort(([, a], [, b]) => ((b.date >= today) - (a.date >= today)) || (a.date >= today ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  if (!evs.length) { sel.hidden = true; out.innerHTML = `<p class="scout-note">${esc(me)} isn't entered in any event we have yet. Set your team on the front page, or check back once it registers.</p>`; return; }
  if (BR.me !== me || !evs.some(([k]) => k === BR.eid)) { BR.me = me; BR.eid = (cornfield && evs.some(([k]) => k === cornfield[0])) ? cornfield[0] : evs[0][0]; BR.cands = []; }
  sel.innerHTML = evs.map(([k, e]) => `<option value="${k}"${k === BR.eid ? " selected" : ""}>${esc(e.short.replace(/ \(Fall 2026\)$/, ""))} · ${esc(evDay(e.date))}</option>`).join("");
  const ev = OFF.events[BR.eid];
  const base = simTitle(ev, me, null);
  if (!BR.cands.length) {   // your shortlist first, then the best-rated teams there
    const sl = (STARS[BR.eid] || []).filter((n) => n !== me && ev.teams.some((t) => t.n === n));
    // the best-rated teams that are usually still there when you pick (a team ranked above you is usually a captain first)
    const top = ev.teams.filter((t) => t.n !== me && !sl.includes(t.n) && base.str.has(t.n) && (!base.cap || base.avail(t.n) >= 0.25)).sort((a, b) => base.str.get(b.n) - base.str.get(a.n)).map((t) => t.n);
    BR.cands = [...sl, ...top].slice(0, Math.max(6, sl.length));
  }
  const rows = BR.cands.map((n) => ({ n, ...simTitle(ev, me, n) })).sort((a, b) => ((b.there ?? 1) >= 0.02) - ((a.there ?? 1) >= 0.02) || b.title - a.title || b.final - a.final);
  const top = Math.max(base.title, ...rows.map((r) => r.title)) || 1, P = (x) => (x < 0.005 ? "under 1%" : pct(x));
  const bar = (x) => `<span class="bar-in" style="width:${Math.round(60 * x / top)}px"></span>`;
  const sl = new Set(STARS[BR.eid] || []);
  out.innerHTML = `<p class="sp-lead">${esc(me)} at ${esc(ev.short.replace(/ \(Fall 2026\)$/, ""))}: a captain in ${pct(base.cap)} of runs${base.pickedBy >= 0.02 ? `, picked first by a higher seed in ${pct(base.pickedBy)}` : ""}${base.out >= 0.02 ? `, out of eliminations in ${pct(base.out)}` : ""}. ${base.nAll} alliances.</p>
    ${base.ranks ? "" : `<p class="scout-note">This event's rankings aren't out yet, so captains are guessed from ratings. Treat these numbers as rough until qualifications are under way.</p>`}
    <table class="br-tab"><thead><tr><th>If you go for</th><th class="num">There when you pick</th><th class="num">Reach the final</th><th class="num">Win the event</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><a href="#team-${esc(r.n)}">${esc(r.n)}</a>${sl.has(r.n) ? ` <span class="pk-hasnote">shortlist</span>` : ""}<button type="button" class="x" data-br-rm="${esc(r.n)}" aria-label="Remove ${esc(r.n)}">×</button></td><td class="num">${r.there == null ? "–" : r.there < 0.02 ? "usually a captain before you" : pct(r.there)}</td><td class="num">${P(r.final)}</td><td class="num">${P(r.title)}${bar(r.title)}</td></tr>`).join("")}
    <tr class="base"><td>The best-rated team left</td><td class="num">–</td><td class="num">${P(base.final)}</td><td class="num">${P(base.title)}${bar(base.title)}</td></tr></tbody></table>
    <p class="scout-note">Win chances come from season ratings, which is how well ratings predicted real Override matches. The simulation doesn't know matchups like Toggle fights or autons, so a gap of a point or two between partners is noise. Each run plays every round as one match. Your shortlist for this event goes in first.</p>`;
}
document.getElementById("lab-br-ev")?.addEventListener("change", (e) => { BR.eid = e.target.value; BR.cands = []; labsBracket(); });
document.getElementById("lab-br-form")?.addEventListener("submit", (e) => {
  e.preventDefault(); const inp = document.getElementById("lab-br-add"), v = inp.value.trim().toUpperCase(), ev = OFF.events[BR.eid];
  if (!v || !ev) return;
  if (!ev.teams.some((t) => t.n === v)) { inp.setCustomValidity(`${v} isn't entered at this event`); inp.reportValidity(); setTimeout(() => inp.setCustomValidity(""), 2500); return; }
  if (!BR.cands.includes(v) && v !== myTeamNow()) BR.cands.push(v); inp.value = ""; labsBracket();
});
document.addEventListener("click", (e) => { const b = e.target.closest("[data-br-rm]"); if (!b) return; BR.cands = BR.cands.filter((n) => n !== b.dataset.brRm); labsBracket(); });

/* ---------- Labs: auton clock ----------
   Routes are the tracked robot's centre every 0.5 s through the 15 s auton, turned to the alliance's own side, so two
   partners' routes line up moment by moment. Positions come from video (about 0.2 m off), and robots are about 0.45 m
   across: under 0.6 m apart at the same moment is a likely collision, under 1 m is close. */
const CK = { me: null, pa: null, ri: 0, rj: 0, t: 0, play: null };
function teamRoutes(n) {
  const A = REP[n]?.sections?.auton; if (!A?.routes?.length) return [];
  return A.routes.map((r) => { const m = REP[n].matches.find((x) => x.id === r.typical && x.route?.length); return m ? { label: r.label, count: r.count, seen: A.seen, text: r.text, path: m.route } : null; }).filter(Boolean);
}
function closest(a, b) {   // from 1 s in: two robots on one tile at 0 s is a start clash, reported on its own
  let d0 = Infinity, t0 = 0; const k = Math.min(a.length, b.length);
  for (let i = 2; i < k; i++) { const d = Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]); if (d < d0) { d0 = d; t0 = i * 0.5; } }
  return { d: d0, t: t0, start: Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) };
}
function labsClock() {
  const out = document.getElementById("lab-ck-out"); if (!out) return;
  // the partner to start with: your shortlist's first team, else your partner in your latest played match
  const me = CK.me || myTeamNow(), pa = CK.pa || (STARS[cornfield?.[0]] || []).find((n) => n !== me) || (() => { const x = myMatchesAll(me).find((m) => m.done); return x ? matchView(x.m, me).partner[0] : ""; })();
  CK.pa = pa || null;
  const im = document.getElementById("lab-ck-me"), ip = document.getElementById("lab-ck-pa"); if (im && !im.value) im.value = me; if (ip && !ip.value && pa) ip.value = pa;
  if (!pa) { out.innerHTML = `<p class="scout-note">Put in a partner to check your autons against.</p>`; return; }
  if (!withMatches([me, pa], out, `clock ${me} ${pa}`, () => labsClock())) return;
  const A = teamRoutes(me), B = teamRoutes(pa);
  const miss = [[me, A], [pa, B]].filter(([, r]) => !r.length).map(([n]) => n);
  if (miss.length) { out.innerHTML = `<p class="scout-note">We haven't tracked an auton for ${miss.map(esc).join(" or ")} yet.</p>`; return; }
  CK.ri = Math.min(CK.ri, A.length - 1); CK.rj = Math.min(CK.rj, B.length - 1);
  const grid = A.map((a) => B.map((b) => closest(a.path, b.path)));
  const cell = (c, i, j) => `<td class="${c.d < 0.6 || c.start < 0.6 ? "bad" : c.d >= 1 ? "ok" : "mid"}${i === CK.ri && j === CK.rj ? " sel" : ""}"><button type="button" data-ck="${i},${j}" aria-pressed="${i === CK.ri && j === CK.rj}" aria-label="${esc(me)} route ${A[i].label} with ${esc(pa)} route ${B[j].label}: closest ${(Math.round(c.d * 10) / 10).toFixed(1)} metres at ${c.t.toFixed(1)} seconds${c.start < 0.6 ? ", same start" : ""}"><span class="ck-d">${(Math.round(c.d * 10) / 10).toFixed(1)}&nbsp;m</span><small>${c.start < 0.6 ? `<span class="ck-ss">same start</span>` : `at&nbsp;${c.t.toFixed(1)}&nbsp;s`}</small></button></td>`;
  const c = grid[CK.ri][CK.rj], startClash = c.start < 0.6 ? `<b>Same start tile:</b> both routes start in the same spot, so one of you has to start somewhere else. ` : "";
  const verdict = startClash + (c.d < 0.6 ? `<b>Likely collision:</b> ${esc(me)}'s route ${A[CK.ri].label} and ${esc(pa)}'s route ${B[CK.rj].label} come within ${(Math.round(c.d * 10) / 10).toFixed(1)} m of each other ${c.t.toFixed(1)} seconds in.`
    : c.d < 1 ? `<b>Close:</b> ${(Math.round(c.d * 10) / 10).toFixed(1)} m apart at ${c.t.toFixed(1)} s. Worth a look at the replay before you run these two together.` : `<b>${startClash ? "After that, clear" : "Clear"}:</b> these two routes never come closer than ${(Math.round(c.d * 10) / 10).toFixed(1)} m.`);
  const clean = []; grid.forEach((row, i) => row.forEach((g, j) => { if (g.d >= 1 && g.start >= 0.6) clean.push(`${A[i].label} + ${B[j].label}`); }));
  const chips = (R, k, who) => `<div class="ck-pick"><span>${esc(who)}</span>${R.map((r, i) => `<button type="button" class="chipbtn" data-ck-${k}="${i}" aria-pressed="${(k === "a" ? CK.ri : CK.rj) === i}">Route ${r.label} · ${r.count} of ${r.seen}</button>`).join("")}</div>`;
  out.innerHTML = `<div class="ck"><div><canvas id="ck-field" width="680" height="680" aria-label="The two autons on one field"></canvas>
      <div class="ck-ctl"><button type="button" class="btn ghost" id="ck-play">Play</button><input type="range" id="ck-t" min="0" max="15" step="0.1" value="${CK.t}" aria-label="Seconds into auton"><output id="ck-tv">${CK.t.toFixed(1)} s</output></div></div>
    <div>${chips(A, "a", me)}${chips(B, "b", pa)}<p>${verdict}</p>
      ${A.length * B.length > 1 ? `<div class="ck-gw"><table class="ck-grid"><thead><tr><th></th><th class="ck-who" colspan="${B.length}">${esc(pa)}'s routes</th></tr><tr><th class="ck-who ck-rw">${esc(me)}'s routes</th>${B.map((b) => `<th>${b.label}<small>${b.count} of ${b.seen}</small></th>`).join("")}</tr></thead><tbody>${grid.map((row, i) => `<tr><th>${A[i].label}<small>${A[i].count} of ${A[i].seen}</small></th>${row.map((g, j) => cell(g, i, j)).join("")}</tr>`).join("")}</tbody></table></div>
      <ul class="ck-key"><li><i class="bad"></i>Likely collision or same start</li><li><i class="mid"></i>Close, under 1 m</li><li><i class="ok"></i>Clear</li></ul>
      <p class="role">Each square is the closest the two robots get after the first second, and when. Tap one to play that pair.${clean.length ? ` Clear pairs: ${clean.join(", ")}.` : " Every pair either shares a start spot or gets within a metre."}</p>` : ""}
      <p class="scout-note">Positions are tracked from video, so they can be about 0.2 m off; robots are about 0.45 m across. Under 0.6 m at the same moment is marked as a likely collision.</p></div></div>`;
  drawClock();
}
function drawClock() {
  const c = document.getElementById("ck-field"); if (!c) return;
  const A = teamRoutes(CK.me || myTeamNow())[CK.ri], B = teamRoutes(CK.pa)[CK.rj]; if (!A || !B) return;
  const g = c.getContext("2d"), W = c.width; g.fillStyle = "#1c1a17"; g.fillRect(0, 0, W, W);
  const P = fieldLines(g, W), k = Math.round(CK.t / 0.5);
  [[A.path, PLAN_COL.me], [B.path, PLAN_COL.partner]].forEach(([path, col]) => {
    g.strokeStyle = col; g.globalAlpha = 0.35; g.lineWidth = 4; g.lineJoin = "round";
    g.beginPath(); path.forEach(([x, y], j) => { const [u, v] = P(x, y); j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke();
    g.globalAlpha = 1; g.lineWidth = 5; g.beginPath(); path.slice(0, k + 1).forEach(([x, y], j) => { const [u, v] = P(x, y); j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke();
    const [x, y] = path[Math.min(k, path.length - 1)], [u, v] = P(x, y), r = 0.225 / 1.8288 / 2 * W;   // a robot is about 0.45 m across
    g.fillStyle = col; g.globalAlpha = 0.85; g.fillRect(u - r, v - r, 2 * r, 2 * r); g.globalAlpha = 1;
  });
  const t = document.getElementById("ck-tv"); if (t) t.textContent = `${CK.t.toFixed(1)} s`;
}
document.getElementById("lab-ck-form")?.addEventListener("submit", (e) => {
  e.preventDefault(); CK.me = document.getElementById("lab-ck-me").value.trim().toUpperCase() || null; CK.pa = document.getElementById("lab-ck-pa").value.trim().toUpperCase() || null;
  CK.ri = CK.rj = 0; CK.t = 0; labsClock();
});
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-ck-a]"), b = e.target.closest("[data-ck-b]"), g = e.target.closest("[data-ck]");
  if (a) { CK.ri = +a.dataset.ckA; labsClock(); } else if (b) { CK.rj = +b.dataset.ckB; labsClock(); }
  else if (g) { [CK.ri, CK.rj] = g.dataset.ck.split(",").map(Number); labsClock(); }
  if (e.target.id === "ck-play") {
    if (CK.play) { clearInterval(CK.play); CK.play = null; e.target.textContent = "Play"; return; }
    if (CK.t >= 15) CK.t = 0; e.target.textContent = "Pause";
    CK.play = setInterval(() => { CK.t = Math.min(15, CK.t + 0.1); const r = document.getElementById("ck-t"); if (r) r.value = CK.t; drawClock();
      if (CK.t >= 15 || !document.getElementById("ck-field")) { clearInterval(CK.play); CK.play = null; const pb = document.getElementById("ck-play"); if (pb) pb.textContent = "Play"; } }, 100);
  }
});
document.addEventListener("input", (e) => { if (e.target.id === "ck-t") { CK.t = +e.target.value; drawClock(); } });
document.addEventListener("click", (e) => { const a = e.target.closest("[data-lab]"); if (!a) return; e.preventDefault(); document.getElementById(a.dataset.lab)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); });
document.getElementById("lab-like-team")?.addEventListener("submit", (e) => { e.preventDefault(); const v = document.getElementById("lab-like-in").value.trim().toUpperCase(); if (v) { labsTeam = v; labsPage(); } });
/* ---------- Game plan: what to do against two given opponents, from every tracked match ---------- */
const PLAN_KEYS = ["me", "partner", "op1", "op2"];
const planIn = (k) => document.getElementById("plan-" + k);
const seasonRating = (n) => OFF.teams?.[n]?.season?.rating ?? null;
/* Track record for the win odds: every played match at a finished event, odds worked out from the ratings teams had
   BEFORE that event (official.json "pre"), so nothing from the match itself leaks in. Buckets by how sure the odds were. */
var TRACK = null;
function trackOdds() {
  if (TRACK) return TRACK;
  const k = STRAT.win_slope || 0.04, B = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]].map(([lo, hi]) => ({ lo, hi, n: 0, won: 0, said: 0 }));
  let n = 0, fav = 0;
  for (const e of Object.values(OFF.events || {})) {
    const pre = {}; for (const t of e.teams || []) pre[t.n] = t.pre;
    for (const m of e.matches || []) {
      if (m.rs == null || (!m.rs && !m.bs) || m.rs === m.bs) continue;
      const r = [...m.r, ...m.b].map((t) => pre[t]); if (r.length !== 4 || r.some((x) => x == null)) continue;
      const p = 1 / (1 + Math.exp(-k * (r[0] + r[1] - r[2] - r[3]))), sure = Math.max(p, 1 - p), right = (p > 0.5) === (m.rs > m.bs);
      n++; if (right) fav++;
      const b = B.find((b) => sure >= b.lo && sure < b.hi); if (b) { b.n++; b.won += right; b.said += sure; }
    }
  }
  return (TRACK = { n, fav: n ? fav / n : null, B });
}
function oddsRecord(win) {
  const T = trackOdds(), sure = Math.max(win, 1 - win), b = T.B.find((b) => sure >= b.lo && sure < b.hi);
  if (!b || b.n < 30) return "";
  return `<small class="gp-rec" title="Favourite given ${Math.round(b.lo * 100)}–${Math.min(100, Math.round(b.hi * 100))}%, using ratings from before each event">Odds like these came true ${pct(b.won / b.n)} of the time in ${b.n.toLocaleString()} past matches.</small>`;
}
function trackPanel() {
  const el = document.getElementById("track"); if (!el || !OFF.events) return;
  const T = trackOdds(); if (!T.n) return;
  const B = T.B.filter((b) => b.n >= 20), hi = T.B.filter((b) => b.lo >= 0.8), hn = hi.reduce((a, b) => a + b.n, 0), hw = hi.reduce((a, b) => a + b.won, 0);
  // calibration plot: what the odds said before the event (x) against how often that side won (y); on the dashed line = right
  const narrow = el.clientWidth < 560, W = narrow ? 330 : 440, H = narrow ? 260 : 300, L = 44, R = 16, Tp = 14, Bt = 40, x = (v) => L + ((v - 0.5) / 0.5) * (W - L - R), y = (v) => Tp + (1 - (v - 0.4) / 0.6) * (H - Tp - Bt);
  const ticks = [0.5, 0.6, 0.7, 0.8, 0.9, 1], yt = [0.4, 0.6, 0.8, 1], nMax = Math.max(...B.map((b) => b.n));
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Win odds said before each event against how often that side won">
    ${yt.map((v) => `<line class="ax" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`).join("")}
    ${ticks.map((v) => `<text x="${x(v)}" y="${H - Bt + 18}" text-anchor="middle">${Math.round(v * 100)}%</text>`).join("")}
    <text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">What the odds said before the event</text>
    <line class="ideal" x1="${x(0.5)}" y1="${y(0.5)}" x2="${x(1)}" y2="${y(1)}"/>
    ${B.map((b) => { const sx = b.said / b.n, wy = b.won / b.n, r = 5 + 9 * Math.sqrt(b.n / nMax);
      return `<circle class="dot" cx="${x(sx)}" cy="${y(wy)}" r="${r.toFixed(1)}"><title>Said ${Math.round(sx * 100)}%, won ${Math.round(wy * 100)}% of ${b.n} matches</title></circle><text class="lab" x="${x(sx) - r - 6}" y="${y(wy) + 4}" text-anchor="end">${Math.round(wy * 100)}%</text>`; }).join("")}
  </svg>`;
  el.querySelector(".tr-plot").innerHTML = svg;
  el.querySelector("[data-tr=odds]").innerHTML = `Each dot is a group of matches, sized by how many: the number is how often the side we favoured won. On the dashed line, the odds were exactly right. Teams we gave 80% or more won <b>${pct(hw / hn)}</b> of ${hn.toLocaleString()} matches; ${T.n.toLocaleString()} matches in all, using ratings from before each event.`;
  const R3 = (IDX || []).filter((x) => x.replay !== false), reps = R3.length;
  if (reps) el.querySelector("[data-tr=reps]").innerHTML = `<b>${reps.toLocaleString()}</b><span>streamed Override matches rebuilt in 3D, from ${new Set(R3.map((x) => x.event)).size} events.</span>`;
}
function planOdds(me, partner, op) {
  const r = [me, partner, ...op].map(seasonRating); if (r.some((x) => x == null)) return null;
  const d = r[0] + r[1] - r[2] - r[3];
  return { win: 1 / (1 + Math.exp(-(STRAT.win_slope || 0.04) * d)), pts: d * (STRAT.points_per_rating || 1.3) };
}
function planCard(n, kind) {
  const R = REP[n], S = R?.sections || {}, name = OFF.teams?.[n]?.name, line = fightLine(R);
  const tips = kind === "op" ? fightTips(S).slice(0, 3) : [];
  if (kind === "op") { const lt = lossTip(n); if (lt) tips.push(lt); }
  return `<div class="gp-card ${kind}" style="--opc:var(--${kind === "op" ? "red" : "gold"})"><h4>${esc(n)}${name ? `<small>${esc(name)}</small>` : ""}</h4>
    ${line || `<p class="scout-note">${R ? "Not enough tracked matches to read how it plays the Toggles." : "Not on video yet."}</p>`}
    ${tips.length ? `<ul>${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    ${R ? `<a class="more" href="#report-${esc(n)}">Full scouting report</a>` : ""}</div>`;
}
function planRules() {
  const G = STRAT.guard || {}, RT = STRAT.retakes || [];
  const gq = G.open_threat && G.guarded_threat ? ` (a Toggle under attack was lost ${pct(G.guarded_threat.lost)} of the time with a robot near it, ${pct(G.open_threat.lost)} without)` : "";
  const late = RT[2]?.back != null ? ` A Toggle taken in the last 20 seconds came back only ${pct(RT[2].back)} of the time.` : "";
  return `<details class="gp-rules"><summary>Rules for the last seconds <small>the same for every match</small></summary><ol>
    <li><b>Toggles first, park last.</b> A quadrant with five yellow halves swings 100 points; parking is 8. Drive into the Midfield in the last 5 to 2 seconds.</li>
    <li><b>Behind against a team that fights back:</b> go for their most loaded Toggles, then park.</li>
    <li><b>Ahead:</b> keep scoring and park at the end. Guard a Toggle only if they actually come for it${gq}.</li>
    <li><b>Count the Midfield.</b> More robots there wins the Center Goal's yellows; a tie gives them to nobody.</li>
    <li><b>Be near your Toggles by 0:25.</b>${late}</li>
    <li><b>Last 3 seconds, hands off.</b> A Toggle a robot is touching at the buzzer counts for nobody.</li>
  </ol></details>`;
}
function myMatchesAll(me) {
  const out = [];
  for (const [eid, ev] of Object.entries(OFF.events || {})) for (const m of ev.matches || []) if (m.r.includes(me) || m.b.includes(me)) out.push({ eid, ev, m, done: !!(m.rs != null && (m.rs || m.bs)) });
  const d = (x) => x.ev.date || "";
  return out.sort((a, b) => (a.done - b.done) || (a.done ? d(b).localeCompare(d(a)) || rank(b.m.m) - rank(a.m.m) : d(a).localeCompare(d(b)) || rank(a.m.m) - rank(b.m.m)));
}
function planPicker(me) {
  const el = document.getElementById("plan-pick"); if (!el) return;
  const ms = me ? myMatchesAll(me).slice(0, 60) : [];
  el.innerHTML = ms.length ? `<label for="plan-match">Or pick one of ${esc(me)}'s matches</label><select id="plan-match"><option value="">Choose a match</option>${ms.map(({ ev, m, done }, i) => {
    const v = matchView(m, me), grp = i === 0 || ms[i - 1].done !== done ? `${i ? "</optgroup>" : ""}<optgroup label="${done ? "Played" : "Coming up"}">` : ""; return `${grp}<option value="${i}">${esc(shortEv(ev.short || ev.name))} · ${esc(m.m)} · with ${esc(v.partner.join(", "))} vs ${esc(v.op.join(" & "))}${done ? ` (${v.res} ${v.my}–${v.th})` : ""}</option>`; }).join("")}${ms.length ? "</optgroup>" : ""}</select>` : "";
  el.querySelector("select")?.addEventListener("change", (e) => { const x = ms[+e.target.value]; if (!x) return; const v = matchView(x.m, me); location.hash = `plan-${[me, v.partner[0], ...v.op].join("-")}`; });
}
/* the six-line plan for one match, for Event prep: runs the same calls as the Game plan page */
function matchBrief(me, partner, op) {
  PB = {};
  try { callSheet(me, partner, op); scorePlan(me, partner, op); } catch { return ""; }
  return planBrief(`<a class="more" href="#plan-${esc([me, partner, ...op].join("-"))}">The full plan, with the numbers behind each line</a>`);
}
/* A plan line read in the seconds before a match: the decision in bold, the reason after it in a quieter colour.
   Splits at the first colon outside brackets (within the first 90 characters), else after the first sentence;
   brackets in the decision move to the reason, so the bold part stays a short command. */
function doWhy(v) {
  let d = 0, cut = -1, stop = -1;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (c === "(") d++; else if (c === ")") d = Math.max(0, d - 1);
    else if (!d && c === ":" && !/\d/.test(v[i + 1] || "") && i < 90 && cut < 0) { cut = i; break; }
    else if (!d && c === "." && v[i + 1] === " " && stop < 0) stop = i;
  }
  let head, tail;
  if (cut >= 0) { head = v.slice(0, cut); tail = v.slice(cut + 1).trim(); }
  else if (stop >= 0) { head = v.slice(0, stop + 1); tail = v.slice(stop + 1).trim(); }
  else return `<b class="do">${v}</b>`;
  const br = head.match(/\s*\([^)]*\)/g) || [];
  head = br.reduce((h, b) => h.replace(b, ""), head).trim();
  if (br.length) tail = br.map((b) => b.trim().replace(/^\(|\)$/g, "").replace(/^./, (c) => c.toUpperCase())).join(". ") + ". " + tail.replace(/^./, (c) => c.toUpperCase());
  else tail = tail.replace(/^./, (c) => c.toUpperCase());
  return `<b class="do">${head}</b> <span class="why">${tail}</span>`;
}
function planBrief(note) {
  const T = (PB.tog || []).filter((t) => t.lvl >= 0).sort((a, b) => b.lvl - a.lvl || b.halves - a.halves), best = T[0];
  const tog = !T.length ? `Count the yellow halves in each of their quadrants at 0:45: ${PB.need || 3} or more and that Toggle is worth a trip.`
    : best.lvl >= 2 ? `Go for ${best.label}: about ${(Math.round(best.halves * 10) / 10)} ${Math.round(best.halves * 10) === 10 ? "yellow half usually rides" : "yellow halves usually ride"} on it. ${{ early: "Go as early as 0:45; they rarely take one back.", late: "Go in the last 25 seconds, since they take Toggles back.", mid: "Decide at 0:45 and be on it by 0:30." }[PB.when || "mid"]}`
    : best.lvl === 1 ? `Go for ${best.label} only if you count ${PB.need} or more yellow halves there at 0:45. ${{ early: "If you do, go right away; they rarely take one back.", late: "If you do, go in the last 25 seconds, since they take Toggles back.", mid: "If you do, be on it by 0:30." }[PB.when || "mid"]}`
    : `Their Toggles usually aren't worth a trip (too few yellow halves). Keep scoring unless you count ${PB.need} or more at 0:45.`;
  const rows = [["Auton", PB.auton], ["Score", PB.show], ["Their Toggles", tog], ["Their scorer", PB.who], ["Your Toggles", PB.mine], ["Last seconds", "Into the Midfield at 0:05: get there in the last 5 to 2 seconds, and hands off every Toggle for the last 3."]].filter(([, v]) => v);
  return `<div class="gp-brief"><h4>The plan</h4><ol>${rows.map(([k, v]) => `<li><b>${k}</b><span>${doWhy(v)}</span></li>`).join("")}</ol><p class="role">${note || 'Each line comes from the cards below; open "Show the numbers" on any card for where it comes from.'}</p></div>`;
}
document.addEventListener("click", (e) => { if (!e.target.closest('[data-uses="pick"]')) return; let k = 0; const go = () => { const el = document.getElementById("pick-list"); if (el && el.offsetParent) el.scrollIntoView({ behavior: "auto" }); else if (k++ < 20) setTimeout(go, 150); }; setTimeout(go, 200); });
document.addEventListener("click", (e) => { const b = e.target.closest(".why-btn"); if (!b) return; const c = b.closest(".gp-card"); const on = c.classList.toggle("why"); b.setAttribute("aria-expanded", on); b.textContent = on ? "Hide the numbers" : "Show the numbers"; });
const whyBtn = '<button type="button" class="why-btn" aria-expanded="false">Show the numbers</button>';
/* keep each call to its verdict and one sentence; the reasoning and numbers move behind "Show the numbers" */
function foldWhy(html) {
  if (!html) return html;
  const t = document.createElement("template"); t.innerHTML = html;
  let folded = !!t.content.querySelector(".sp-how");
  t.content.querySelectorAll("dl.sp-rows dd, ol.tp-steps > li").forEach((dd) => {
    const nodes = [...dd.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains("sp-how")));
    const how = dd.querySelector(":scope > .sp-how");
    let cut = -1;      // index of the first node to fold away; a text node may be split
    if (nodes[0]?.nodeType === 1 && nodes[0].tagName === "B") {
      // the bold verdict, then the next sentence of plain text
      let i = 1;
      for (; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.nodeType === 3) { const m = n.textContent.match(/^([\s\S]*?[.!?])(\s+)(?=[A-Z0-9(])/); if (m && (i > 1 || m[1].trim().length > 0)) { const rest = n.splitText(m[1].length); dd.insertBefore(document.createTextNode(""), rest); nodes.splice(i + 1, 0, rest); cut = i + 1; break; } }
      }
      if (cut < 0 && nodes[0].textContent.length > 0) cut = -1;
    } else {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.nodeType === 3) { const m = n.textContent.match(/^([\s\S]*?[.!?])(\s+)(?=[A-Z0-9(])/); if (m) { const rest = n.splitText(m[1].length); nodes.splice(i + 1, 0, rest); cut = i + 1; break; } }
      }
    }
    if (cut < 0 || cut >= nodes.length) return;
    const tail = nodes.slice(cut); if (!tail.some((n) => n.textContent.trim())) return;
    const span = document.createElement("span"); span.className = "sp-how";
    tail.forEach((n) => span.append(n));
    if (how) dd.insertBefore(span, how); else dd.append(span);
    folded = true;
  });
  if (folded) { const h = t.content.querySelector("h4, .pm-plan-h"); h?.insertAdjacentHTML(h.tagName === "H4" ? "beforeend" : "afterend", whyBtn); }
  return [...t.content.childNodes].map((n) => n.outerHTML ?? n.textContent).join("");
}
function showPlan(me, partner, op1, op2) {
  const out = document.getElementById("plan-out"); if (!out) return;
  if (!withMatches([me, partner, op1, op2].map((x) => (x || "").toUpperCase()), out, `plan ${me} ${partner} ${op1} ${op2}`, () => showPlan(me, partner, op1, op2))) return;
  [me, partner, op1, op2].forEach((v, i) => { planIn(PLAN_KEYS[i]).value = v || ""; });
  planPicker(me);
  const all = [me, partner, op1, op2];
  if (all.some((x) => !x)) { out.innerHTML = `<p class="scout-note">Put in all four teams, or pick one of your matches.</p>`; return; }
  const unknown = all.filter((n) => !OFF.teams?.[n] && !REP[n]);
  if (unknown.length) { out.innerHTML = `<p class="scout-note">We don't have ${unknown.map(esc).join(" or ")} in this season's results yet. Check the number.</p>`; return; }
  { const v = all.filter(Boolean); if (new Set(v).size < v.length) { const d = v.find((x, i) => v.indexOf(x) !== i); out.innerHTML = `<p class="scout-note">${esc(d)} is in there twice. Put in four different teams.</p>`; return; } }
  try { localStorage.setItem("vv-me", me); } catch {}
  PB = {};
  const op = [op1, op2], odds = planOdds(me, partner, op), tp = togglePlan(me, partner, op);
  const calls = callSheet(me, partner, op), sp = scorePlan(me, partner, op);
  const addWhy = (h) => foldWhy(h);
  // the same four teams in a scheduled match: name it and link back to that event's page
  const sched = myMatchesAll(me).find(({ m }) => { const v = matchView(m, me); return v.partner[0] === partner && [...v.op].sort().join() === [...op].sort().join(); });
  const schedLine = sched ? `<p class="scout-note gp-sched">This is ${esc(sched.m.m)} at <a href="#event-${esc(sched.eid)}-${esc(me)}">${esc(sched.ev.short.replace(/ \(Fall 2026\)$/, ""))}</a>${sched.done ? ", already played" : ""}. All of ${esc(me)}'s matches there are in Event prep.</p>` : "";
  out.innerHTML = `<div class="gp-top"><h3>${esc(me)} &amp; ${esc(partner)} vs ${esc(op1)} &amp; ${esc(op2)}</h3>${odds ? `<span class="gp-odds">Going by season ratings: <b>${Math.round(odds.win * 100)}%</b> to win, about ${odds.pts >= 0 ? "+" : "−"}${Math.abs(Math.round(odds.pts))} points${oddsRecord(odds.win)}</span>` : ""}</div>
    ${schedLine}${planBrief()}<div class="gp"><div class="gp-main">${addWhy(calls)}${addWhy(sp) || `<div class="gp-card"><p class="scout-note">There aren't enough tracked matches of these opponents to say what to score where. The rules below still apply.</p></div>`}${tp ? `<div class="gp-card tp-card">${foldWhy(tp)}</div>` : ""}${planBlock(me, partner, op)}</div>
    <div class="gp-side">${speedCard(me, partner, op)}${metBefore(me, partner, op)}<h4 class="disp" style="font-size:26px;margin:6px 0 0">Who you're up against</h4>${op.map((n) => planCard(n, "op")).join("")}
      <h4 class="disp" style="font-size:26px;margin:6px 0 0">Your partner</h4>${planCard(partner, "partner")}<p class="scout-note like-ptr">What decided ${esc(me)}'s losses, and what teams a level above it do better: <a href="#labs">Robot Lab, in Labs</a>.</p></div></div>
    ${planRules()}
    <div class="gp-acts"><button type="button" class="btn ghost" onclick="print()">Print the one-page plan</button><button type="button" class="btn ghost gp-copy">${CAN_SHARE ? "Send this plan" : "Copy a link to this plan"}</button></div>`;
  drawNew();
  out.querySelector(".gp-copy").addEventListener("click", async (e) => { const b = e.currentTarget;
    // phones: the share sheet (text it to your partner); elsewhere, copy the link
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: `Game plan: ${me} & ${partner} vs ${op1} & ${op2}`, url: location.href }); return; } catch (err) { if (err?.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(location.href); b.textContent = "Link copied"; } catch { b.textContent = "Copy the address bar"; } setTimeout(() => { b.textContent = "Copy a link to this plan"; }, 2200); });
}
function planWith(o) {
  if (o.op1) { const me = planIn("me").value.trim().toUpperCase() || (() => { try { return localStorage.getItem("vv-me") || ""; } catch { return ""; } })();
    // a scheduled match coming up against this team: open that match's plan straight away
    const up = me ? myMatchesAll(me).find((x) => !x.done && matchView(x.m, me).op.includes(o.op1)) : null;
    if (up) { const v = matchView(up.m, me); location.hash = `plan-${[me, v.partner[0], ...v.op].join("-")}`; return; }
    planIn("me").value = me; planIn("op1").value = o.op1; planIn("op2").value = ""; planIn("partner").value = ""; planPicker(me);
    document.getElementById("plan-out").innerHTML = `<p class="scout-note">Add your partner and the other opponent, or pick one of your matches.</p>`; }
  if (location.hash !== "#plan") history.pushState(null, "", "#plan");   // so Back returns to the page you came from
  land(document.getElementById("plan")); (planIn("me").value ? planIn("partner") : planIn("me")).focus({ preventScroll: true });
}
{
  const dl = document.getElementById("plan-teams");
  if (dl) dl.innerHTML = [...new Set([...Object.keys(OFF.teams || {}), ...Object.keys(REP)])].sort().map((n) => `<option value="${esc(n)}">`).join("");
  document.getElementById("plan-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = PLAN_KEYS.map((k) => planIn(k).value.trim().toUpperCase());
    if (v.some((x) => !x)) { showPlan(...v); return; }
    location.hash = `plan-${v.join("-")}`;
  });
  planIn("me")?.addEventListener("change", () => planPicker(planIn("me").value.trim().toUpperCase()));
  try { const me = localStorage.getItem("vv-me") || "2360A"; if (planIn("me") && !planIn("me").value) { planIn("me").value = me; planPicker(me); } } catch {}
}
/* which page of the site a link belongs to */
const viewOf = (h) => /^(plan)(-|$)/.test(h) ? "plan" : /^(event-|prep$)/.test(h) ? "prep" : /^(team-|report-|compare-|teams$|result$)/.test(h) ? "teams" : h === "read" || h === "labs" ? "labs" : "home";
function markHeading(v = document.body.dataset.view) {
  document.querySelectorAll("[data-h1]").forEach((h) => { h.removeAttribute("aria-level"); h.removeAttribute("role"); h.removeAttribute("data-h1"); });
  if (v === "home") return;
  const sec = document.getElementById(v), cands = sec ? [...sec.querySelectorAll(".head h2, #result .tname, .ev-title, .gp-top > h3")] : [];
  const h = cands.find((x) => x.offsetParent !== null);
  if (h) { h.setAttribute("role", "heading"); h.setAttribute("aria-level", "1"); h.setAttribute("data-h1", ""); }
  // under that, the page's own headings step down one level at a time (h3 → 2, h4 → 3), so a screen reader's outline has no gaps
  if (h && sec) {
    if (h.tagName === "H3") { sec.querySelectorAll("h3:not([data-h1])").forEach((x) => x.setAttribute("aria-level", "2")); sec.querySelectorAll("h4").forEach((x) => x.setAttribute("aria-level", "2")); }
    else { sec.querySelectorAll("h3:not([data-h1])").forEach((x) => x.setAttribute("aria-level", "2")); sec.querySelectorAll("h4").forEach((x) => x.setAttribute("aria-level", "3")); }
  }
}
function setView(v) {
  if (v === "home" && !photo.getAttribute("src")) photo.src = heroFrame.img;
  if (v === "labs") { revealRead(); labsPage(); }
  if (v === "home") window.__startReplay?.();
  if (document.body.dataset.view === v) return;
  document.body.dataset.view = v;
  document.querySelectorAll(".nav a.l, .nav-sm a").forEach((a) => { const on = viewOf(a.getAttribute("href").slice(1)) === v && v !== "home" /* the front page, replay included, marks nothing */; on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  // the section on screen carries the page's main heading (the front page's is the hero's h1)
  markHeading(v);
  { const row = document.querySelector(".nav-sm"), cur = row?.querySelector('a[aria-current="page"]');
    if (row && cur) row.scrollLeft = Math.max(0, cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2); }
  window.scrollTo(0, 0);
}
// the last plan, event or team you opened, offered on the home page next time
function rememberPlace(h) {
  const lab = h.startsWith("plan-") ? (() => { const [a, b2, c, d] = h.slice(5).toUpperCase().split("-"); return d ? `the plan for ${a} & ${b2} vs ${c} & ${d}` : null; })()
    : h.startsWith("event-") ? (() => { const [, eid, ...r] = h.split("-"); const ev = OFF.events[eid]; return ev ? `${ev.short.replace(/ \(Fall 2026\)$/, "")}${r.join("-") ? ` for ${r.join("-").toUpperCase()}` : ""}` : null; })()
    : h.startsWith("team-") && h.length > 5 ? `${h.slice(5).toUpperCase()}'s team page`
    : h.startsWith("compare-") ? `comparing ${h.slice(8).toUpperCase().split("~")[0].split("-").join(", ")}` : null;
  if (lab) try { localStorage.setItem("vv-last", JSON.stringify({ h, lab })); } catch {}
}
{ try { const L = JSON.parse(localStorage.getItem("vv-last") || "null"); const el = document.getElementById("h-resume");
  if (L && el) { el.innerHTML = `Pick up where you left off: <a href="#${esc(L.h)}">${esc(L.lab)}</a>`; el.hidden = false; } } catch {} }
var tsWaiting = false;
// a title per page, so browser tabs, history and shared links say what they are
function pageTitle(h) {
  const base = "vexvision";
  if (h.startsWith("plan-")) { const [a, b2, c, d] = h.slice(5).toUpperCase().split("-"); return d ? `${a} & ${b2} vs ${c} & ${d} · Game plan · ${base}` : `Game plan · ${base}`; }
  if (h.startsWith("event-")) { const [, eid, ...r] = h.split("-"); const ev = OFF.events[eid]; return ev ? `${ev.short.replace(/ \(Fall 2026\)$/, "")}${r.join("-") ? ` for ${r.join("-").toUpperCase()}` : ""} · Event prep · ${base}` : `Event prep · ${base}`; }
  if (/^(team|report)-./.test(h)) return `${h.replace(/^(team|report)-/, "").toUpperCase()} · ${base}`;
  if (h.startsWith("compare-")) return `${h.slice(8).toUpperCase().split("~")[0].split("-").join(" vs ")} · Compare · ${base}`;
  if (h.startsWith("watch=")) return `Replay · ${base}`;
  return { teams: `Teams · ${base}`, plan: `Game plan · ${base}`, prep: `Event prep · ${base}`, read: `Read a frame · Labs · ${base}`, labs: `Labs · ${base}` }[h] || "vexvision: VEX Override scouting from the stream";
}
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  rememberPlace(h); document.title = pageTitle(h);
  setView(viewOf(h));
  // team, event and plan pages read the scouting reports: until they land, say so rather than draw a page with gaps
  if (!window.__tsReady && (/^(team-.|report-.|event-|plan-|compare-)/.test(h) || h === "teams")) {
    tsWaiting = true;
    const out = h.startsWith("event-") ? $("#prep-out") : h.startsWith("plan-") ? document.getElementById("plan-out") : $("#result");
    if (out) out.innerHTML = `<p class="scout-note">Loading the scouting data…</p>`;
    return;
  }
  document.body.dataset.print = h.startsWith("event-") ? "prep" : h.startsWith("team-") || h.startsWith("report-") ? "teams" : h.startsWith("plan-") ? "plan" : "";
  if (h.startsWith("watch=")) { const w = watchOf(h); if (w) { setTimeout(toStage, 300); if (rpReady) loadReplay(w.id, false, w.t); return; } }
  if (h.startsWith("plan-")) { const [a, b, c, d] = h.slice(5).toUpperCase().split("-"); showPlan(a, b, c, d); land(document.getElementById("plan")); return; }
  if (h.startsWith("event-")) { const [, eid, ...rest] = h.split("-"); showEvent(eid, rest.join("-").toUpperCase() || null); land($("#prep")); return; }
  if (h.startsWith("compare-")) { const [list, forT] = h.slice(8).toUpperCase().split("~"); const me = forT || (() => { try { return localStorage.getItem("vv-me") || "2360A"; } catch { return "2360A"; } })(); compareTeams(list.split("-"), me); land($("#result")); return; }
  if (h.startsWith("report-") && h.length > 7) { const id = h.slice(7).toUpperCase(); q.value = id; showReport(id); land($("#result")); return; }
  if (h.startsWith("team-") && h.length > 5) { const id = h.slice(5).toUpperCase(); q.value = id; sugg.classList.remove("open"); showTeam(id); land($("#result")); return; }
  if (h === "teams" || h === "team-" || h === "report-") { q.value = ""; teamsHome(); }
  if (h === "read") setTimeout(() => $("#read").scrollIntoView(), 0);   // old links to Read a frame land on it inside Labs
}
{
  window.VV = { revealRead, matchRecap, toStage: () => toStage(), STARS, nextEv: () => cornfield, metBefore, evKey, lossesBlock, lossTip, matchBrief, foldWhy, togglePlan, fightLine, UI, UI_SET, TRY, PHONE, UI_AREAS, ALT, $, esc, OFF, REP, TS, IDX, IDXM, NOREP, NOTES, TAKEN, T, frames, evList, ord, pct, bar, tlink, shortEv, evName, evDate, rank, nOn, thumb, watchSpr,
    teamRows, coverage, reportParts, matchList, sideLine, scoutBlock, officialBlock, noteBox, watchouts, teamCard, planBlock, jumpStrip, matchView, evMatches, pickTable, pickFit, mixScores, autonClash,
    showTeam, showReport, sentenceFor, lead, fromN, watchBtn, repAvg, GKEY, PICK_SORTS, fillEvents, pickMatch, where, statsLink, yt, ytAt, drawNew: () => drawNew(), loadReplay: (...a) => loadReplay(...a), rpThumb: (x) => thumb(TH?.map?.[x.id] ? x.id : x.video) };
  try { await import("./options.js"); } catch (e) { console.error(e); }
  alt("read")?.();
  fillEvents(); if (cornfield && !location.hash.startsWith("#event-")) $("#prep-ev").value = cornfield[0];
}
addEventListener("hashchange", () => { route(); setTimeout(markHeading, 0); }); route(); setTimeout(markHeading, 0);
// team stats: fill TS in place (other modules hold the same object), then redraw a team page that was waiting for it
// TS_READY: fill TS in place (other modules hold the same object), then redraw a page that uses it, keeping the scroll
P_REP.then((r) => {
  if (!r || !Object.keys(r).length) {   // no reports at all (offline on a first visit): say so instead of drawing every team as unscouted
    for (const el of [$("#result"), $("#prep-out"), document.getElementById("plan-out")]) if (el && /Loading the scouting/.test(el.textContent)) el.innerHTML = `<p class="scout-note">Couldn't load the scouting data. Check the connection and reload the page.</p>`;
    return;
  }
  Object.assign(REP, r || {});
  for (const t of Object.keys(REP)) Object.defineProperty(REP[t], "matches", { get: () => matchesOf(t), configurable: true, enumerable: false });
  window.__tsReady = true; PREC.clear(); VREC.clear();   // __tsReady: the reports are in
  { const dl = document.getElementById("plan-teams"); if (dl) dl.innerHTML = [...new Set([...Object.keys(OFF.teams || {}), ...Object.keys(REP)])].sort().map((n) => `<option value="${esc(n)}">`).join(""); }
  if (tsWaiting) { tsWaiting = false; route(); setTimeout(markHeading, 0); }
  // the Event prep page drawn at load for your next event: draw it again now that the data is all here
  else if (!location.hash.startsWith("#event-") && cornfield && !(document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) { const y = scrollY; let me = "2360A"; try { me = localStorage.getItem("vv-me") || me; } catch {} showEvent(cornfield[0], me); if (document.body.dataset.view === "prep") scrollTo({ top: y, behavior: "instant" }); } });
/* on event day: while Event prep is open, pick up new official results (the site refreshes them about every 20 minutes)
   and redraw the page in place, keeping where you were scrolled and anything marked as picked */
{
  let busy = false;
  // only for the event on screen, and only around its date (a league stays "live" for months)
  const live = () => { const e = OFF.events[$("#prep-ev")?.value]; return !!e && (e.status === "live" || e.status === "upcoming") && Math.abs(new Date(e.date) - Date.now()) < 2 * 864e5; };
  async function freshen() {
    if (!window.__tsReady) return;   // the pages it redraws need the scouting data
    if (busy || document.visibilityState !== "visible" || document.body.dataset.view !== "prep" || !live()) return;
    busy = true;
    try {
      const r = await fetch("data/official.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
      const N = await r.json(); if (!N?.fetched || N.fetched === OFF.fetched) return;
      Object.assign(OFF, N); PREC.clear(); VREC.clear(); BUZZ_LG = null;   // records and baselines read the results: work them out again
      const ev = $("#prep-ev").value, me = $("#prep-team").value.trim().toUpperCase() || null;
      if (!OFF.events[ev] || document.activeElement?.closest?.("#prep-out input, #prep-out textarea, #prep-out select")) return;
      const y = scrollY, sort = curSort(); showEvent(ev, me); scrollTo({ top: y, behavior: "instant" });
      document.querySelector(`.pick-sort button[data-sort="${sort}"]`)?.click();
      const n = document.createElement("div"); n.className = "fresh"; n.setAttribute("role", "status");
      n.textContent = `Results updated ${new Date(OFF.fetched).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
      document.body.append(n); setTimeout(() => n.remove(), 5000);
    } catch {} finally { busy = false; }
  }
  setInterval(freshen, 4 * 60e3);
  document.addEventListener("visibilitychange", freshen);
}
if (!window.__tsReady && $("#prep-out") && !$("#prep-out").innerHTML) $("#prep-out").innerHTML = `<p class="scout-note">Loading the scouting data…</p>`;
if (window.__tsReady && !location.hash.startsWith("#event-") && cornfield) { let me = "2360A"; try { me = localStorage.getItem("vv-me") || me; } catch {} showEvent(cornfield[0], me); }
/* turning a tablet or narrowing a window across the phone width swaps the event prep, pick list and team layouts in place */
const relayout = () => {
  setUI(); const ev = $("#prep-ev").value, me = $("#prep-team").value.trim().toUpperCase(); fillEvents(); $("#prep-ev").value = ev;
  const h = location.hash.slice(1);
  if (!window.__tsReady) return;
  if (/^(event|team|report)-/.test(h)) route(); else if (OFF.events[ev] && $("#prep-out").innerHTML) showEvent(ev, me || null);
};
PHONE.addEventListener("change", relayout); NARROW.addEventListener("change", relayout);
const rpRoot = document.getElementById("rp");
/* the original YouTube video in place of the 3D view, from the same moment of the match, with the data on top of it:
   robot tags, each Toggle's owner, the Midfield count and steals, all following the video's own clock (YouTube's
   player API reports where the video is). The 3D view stays one tap away. */
let ytApi = null;
const loadYT = () => ytApi ||= new Promise((res, rej) => {
  if (window.YT?.Player) return res(window.YT);
  const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT); };
  const sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; sc.onerror = () => { ytApi = null; rej(new Error("YouTube player API didn't load")); }; document.head.appendChild(sc);
});
let ytPlayer = null;
function showReal(on) {
  const box = rpRoot.querySelector(".rp-yt"), b = rpRoot.querySelector(".rp-real");
  if (!box || !b) return;
  const wrap = rpRoot.querySelector(".rp-wrap"); wrap?.classList.toggle("real", !!on); rpRoot.classList.toggle("vmode", !!on);
  if (!on) { current?.setVideo?.(null); try { ytPlayer?.destroy?.(); } catch {} ytPlayer = null; box.hidden = true; box.innerHTML = ""; b.setAttribute("aria-pressed", "false"); b.textContent = "Video with data"; return; }
  const [vid, s0] = JSON.parse(b.dataset.yt);
  const off = current?.videoOffset ?? s0 + 3, at = Math.max(0, Math.round(off + (current?.t ?? 0)));
  current?.setPlaying?.(false);
  box.innerHTML = `<div class="rp-vbox"><iframe id="rp-ytf" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?start=${at}&autoplay=1&rel=0&enablejsapi=1&playsinline=1&origin=${encodeURIComponent(location.origin)}" title="The match on YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe><div class="rp-vo" aria-hidden="true"></div></div>`;
  box.hidden = false; b.setAttribute("aria-pressed", "true"); b.textContent = "Back to 3D";
  const vo = box.querySelector(".rp-vo"), frame = box.querySelector("iframe"), mine = frame;
  let last = at, lastAt = performance.now(), playingV = true;
  // until the player API answers, guess the clock from the start time
  current?.setVideo?.({ off, el: vo, get: () => (playingV ? last + (performance.now() - lastAt) / 1000 : last),
    seek: (sec, go) => { last = Math.max(0, sec); lastAt = performance.now(); try { ytPlayer?.seekTo?.(last, true); if (go) ytPlayer?.playVideo?.(); } catch {} } });
  loadYT().then((YT) => {
    if (box.querySelector("iframe") !== mine) return;
    ytPlayer = new YT.Player(frame, { events: {
      onReady: () => {},
      onStateChange: (e) => { playingV = e.data === 1; last = ytPlayer.getCurrentTime?.() ?? last; lastAt = performance.now(); },
    } });
    const tick = () => { if (box.querySelector("iframe") !== mine || !ytPlayer) return; const v = ytPlayer.getCurrentTime?.(); if (typeof v === "number" && v > 0) { last = v; lastAt = performance.now(); } setTimeout(tick, 250); };
    tick();
  }).catch(() => { /* no API: the guessed clock still moves the data roughly in step */ });
}
const rpPref = () => { try { return localStorage.getItem("vv-rpmode") || "video"; } catch { return "video"; } };
document.addEventListener("click", (e) => { const b = e.target.closest(".rp-real"); if (!b) return; const on = b.getAttribute("aria-pressed") !== "true"; try { localStorage.setItem("vv-rpmode", on ? "video" : "3d"); } catch {} showReal(on); });
/* one line on what decided a replayed match: the score, Toggles that changed hands and held, and the Midfield count */
/* across every replay: how often the losing / winning alliance ended with one of its own Toggles in the other colour */
var BUZZ_LG = null;   // var, not let: pages can render before this line runs
function buzzLeague() { return BUZZ_LG ||= (() => { const W = { red: ["S", "W"], blue: ["N", "E"] }, c = { win: [0, 0], loss: [0, 0] };
  for (const x of IDX) { const o = OFF.matches?.[x.id]; if (!x.bz || !o || o.rs == null || (!o.rs && !o.bs) || o.rs === o.bs) continue;
    for (const A of ["red", "blue"]) { const O = A === "red" ? "blue" : "red", ts = W[A].map((w) => x.bz.t[w]).filter(Boolean); if (!ts.length) continue;
      const k = (o.rs > o.bs) === (A === "red") ? "win" : "loss"; c[k][1]++; if (ts.some((t) => t[0] === O)) c[k][0]++; } }
  return { win: c.win[1] ? c.win[0] / c.win[1] : null, loss: c.loss[1] ? c.loss[0] / c.loss[1] : null, n: c.win[1] + c.loss[1] }; })(); }
/* after a match: what the camera saw at the buzzer for your alliance (Event prep, played matches) */
function matchRecap(ev, m, me) {
  const x = IDX.find((y) => evKey(y.event) === evKey(ev.short) && y.match === m.m && y.bz);
  if (!x) return "";
  const A = (x.red || []).includes(me) ? "red" : (x.blue || []).includes(me) ? "blue" : null; if (!A) return "";
  const O = A === "red" ? "blue" : "red", W = { red: [["S", "bottom"], ["W", "left"]], blue: [["N", "bottom"], ["E", "left"]] };
  const clock = (l) => `${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")} left`;
  const bits = []; let steal = null, any = false;
  for (const [w, name] of W[A]) { const t = x.bz.t[w]; if (!t) continue; any = true;
    if (t[0] === O) { bits.push(`your ${name} Toggle ended ${O}${t[1] != null ? `, taken with ${clock(t[1])}` : ""}`); if (t[2] != null && steal == null) steal = t[2]; }
    else if (t[0] === A) bits.push(`your ${name} Toggle held`); else bits.push(`your ${name} Toggle wasn't set`); }
  for (const [w, name] of W[O]) { const t = x.bz.t[w]; if (!t) continue; any = true;
    if (t[0] === A) { bits.push(`you held their ${name} Toggle`); if (t[2] != null && steal == null) steal = t[2]; } }
  if (x.bz.m) { const [r, b] = x.bz.m, mine = A === "red" ? r : b, th = A === "red" ? b : r; if (mine || th) bits.push(`Midfield at the end: you ${mine}, them ${th}`); }
  if (!any) bits.push("the camera couldn't read the Toggles at the end");
  // what that was worth, in points, against the official result
  let worth = "";
  if (m.rs != null && (m.rs || m.bs)) {
    const P = buzzPts(x, A, me), my = A === "red" ? m.rs : m.bs, th = A === "red" ? m.bs : m.rs, gap = Math.abs(my - th);
    if (my < th && my > 0 && P.lost) worth = ` That cost about ${P.lost} points${P.guess ? " (one count is your usual figure)" : ""}; you lost by ${gap}, ${P.lost >= gap ? "so <b>holding the buzzer would have won it</b>" : "so it wasn't the whole story"}.`;
    else if (my > th && P.won) worth = ` That was worth about ${P.won} points to you; you won by ${gap}${P.won >= gap ? ", so <b>it decided the match</b>" : ""}.`;
    else if (my > th && P.lost && P.lost >= gap) worth = ` That put about ${P.lost} points at risk against a ${gap}-point win: closer than the score looks.`;
  }
  return `<p class="pm-recap"><b>At the buzzer, as far as the camera can tell:</b> ${esc(bits.join("; "))}.${worth} ${watchBtn(x, steal != null ? Math.max(0, steal - 6) : null, steal != null ? "Watch the Toggle change" : "Watch the match")}</p>`;
}
/* how a team's losses on video ended, from the buzzer summary in index.json: its own Toggles, theirs, the Midfield */
setInterval(() => document.querySelectorAll("[data-ago]").forEach((e) => (e.textContent = checkedAgo(e.dataset.ago))), 60e3);
// "12 min ago" for the last few hours (what matters on event day), the date and time after that
function checkedAgo(iso) {
  const d = new Date(iso), m = Math.round((Date.now() - d) / 60000);
  if (m >= 0 && m < 60) return m <= 1 ? "just now" : `${m} min ago`;
  if (m >= 60 && m < 6 * 60) return `${Math.round(m / 60)} h ago`;
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
// "Sat, Jan 30 · in 6 weeks" for an event date (ISO in the data); falls back to the raw text
function evDay(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); if (!m) return d || "";
  const t = new Date(+m[1], +m[2] - 1, +m[3]), now = new Date(); now.setHours(0, 0, 0, 0);
  const days = Math.round((t - now) / 864e5);
  const day = t.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", ...(t.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
  const rel = days === 0 ? "today" : days === 1 ? "tomorrow" : days > 1 && days < 14 ? `in ${days} days` : days >= 14 && days < 120 ? `in ${Math.round(days / 7)} weeks` : "";
  return rel ? `${day} · ${rel}` : day;
}
function lossesBlock(id) {
  const WALL = { red: [["S", "bottom"], ["W", "left"]], blue: [["N", "bottom"], ["E", "left"]] };
  const clock = (l) => `${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")} left`;
  const rows = [], tally = { lost: 0, unset: 0, mid: 0, read: 0 }, wins = { lost: 0, read: 0 };
  for (const x of IDX) {
    if (!x.bz) continue;
    const A = (x.red || []).includes(id) ? "red" : (x.blue || []).includes(id) ? "blue" : null; if (!A) continue;
    const o = OFF.matches?.[x.id]; if (!o || o.rs == null || (!o.rs && !o.bs)) continue;
    const O = A === "red" ? "blue" : "red", my = o[A === "red" ? "rs" : "bs"], th = o[A === "red" ? "bs" : "rs"];
    if (my > th) { // wins, to compare against: did it still end with one of its own Toggles in their colour?
      const ts = WALL[A].map(([w]) => x.bz.t[w]).filter(Boolean); if (ts.length) { wins.read++; if (ts.some((t) => t[0] === O)) wins.lost++; } }
    if (my >= th) continue;
    const bits = []; let steal = null, any = false;
    for (const [w, name] of WALL[A]) { const t = x.bz.t[w]; if (!t) continue; any = true;
      if (t[0] === O) { bits.push(`its ${name} Toggle ended ${O}${t[1] != null ? `, taken with ${clock(t[1])}` : ""}`); if (t[2] != null && !steal) steal = t[2]; }
      else if (t[0] !== A) bits.push(`its ${name} Toggle wasn't set at the buzzer`); }
    for (const [w, name] of WALL[O]) { const t = x.bz.t[w]; if (t) { any = true; if (t[0] === A) bits.push(`it held their ${name} Toggle`); } }
    let midLost = false;
    if (x.bz.m) { const [r, b] = x.bz.m, mine = A === "red" ? r : b, theirs = A === "red" ? b : r;
      if (theirs > mine) { midLost = true; bits.push(`they had more robots in the Midfield (${theirs} to ${mine})`); } }
    if (any) tally.read++;
    if (bits.some((b) => b.includes("ended " + O))) tally.lost++;
    if (bits.some((b) => b.includes("wasn't set"))) tally.unset++;
    if (midLost) tally.mid++;
    if (!any) bits.push("the camera couldn't read the Toggles at the end");
    const P = buzzPts(x, A, id), gap = th - my;
    const worth = my > 0 && P.lost ? ` About ${P.lost} points rode on the buzzer against it${P.guess ? " (partly from its usual counts)" : ""}${P.lost >= gap ? `, more than the ${gap} it lost by` : ""}.` : "";
    rows.push({ x, my, th, bits, steal, worth, ev: evName(x.event || "") });
  }
  if (!rows.length) return null;
  rows.sort((a, b) => evDate(b.x.event).localeCompare(evDate(a.x.event)) || rank(a.x.match) - rank(b.x.match));
  const n = rows.length, parts = [];
  if (tally.lost) parts.push(`ended with one of its own Toggles in the other colour in ${tally.lost}`);
  if (tally.mid) parts.push(`lost the Midfield count in ${tally.mid}`);
  if (tally.unset) parts.push(`left a Toggle unset in ${tally.unset}`);
  let offL = 0; for (const e of Object.values(OFF.events || {})) for (const m of e.matches || []) { if (m.rs == null || (!m.rs && !m.bs)) continue;
    const sd = m.r.includes(id) ? "r" : m.b.includes(id) ? "b" : null; if (sd && (sd === "r" ? m.rs < m.bs : m.bs < m.rs)) offL++; }
  const sub = `${n} loss${n === 1 ? "" : "es"} on video${offL > n ? ` of ${offL} official` : ""}`;
  const lead = parts.length ? `<p class="sp-lead">Of ${id}'s ${n} loss${n === 1 ? "" : "es"} on video, it ${parts.join(", ")}${tally.read < n ? (tally.read ? ` (the camera could read the Toggles at the buzzer in only ${tally.read} of them)` : ` (the camera couldn't read the Toggles at the buzzer in any of them)`) : ""}.${wins.read >= 3 ? ` In its wins that happened ${wins.lost ? `${wins.lost} of ${wins.read} times` : `in none of ${wins.read}`}${n >= 3 && tally.read >= 3 && tally.lost / tally.read >= wins.lost / wins.read + 0.25 ? `, so losing a Toggle goes with its losses far more than its wins: make it defend them` : ""}.` : ""}${n < 3 ? " Only a few losses, so read these one by one." : ""}${(() => { const B = buzzLeague(); return B.loss != null ? ` Across every replay, losing alliances ended with a Toggle of their own in the other colour ${pct(B.loss)} of the time and winners ${pct(B.win)}.` : ""; })()}</p>` : `<p class="sp-lead">${n} loss${n === 1 ? "" : "es"} on video, and nothing the camera read at the buzzer (Toggles, Midfield) went against it, so they came down to scoring.</p>`;
  const html = `${lead}<ul class="loss-list">${rows.map((r) => `<li><b>${esc(r.x.match)}</b> <span class="mute">${esc(r.ev.replace(/ Signature$/, ""))}</span> · lost ${r.my}–${r.th}<br>${r.bits.length ? esc(r.bits.join("; ").replace(/^./, (c) => c.toUpperCase())) + "." : "Nothing the camera read at the buzzer went against it."}${esc(r.worth || "")} ${watchBtn(r.x, r.steal != null ? Math.max(0, r.steal - 6) : null, r.steal != null ? "Watch the steal" : "Watch")}</li>`).join("")}</ul>`;
  return { sub, html, n, tally, wins };
}
// one line for a match plan: how this opponent's losses ended, when there's a clear pattern
function lossTip(n) {
  const L = lossesBlock(n); if (!L || L.n < 3) return null;
  const { tally: t, wins: w } = L;
  if (t.read >= 3 && w.read >= 3 && t.lost / t.read >= w.lost / w.read + 0.25) return `One of its own Toggles ended in the other colour in ${t.lost} of its ${t.read} losses on video, but ${w.lost ? `only ${w.lost} of its ${w.read} wins` : `in none of its ${w.read} wins`}, so make it defend its Toggles.`;
  return null;
}
function storyOf(R) {
  const o = OFF.matches?.[R.id], drv = R.driver ?? 15, end = drv + 105, bits = [];
  const clock = (t) => { const c = Math.max(0, Math.round(t <= 15 ? t : 15 + (t - drv))), l = Math.max(0, 120 - c); return `${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")} left`; };
  const WN = { S: ["red", "bottom"], W: ["red", "left"], N: ["blue", "bottom"], E: ["blue", "left"] }, Cap = (x) => x[0].toUpperCase() + x.slice(1);
  const result = o && o.rs != null ? (o.rs === o.bs ? `It finished tied at ${o.rs} (official result).` : `${o.rs > o.bs ? "Red" : "Blue"} won ${Math.max(o.rs, o.bs)}–${Math.min(o.rs, o.bs)} (official result).`) : "";
  for (const [q, ser] of Object.entries(R.toggles || {})) {
    const ss = ser.filter(([t]) => t <= end); if (!ss.length || !WN[q]) continue;
    const [own, wall] = WN[q], last = ss[ss.length - 1][1];
    if ((last === "red" || last === "blue") && last !== own) {
      let k = ss.length - 1; while (k > 0 && ss[k - 1][1] === last) k--;
      bits.push(`${Cap(own)}'s ${wall} Toggle ended ${last}${k > 0 && ss[k][0] > drv ? `, taken with ${clock(ss[k][0])}` : ""}, so every yellow half in that quadrant counted for ${last}.`);
    } else if (last !== own && last !== "red" && last !== "blue") bits.push(`${Cap(own)}'s ${wall} Toggle wasn't set at the buzzer, so its quadrant's yellows counted for nobody.`);
  }
  const cnt = { red: 0, blue: 0 };
  for (const r of R.robots || []) { const p = r.path.filter((x) => x[0] <= end).pop(); if (p && p[0] >= end - 10 && Math.abs(p[1]) + Math.abs(p[2]) <= 0.6096) cnt[r.alliance]++; }
  if (cnt.red || cnt.blue) bits.push(`Midfield at the buzzer: red ${cnt.red}, blue ${cnt.blue}, so the Center Goal's yellows went to ${cnt.red === cnt.blue ? "nobody" : cnt.red > cnt.blue ? "red" : "blue"}.`);
  return bits.length ? `${result ? result + " " : ""}At the buzzer, as far as the camera can tell: ${bits.join(" ")}` : "";
}
rpRoot.addEventListener("replay-meta", (e) => { const R = e.detail;
  { const st = document.getElementById("rp-story"), txt = storyOf(R); if (st) { st.textContent = txt; st.hidden = !txt; } }
  document.getElementById("rp-sub").innerHTML = `${esc(R.match)} at ${esc(R.event)}: <span style="color:var(--red)">${R.red.join(" &amp; ")}</span> vs <span style="color:var(--blue)">${R.blue.join(" &amp; ")}</span>, followed for the whole match from one YouTube video.${R.stills && R.stills.n ? " The broadcast plays in the corner with the same four robots marked, so you can check it against the real thing." : ""}${R.robots.some((r) => r.named === false) ? " Robot plates are too small to read on this stream, so partners we can't tell apart are shown as Red 1 and Red 2." : ""}${(() => { const y = IDX.find((x) => x.id === R.id)?.yt; return y ? ` <a class="rp-fix" href="https://www.youtube.com/watch?v=${encodeURIComponent(y[0])}&t=${y[1]}s" target="_blank" rel="noopener">Watch autonomous on YouTube</a> ·` : ""; })()} <a class="rp-fix" href="${fixLink(R)}" target="_blank" rel="noopener">Wrong team on a robot? Tell us</a>`; });
/* a prefilled GitHub issue: which match, what the replay shows, and room to say what's wrong */
function fixLink(R) {
  const k = { red: 0, blue: 0 };
  const who = (R.robots || []).map((r) => { const a = r.alliance === "blue" ? "blue" : "red"; k[a]++;
    return `- ${a === "blue" ? "Blue" : "Red"} ${k[a]}: ${r.named ? r.team : `not named (${(R[a] || []).join(" or ")})`}`; }).join("\n");
  const body = `Match: ${R.match} at ${R.event} (${R.id})\n\nWhat the replay shows:\n${who}\n\nWhat's wrong (for example "the robot marked 2360A is really 2360C", and the time in the match if it helps):\n\n`;
  return `https://github.com/s1g6r/vexvision/issues/new?title=${encodeURIComponent(`Wrong robot name: ${R.match}, ${R.event}`)}&body=${encodeURIComponent(body)}`;
}
let current = null;
var curReplay = null, rpReady = false;
// bring the replay field itself into view, just under the menu (not the section's heading and picker above it)
function toStage() { const st = rpRoot.querySelector(".rp-stage") || rpRoot;
  scrollTo({ top: st.getBoundingClientRect().top + scrollY - document.getElementById("nav").getBoundingClientRect().bottom - (innerWidth <= 640 ? 50 : 12), behavior: "instant" }); }
function watchOf(h) { if (!h.startsWith("watch=")) return null; const p = new URLSearchParams(h), id = p.get("watch"), t = p.get("t");
  return id && IDX.some((x) => x.id === id) ? { id, t: t != null && isFinite(+t) ? +t : null } : null; }
// a link that opens this replay at this second: #watch=<id>&t=<replay seconds>
document.querySelector(".rp-link")?.addEventListener("click", async (e) => {
  const b = e.currentTarget; if (!curReplay || !current) return;
  const url = `${location.origin}${location.pathname}#watch=${encodeURIComponent(curReplay)}&t=${Math.max(0, Math.round(current.t))}`;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: "vexvision replay", url }); return; } catch (err) { if (err?.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; } catch { history.replaceState(null, "", url); b.textContent = "Copy it from the address bar"; }
  setTimeout(() => (b.textContent = "Share this moment"), 2200);
});
// keyboard, while the replay is on screen: Space plays or pauses, the arrow keys step 5 seconds
addEventListener("keydown", (e) => {
  if (!current || document.body.dataset.view !== "home" || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.("input, textarea, select, button, a, [contenteditable]")) return;
  const r = rpRoot.querySelector(".rp-stage")?.getBoundingClientRect(); if (!r || r.bottom < 80 || r.top > innerHeight - 80) return;
  if (e.key === " ") { e.preventDefault(); rpRoot.querySelector(".rp-play")?.click(); }
  else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); current.seek(Math.max(-2, current.t + (e.key === "ArrowRight" ? 5 : -5))); }
});
async function loadReplay(id, autoplay, start = null, mode = null) {
  curReplay = id;
  if (current) { current.destroy(); const c = rpRoot.querySelector("canvas"), n = c.cloneNode(); c.replaceWith(n); }
  rpRoot.querySelector(".rp-play").replaceWith(rpRoot.querySelector(".rp-play").cloneNode(true));
  rpRoot.querySelectorAll(".rp-view button, .rp-speed button, .rp-heat").forEach((b) => b.replaceWith(b.cloneNode(true)));
  rpRoot.querySelector(".rp-range").replaceWith(rpRoot.querySelector(".rp-range").cloneNode(true));
  document.querySelectorAll("#rp-list button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.id === id));
  const pk = IDX.find((x) => x.id === id)?.pack;
  showReal(false);
  const yt = IDX.find((x) => x.id === id)?.yt;
  const rb = rpRoot.querySelector(".rp-real"); rb.hidden = !yt; rb.dataset.yt = yt ? JSON.stringify(yt) : ""; if (rb.getAttribute("aria-pressed") !== "true") rb.textContent = "Video with data";
  const SCORING = await (window.__scoring ??= fetch("data/scoring.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  const no3dNote = () => { const st = rpRoot.querySelector(".rp-stage"); if (st && !st.querySelector(".rp-no3d")) st.insertAdjacentHTML("afterbegin", `<p class="rp-no3d">This browser couldn't start the 3D field, so replays can't play here. Everything else on the site works.</p>`); };
  if (document.documentElement.classList.contains("no3d")) return no3dNote();
  const { mountReplay } = await import("./replay.js");
  try { current = await mountReplay(rpRoot, pk ? `data/replays/pack/${pk}.json#${id}` : `data/replays/${id}.json`, { reduced, autoplay, start, scoring: SCORING[id] || null, names: Object.fromEntries(Object.entries(OFF.teams || {}).map(([k, v]) => [k, v.name])) }); } catch (e) { if (!/webgl/i.test(String(e?.message || e))) throw e; current = null; no3d(e); no3dNote(); return; }
  // opened from a Watch button: the real video with the data on top if this match has one, unless you last chose 3D
  if (autoplay && yt && current && curReplay === id && (mode === "video" || (mode !== "3d" && rpPref() === "video"))) showReal(true);
}
Promise.resolve(IDX).then((idx) => {
  const good = idx.filter((x) => !x.error && x.replay !== false && x.calibrated >= 0.6 && x.seen >= 0.6);
  // Matches we could put names on come first: eliminations before qualifications.
  const rank = (x) => (/^SF|^Final/.test(x.match || "") ? 0 : /^QF/.test(x.match || "") ? 1 : /^R16/.test(x.match || "") ? 2 : 3);
  const ours = (x) => ((x.red || []).concat(x.blue || [])).includes("2360A") ? 0 : 1;
  const named = good.filter((x) => (x.sure || 0) >= 2).sort((a, b) => (b.sure || 0) - (a.sure || 0) || ours(a) - ours(b) || rank(a) - rank(b));
  const rest = good.filter((x) => (x.sure || 0) < 2 && x.video !== "FSpOd3gBuqM");
  const list = [...named, { id: "q19", event: "Great Planes Signature", match: "Qual 19", video: "FSpOd3gBuqM" }, ...rest];
  const first = list[0].id, w = watchOf(location.hash.slice(1));
  rpReady = true;
  // the first replay (big broadcast stills and its own 3D view) is only built when the front page is on screen: right away
  // when the site opens there or on a shared moment, otherwise the first time you go to it (setView). A Watch button
  // that loads its own replay in the same moment wins (curReplay is set before this timeout runs)
  const homeish = (h) => !h || h === "replay" || h.startsWith("watch=");
  let started = false;
  const start = () => { if (started) return; started = true; setTimeout(() => { if (curReplay) return; (w ? loadReplay(w.id, false, w.t) : loadReplay(first)).catch((e) => console.error(e)); }, 0); };
  window.__startReplay = start;
  if (homeish(location.hash.slice(1)) || document.body.dataset.view === "home") start();
  const el = document.getElementById("rp-list");
  if (alt("rp")) { alt("rp")(el, list, loadReplay, first); return; }
  if (list.length > 1) {
    el.innerHTML = list.map((x) => `<button type="button" data-id="${x.id}" aria-pressed="${x.id === first}">${thumb(TH?.map?.[x.id] ? x.id : x.video)}<span><b>${esc(x.match || "Match")}</b><span>${esc((x.event || "").replace(/ Signature$/, "").replace(/^Illini /, "").replace(/ \(Fall 2026\)$/, ""))}</span></span></button>`).join("");
    el.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => loadReplay(b.dataset.id, true)));
    watchSpr(el);
  }
});
watchSpr(document);
// the offline copy is saved only once the page has what it needs: installing it downloads every data file again, which on a
// first visit over slow wifi would compete with the files the page is still waiting for
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  const reg = () => navigator.serviceWorker.register("sw.js").catch(() => {});
  // the team files this visit fetched before the offline copy took over: save them too, so "open it the night before"
  // covers your event's teams (once it has taken over, it saves what the page fetches by itself)
  navigator.serviceWorker.ready.then((r) => { if (LOADED.size) r.active?.postMessage({ cache: [...LOADED] }); }).catch(() => {});
  if (navigator.serviceWorker.controller) reg();   // already installed: just check for an update
  else P_REP.then(() => setTimeout(reg, 3500));
}
window.__ready = true; window.done = true;
