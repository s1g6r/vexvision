// Full-match replay: the tracked robots drive around the 3D field in time with
// the broadcast, which plays as stills in the corner with the same robots marked.
import { createField } from "./field3d.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const AUTON = 15;

function sample(path, t) {                          // binary search + linear interpolation
  let lo = 0, hi = path.length - 1;
  if (t <= path[0][0]) return path[0];
  if (t >= path[hi][0]) return path[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m][0] <= t) lo = m; else hi = m; }
  const a = path[lo], b = path[hi], k = (t - a[0]) / (b[0] - a[0] || 1);
  let dh = b[3] - a[3]; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
  return [t, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + dh * k, k < 0.5 ? a[4] : b[4]];
}
function camAt(cams, t) {
  let best = cams[0];
  for (const c of cams) { if (c[0] <= t) best = c; else break; }
  return best;
}
const zoneName = (x, y) => Math.abs(x) + Math.abs(y) <= 0.6096 ? "Midfield" : (x + y < 0 ? "Red side" : "Blue side");

const PACKS = new Map();
async function loadData(url) {
  const [file, id] = url.split("#");
  if (!id) return fetch(file).then((r) => r.json());
  if (!PACKS.has(file)) PACKS.set(file, fetch(file).then((r) => r.json()));
  return (await PACKS.get(file))[id];
}

export async function mountReplay(root, url, { reduced = false, autoplay = false, start = null, names = {}, scoring = null } = {}) {
  const R = await loadData(url);
  root.dispatchEvent(new CustomEvent("replay-meta", { detail: R, bubbles: true }));
  const $ = (s) => root.querySelector(s);
  const canvas = $("canvas"), labels = $(".rp-labels"), pip = $(".rp-pip .rp-still"), pipMarks = $(".rp-pip .rp-pipmarks");
  const F = createField(canvas, { twin: true, stacks: false });
  const { THREE } = F;
  // A robot is shown by team number only once we know which of the alliance's two
  // it is. Otherwise it is "Red 1" / "Red 2" and its card names both possibilities.
  const robots = R.robots.map((r) => ({ ...r, side: r.alliance, named: r.named !== false && !!r.team }));
  const idx = { red: 0, blue: 0 };
  for (const r of robots) {
    const n = ++idx[r.side];
    const pair = (R[r.side] || []).filter(Boolean);
    r.label = r.named ? r.team : `${r.side === "red" ? "Red" : "Blue"} ${n}`;
    r.maybe = r.named ? null : pair.length === 2 ? pair : null;
  }
  F.setRobots(robots.map((r) => ({ x: r.path[0][1], y: r.path[0][2], side: r.side, team: r.named ? r.team : "" })));
  const meshes = F.robots.children;

  // trails: a fading ribbon over the last few seconds of each path
  const TRAIL = 5, N = 60;
  const trails = robots.map((r) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * 2 * 4), 4));
    const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 2; m.frustumCulled = false; F.world.add(m);
    return { g, col: new THREE.Color(r.side === "red" ? 0xff4550 : 0x4c86ff) };
  });
  function drawTrails(t) {
    robots.forEach((r, i) => {
      const { g, col } = trails[i], P = g.attributes.position.array, C = g.attributes.color.array;
      for (let k = 0; k < N; k++) {
        const tk = t - TRAIL + (TRAIL * k) / (N - 1);
        const p = sample(r.path, Math.max(r.path[0][0], tk)), q = sample(r.path, Math.max(r.path[0][0], tk + 0.05));
        let dx = q[1] - p[1], dy = q[2] - p[2]; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
        const w = 0.012 + 0.03 * (k / (N - 1));
        for (const s of [-1, 1]) {
          const j = (k * 2 + (s > 0 ? 1 : 0));
          P[j * 3] = p[1] - dy * w * s; P[j * 3 + 1] = 0.006; P[j * 3 + 2] = -(p[2] + dx * w * s);
          C[j * 4] = col.r; C[j * 4 + 1] = col.g; C[j * 4 + 2] = col.b; C[j * 4 + 3] = tk < r.path[0][0] ? 0 : Math.pow(k / (N - 1), 1.6) * 0.85;
        }
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    });
  }

  // heatmap: where each alliance spent the match, painted on a plane just above the floor
  const heatTex = (() => {
    const N = 256, c = document.createElement("canvas"); c.width = c.height = N;
    const g = c.getContext("2d"), HALF = 1.8288, toPx = (v) => ((v + HALF) / (2 * HALF)) * N;
    for (const side of ["red", "blue"]) {
      const grid = new Float32Array(N * N), rr = 7;
      for (const r of robots.filter((x) => x.side === side)) for (const p of r.path) {
        if (p[0] < 0 || !p[4]) continue;
        const cx = toPx(p[1]), cy = N - toPx(p[2]);
        for (let y = Math.max(0, cy - rr | 0); y < Math.min(N, cy + rr); y++) for (let x = Math.max(0, cx - rr | 0); x < Math.min(N, cx + rr); x++) {
          const d2 = ((x - cx) ** 2 + (y - cy) ** 2) / (rr * rr); if (d2 < 1) grid[y * N + x] += (1 - d2) ** 2;
        }
      }
      let mx = 0; for (const v of grid) mx = Math.max(mx, v);
      const img = g.getImageData(0, 0, N, N), col = side === "red" ? [255, 69, 80] : [76, 134, 255];
      for (let i = 0; i < N * N; i++) {
        const a = Math.min(1, Math.pow(grid[i] / (mx || 1), 0.6) * 1.25);
        if (a <= 0.02) continue;
        const k = i * 4, A = img.data[k + 3] / 255, out = a + A * (1 - a);
        for (let j = 0; j < 3; j++) img.data[k + j] = (col[j] * a + img.data[k + j] * A * (1 - a)) / out;
        img.data[k + 3] = out * 255;
      }
      g.putImageData(img, 0, 0);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const heat = new THREE.Mesh(new THREE.PlaneGeometry(2 * 1.8288, 2 * 1.8288), new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  heat.rotation.x = -Math.PI / 2; heat.position.y = 0.005; heat.renderOrder = 1; F.world.add(heat);
  let heatOn = false, heatA = 0;
  const heatBtn = $(".rp-heat");
  heatBtn.addEventListener("click", () => { heatOn = !heatOn; heatBtn.setAttribute("aria-pressed", heatOn); });

  // stacks: Pin halves read at a Goal, taken two at a time as one Pin (bottom, top), so the stacks grow as the match plays
  const placeAt = {}; for (const e of R.events) if (e.type === "placement" && e.goal) (placeAt[e.goal] ||= []).push(e);
  Object.values(placeAt).forEach((l) => l.sort((a, b) => a.t - b.t));
  const stackN = {};
  const stacksAt = (t) => { for (const [k, l] of Object.entries(placeAt)) { let n = 0; while (n < l.length && l[n].t <= t) n++; n = Math.min(n, 14); if (stackN[k] !== n) { stackN[k] = n; const c = l.slice(0, n).map((e) => (e.colour === "red" || e.colour === "blue" ? e.colour : "yellow")), pins = []; for (let i = 0; i < c.length; i += 2) pins.push([c[i], c[i + 1] ?? c[i]]); F.setStack(k, pins); } } };
  // scoring flashes at goals
  const GOALS = { C: [0, 0], NW: [-0.6, 1.2], NE: [0.6, 1.2], EN: [1.2, 0.6], ES: [1.2, -0.6], SE: [0.6, -1.2], SW: [-0.6, -1.2], WS: [-1.2, -0.6], WN: [-1.2, 0.6] };
  const ringGeo = new THREE.RingGeometry(0.09, 0.115, 40);
  const flashes = R.events.filter((e) => e.type === "placement" && GOALS[e.goal]).map((e) => {
    const team = robots.find((r) => r.team && r.team === e.team);
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: team?.side === "blue" ? 0x4c86ff : team?.side === "red" ? 0xff4550 : 0xf2c230, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(GOALS[e.goal][0], 0.008, -GOALS[e.goal][1]); m.renderOrder = 3; F.world.add(m);
    return { e, m };
  });

  // Toggle flips: from a seen flip the Toggle shows the colour it was set to, until we see it
  // change again; the robot that flipped it says so on its label for a moment. A Toggle we
  // haven't seen fully set keeps the plain look. Only flips we actually saw are in the data.
  const TI = F.HALF - F.TOG_IN, TY = F.TOG_Y;   // the Toggle bars sit on top of the perimeter
  const TOG = { N: [0, -TI, 0], S: [0, TI, 0], E: [TI, 0, 1], W: [-TI, 0, 1] };
  const barGeo = new THREE.BoxGeometry(0.68, 0.075, 0.085);
  const flipEvents = R.events.filter((e) => e.type === "flip" && TOG[e.q] && robots[e.robot]);
  const flipGlows = flipEvents.map((e) => {
    const col = { red: 0xff4550, blue: 0x4c86ff, yellow: 0xf2c230 }[e.to] ?? (e.alliance === "blue" ? 0x4c86ff : 0xff4550);
    const m = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    const [x, z, rot] = TOG[e.q]; m.position.set(x, TY, z); if (rot) m.rotation.y = Math.PI / 2; m.renderOrder = 4; F.world.add(m);
    return { e, m };
  });
  const FLIP_SHOW = 2.6;
  // Toggle colours through the match (data: R.toggles, the camera's readings of each wall), with the flips it saw
  // (a robot touching the Toggle as it changed) merged in. The readings only settle once robots move away from a
  // Toggle, so on their own they can show a change many seconds late; a seen flip is the moment it happened, so the
  // colour changes there, and a later reading that only confirms it is dropped. A wall the camera never read
  // steadily still gets its seen flips. A wall's first reading, with no flip seen before it: if it shows that
  // wall's own alliance colour it was set in autonomous (only that alliance can reach it then), so show it from the
  // end of autonomous however late the camera first got a clear look; other first readings, only if they come
  // soon after driver control starts. A Toggle we have no reading for yet is grey: unknown, not untouched.
  const DRV0 = R.driver ?? 15, AEND = R.auton_seen === false ? DRV0 : 15;
  const HOME = { S: "red", W: "red", N: "blue", E: "blue" };
  const seenFlips = R.events.filter((e) => e.type === "flip" && TOG[e.q] && (e.to === "red" || e.to === "blue" || e.to === "yellow"));
  const TS_ = {};
  for (const q of new Set([...Object.keys(R.toggles || {}), ...seenFlips.map((e) => e.q)])) {
    let ser = (R.toggles?.[q] || []).map(([t, c]) => [t, c]);
    if (ser.length) {
      const [f0, c0] = ser[0], flipBefore = seenFlips.some((e) => e.q === q && e.t < f0);
      if (f0 > AEND && !flipBefore && c0 !== "split" && (c0 === HOME[q] || f0 <= DRV0 + 15)) ser.unshift([AEND, c0]);
    }
    for (const e of seenFlips.filter((x) => x.q === q)) {
      const before = ser.filter(([t]) => t <= e.t).pop();
      if (before && before[1] === e.to) continue;
      // drop readings that only confirm this flip, up to the next different colour
      const after = ser.filter(([t]) => t > e.t), nxt = after.findIndex(([, c]) => c !== e.to);
      const confirm = new Set((nxt < 0 ? after : after.slice(0, nxt)).filter(([t]) => t - e.t <= 25));
      ser = ser.filter((x) => !confirm.has(x));
      ser.push([e.t, e.to]); ser.sort((x, y) => x[0] - y[0]);
    }
    ser = ser.filter((x, i) => !i || x[1] !== ser[i - 1][1]);
    if (ser.length) TS_[q] = ser;
  }
  const COLS = { red: 0xff4550, blue: 0x4c86ff, yellow: 0xf2c230, split: 0x6d675e };
  const stateBars = Object.entries(TS_).filter(([q]) => TOG[q]).map(([q, ser]) => {
    const m = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    const [x, z, rot] = TOG[q]; m.position.set(x, TY, z); if (rot) m.rotation.y = Math.PI / 2; m.renderOrder = 4; F.world.add(m);
    return { q, ser, m };
  });
  // unknown Toggles: grey bar and pins until (unless) the camera reads that wall
  const GREY = 0x56524c, YEL = 0xf2c230;
  const togOf = (q) => { const [x, z] = TOG[q]; let best = null, bd = 9; for (const g of F.togs || []) { const v = new THREE.Vector3(); g.group.getWorldPosition(v); const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = g; } } return bd < 0.5 ? best : null; };
  const unknown = Object.keys(TOG).map((q) => ({ q, ser: TS_[q] || [], t: togOf(q) })).filter((u) => u.t);
  const setUnknown = (u, on) => { if (u.on === on) return; u.on = on; if (on) u.t.set("grey"); else u.t.set(u.col || "yellow"); };
  const showTog = (q, c) => { const u = unknown.find((x) => x.q === q); if (!u || !c || c === "split" || u.col === c) return; u.col = c; if (!u.on) u.t.set(c); };
  // when a Toggle changes hands, its whole quadrant flashes in the new owner's colour: every yellow there just moved
  const QTRI = { N: [[0, 0], [-1.83, 1.83], [1.83, 1.83]], S: [[0, 0], [1.83, -1.83], [-1.83, -1.83]], E: [[0, 0], [1.83, 1.83], [1.83, -1.83]], W: [[0, 0], [-1.83, -1.83], [-1.83, 1.83]] };
  const quadFlash = stateBars.map(({ q, ser }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(QTRI[q].flatMap(([x, y]) => [x, 0.006, -y])), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.renderOrder = 1; F.world.add(m);
    const changes = ser.filter(([tt, c], i) => i && (c === "red" || c === "blue") && ser[i - 1][1] !== c).map(([tt, c]) => [tt, c]);
    return { m, changes };
  });
  // the Midfield: who has more robots in it decides the Center Goal's yellows at the buzzer
  const MID = 0.6096, inMid = (p) => Math.abs(p[1]) + Math.abs(p[2]) <= MID;
  const midMesh = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([MID, 0.007, 0, 0, 0.007, -MID, -MID, 0.007, 0, MID, 0.007, 0, -MID, 0.007, 0, 0, 0.007, MID]), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.renderOrder = 1; F.world.add(m); return m;
  })();
  const midEl = $(".rp-mid");
  let midKey = "";
  const togAt = (ser, t) => { let c = null; for (const [tt, cc] of ser) { if (tt <= t) c = cc; else break; } return c; };

  // labels
  labels.innerHTML = robots.map((r) => `<div class="pin ${r.side}"><b>${esc(r.label)}<span class="tg">Toggled</span></b></div>`).join("");
  pipMarks.innerHTML = robots.map((r) => `<i class="${r.side}"></i>`).join("");
  const pins = [...labels.children], pmarks = [...pipMarks.children];

  // the team cards under the stage
  $(".rp-teams").innerHTML = robots.map((r) => r.named
    ? `<div class="rp-team" style="--c:var(--${r.side})"><div class="k"><i></i>${r.side === "red" ? "Red" : "Blue"}</div><b>${esc(r.team)}${names[r.team] ? `<small class="tn">${esc(names[r.team])}</small>` : ""}</b><span class="z"></span><span class="d"></span></div>`
    : `<div class="rp-team unsure" style="--c:var(--${r.side})"><div class="k"><i></i>${esc(r.label)}</div><b>${r.maybe ? `${esc(r.maybe[0])}<small>or</small>${esc(r.maybe[1])}` : "Not named"}</b><span class="z"></span><span class="d"></span></div>`).join("");
  const cards = [...root.querySelectorAll(".rp-team")];
  const dist = robots.map((r) => {                      // cumulative distance along each path (m)
    const c = [0]; for (let i = 1; i < r.path.length; i++) c.push(c[i - 1] + Math.hypot(r.path[i][1] - r.path[i - 1][1], r.path[i][2] - r.path[i - 1][2]));
    return c;
  });

  // scrubber: event ticks
  const t0 = Math.max(R.t0, -3), t1 = R.t1, span = t1 - t0;
  const DRV = R.driver ?? AUTON;                         // driver control start, seconds after autonomous started
  const ticks = $(".rp-ticks");
  const a0 = Math.max(0, -t0), a1 = Math.max(a0, AUTON - t0);   // the autonomous band, kept inside the bar
  ticks.innerHTML = a1 > a0 ? `<span class="auton" style="left:${(a0 / span) * 100}%;width:${((Math.min(a1, span) - a0) / span) * 100}%"></span>` : "";
  ticks.insertAdjacentHTML("beforeend", flipEvents.filter((e) => e.t >= t0 && e.t <= t1)
    .map((e) => `<span class="flip ${e.alliance}" style="left:${((e.t - t0) / span) * 100}%"></span>`).join(""));
  // the Toggle strip: who each readable Toggle belonged to, second by second
  const WALL = { S: ["red", "bottom"], W: ["red", "left"], N: ["blue", "bottom"], E: ["blue", "left"] };
  const togRows = Object.entries(TS_).filter(([q, ser]) => WALL[q] && ser.length).sort(([a], [b]) => "SWNE".indexOf(a) - "SWNE".indexOf(b));
  const togEl = $(".rp-togs");
  if (togEl) {
    const seg = (ser) => ser.map(([tt, c], i) => {
      const a = Math.max(tt, t0), b = Math.min(i + 1 < ser.length ? ser[i + 1][0] : t1, t1);
      return b > a ? `<i class="rt-${c}" style="left:${((a - t0) / span) * 100}%;width:${((b - a) / span) * 100}%"></i>` : "";
    }).join("");
    const clockOf = (tt) => tt <= AUTON ? tt : AUTON + (tt - DRV);
    const mmss2 = (c) => { const k = Math.max(0, Math.round(c)); return `${Math.floor(k / 60)}:${String(k % 60).padStart(2, "0")}`; };
    const TOGM = { N: [0, 1.78], S: [0, -1.78], E: [1.78, 0], W: [-1.78, 0] };
    const nearest = (q, tt, side) => {   // the robot of the stealing alliance closest to that Toggle just before the change
      let best = null;
      robots.forEach((r) => { if (r.side !== side) return; for (let a = tt - 3; a <= tt + 0.5; a += 0.5) { const p = sample(r.path, a); const d = Math.hypot(p[1] - TOGM[q][0], p[2] - TOGM[q][1]); if (d < 1.0 && (!best || d < best.d)) best = { d, r }; } });
      return best ? (best.r.named ? best.r.team : best.r.maybe ? `${best.r.maybe[0]} or ${best.r.maybe[1]}` : best.r.label) : null;
    };
    const whoAt = (q, tt, side) => { const e = R.events.find((x) => (x.type === "flip" || x.type === "half") && x.q === q && Math.abs(x.t - tt) < 5); return e?.team || nearest(q, tt, side); };
    const stealList = [];
    const steals = (q, ser) => ser.filter(([tt, c], i) => i && c !== WALL[q][0] && (c === "red" || c === "blue") && tt > AUTON).map(([tt, c]) => {
      const who = whoAt(q, tt, c); stealList.push({ tt, q, who });
      return `<b class="rt-steal" style="left:${((tt - t0) / span) * 100}%" title="${who ? esc(who) + " took it" : "Taken"} at ${mmss2(clockOf(tt))} into the match"></b>`; }).join("");
    // the Midfield: which alliance had more robots in it through driver control (grey: a tie with robots there)
    const midSer = [];
    for (let a = Math.max(t0, DRV); a <= t1; a += 0.5) {
      const c = { red: 0, blue: 0 };
      robots.forEach((r) => { const p = sample(r.path, a); if (Math.abs(p[1]) + Math.abs(p[2]) <= 0.6096) c[r.side]++; });
      const v = c.red > c.blue ? "red" : c.blue > c.red ? "blue" : c.red ? "split" : null;
      if (!midSer.length || midSer[midSer.length - 1][1] !== v) midSer.push([a, v]);
    }
    const midRow = midSer.some(([, v]) => v) ? `<div class="rt-row"><span class="rt-k"><i class="mid"></i>Midfield, more robots</span><div class="rt-bar rt-midbar">${seg(midSer.filter(([, v]) => true).map(([a, v]) => [a, v || "none"]))}<span class="rt-play"></span></div></div>` : "";
    togEl.hidden = !togRows.length && !midRow;
    const unread = Object.keys(WALL).filter((q) => !togRows.some(([k]) => k === q)).sort((a, b) => "SWNE".indexOf(a) - "SWNE".indexOf(b));
    const unreadNote = unread.length ? `<p class="rt-unread"><i></i>${unread.length === 4 ? "The camera can't read any Toggle in this video" : `The camera can't read ${unread.map((q) => `${WALL[q][0] === "red" ? "Red's" : "Blue's"} ${WALL[q][1]} Toggle`).join(" or ")}`}, so ${unread.length === 1 ? "it's" : "they're"} grey on the field: unknown, not untouched.</p>` : "";
    togEl.innerHTML = `<div class="rt-head"><b>Toggles and Midfield</b><span>Whose colour each Toggle showed (a notch marks a steal), and who had more robots in the Midfield.</span></div>` + togRows.map(([q, ser]) => `<div class="rt-row"><span class="rt-k"><i class="${WALL[q][0]}"></i>${WALL[q][0] === "red" ? "Red's" : "Blue's"} ${WALL[q][1]} Toggle</span><div class="rt-bar" data-q="${q}">${seg(ser)}${steals(q, ser)}<span class="rt-play"></span></div></div>`).join("") + midRow + unreadNote;
    stealList.sort((a, b) => a.tt - b.tt);
    if (stealList.length) togEl.insertAdjacentHTML("beforeend", `<div class="rt-steals">${stealList.map(({ tt, q, who }) => `<button type="button" class="rt-jump" data-t="${tt}"><b>${mmss2(clockOf(tt))}</b> ${who ? esc(who) : `${q === "N" || q === "E" ? "Red" : "Blue"}`} took ${WALL[q][0] === "red" ? "Red's" : "Blue's"} ${WALL[q][1]} Toggle</button>`).join("")}</div>`);
    togEl.querySelectorAll(".rt-jump").forEach((b) => b.addEventListener("click", () => jumpTo(Math.max(t0, +b.dataset.t - 4), true)));
    togEl.querySelectorAll(".rt-bar").forEach((b) => b.addEventListener("click", (ev) => { const r = b.getBoundingClientRect(); jumpTo(t0 + ((ev.clientX - r.left) / r.width) * span); }));
  }
  // Pins scored: every time a Goal's stack grew, the robot that was at it gets the credit (data/scoring.json)
  const scEl = $(".rp-score"), SCN = { r: "red", b: "blue", y: "yellow" };
  const scEv = (scoring || []).map(([c, team, side, goal, col, h]) => ({ tt: c <= AUTON ? c : DRV + (c - AUTON), c, team, side, goal, col, h }));
  if (scEl) {
    const clockOf2 = (c) => { const k = Math.max(0, Math.round(c)); return `${Math.floor(k / 60)}:${String(k % 60).padStart(2, "0")}`; };
    const dots = (side) => scEv.filter((e) => e.side === side && e.tt >= t0 && e.tt <= t1).map((e) =>
      `<b class="sc-dot sc-${SCN[e.col]}" style="left:${((e.tt - t0) / span) * 100}%;--s:${Math.min(14, 6 + e.h * 4).toFixed(1)}px" title="${e.team ? esc(e.team) : "A robot"}: about ${e.h} ${SCN[e.col]} half${e.h === 1 ? "" : "s"} at ${esc(e.goal)}, ${clockOf2(e.c)}"></b>`).join("");
    const big = scEv.filter((e) => e.h >= 0.8 && e.team).slice(0, 14);
    scEl.hidden = !scEv.length;
    scEl.innerHTML = scEv.length ? `<div class="rt-head"><b>Pins scored</b><span>Each dot is a stack growing, credited to the robot at that Goal; its colour is the Pin half's colour. Read from the video, so some halves are missed; in spot checks against the footage, close to 9 in 10 dots went to the right robot.</span></div>
      ${["red", "blue"].map((sd) => `<div class="rt-row"><span class="rt-k"><i class="${sd}"></i>${sd === "red" ? "Red" : "Blue"} alliance</span><div class="rt-bar sc-bar">${dots(sd)}<span class="rt-play"></span></div></div>`).join("")}
      <p class="sc-tally" aria-live="off"></p>
      ${big.length ? `<div class="rt-steals">${big.map((e) => `<button type="button" class="rt-jump" data-t="${e.tt}"><b>${clockOf2(e.c)}</b> ${esc(e.team)} adds ${e.h >= 1.5 ? Math.round(e.h) : "a"} ${SCN[e.col]} ${e.h >= 1.5 ? "halves" : "half"}</button>`).join("")}</div>` : ""}` : "";
    scEl.querySelectorAll(".rt-jump").forEach((b) => b.addEventListener("click", () => jumpTo(Math.max(t0, +b.dataset.t - 5), true)));
    scEl.querySelectorAll(".rt-bar").forEach((b) => b.addEventListener("click", (ev) => { const r = b.getBoundingClientRect(); jumpTo(t0 + ((ev.clientX - r.left) / r.width) * span); }));
  }
  const scTally = scEl ? scEl.querySelector(".sc-tally") : null;
  let scLast = "";
  const tally = () => {
    if (!scTally) return;
    const sum = { red: { own: 0, y: 0 }, blue: { own: 0, y: 0 } };
    for (const e of scEv) { if (e.tt > t || !sum[e.side]) continue; if (e.col === "y") sum[e.side].y += e.h; else if (SCN[e.col] === e.side) sum[e.side].own += e.h; }
    const f1 = (v) => Math.round(v);
    const txt = `So far on video: red about ${f1(sum.red.own)} red and ${f1(sum.red.y)} yellow halves, blue about ${f1(sum.blue.own)} blue and ${f1(sum.blue.y)} yellow.`;
    if (txt !== scLast) { scTally.textContent = txt; scLast = txt; }
  };
  queueMicrotask(tally);
  const togPlays = [...(togEl ? togEl.querySelectorAll(".rt-play") : []), ...(scEl ? scEl.querySelectorAll(".rt-play") : [])];
  const range = $(".rp-range");
  range.min = t0; range.max = t1; range.step = 0.1;

  // camera: follow the broadcast camera, or orbit
  let mode = "broadcast", orbit = { az: -0.7, el: 0.55, dist: 5.2 }, dragging = false;
  const frameFor = (c) => ({ w: 1280, h: 720, f: c[3], pos: c[1], quat: c[2] });
  function orbitView() {
    const [w, h] = F.size, k = clamp(1.55 / (w / h), 1, 2.4);
    const p = new THREE.Vector3(Math.sin(orbit.az) * Math.cos(orbit.el), Math.sin(orbit.el), Math.cos(orbit.az) * Math.cos(orbit.el)).multiplyScalar(orbit.dist);
    const fov = (2 * Math.atan(Math.tan((32 * Math.PI) / 360) * k) * 180) / Math.PI;
    return F.freeView(p, new THREE.Vector3(0, 0.05, 0), fov);
  }
  let view = F.photoView(frameFor(R.cams[0])), blendFrom = null, blendT = 1;
  function setMode(m) {
    if (m === mode) return;
    blendFrom = view; blendT = 0; mode = m;
    root.querySelectorAll(".rp-view button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === m));
    root.classList.toggle("is-orbit", m === "orbit");
  }
  root.querySelectorAll(".rp-view button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.v)));
  let px = 0, py = 0;
  canvas.addEventListener("pointerdown", (e) => { if (mode !== "orbit") setMode("orbit"); dragging = true; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    orbit.az -= (e.clientX - px) * 0.006; orbit.el = clamp(orbit.el + (e.clientY - py) * 0.004, 0.2, 1.15); px = e.clientX; py = e.clientY;
  });
  const up = () => (dragging = false);
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.style.touchAction = "pan-y";

  // playback
  let t = start != null ? clamp(start, t0, t1) : Math.max(t0, -1), playing = false, speed = 1, last = 0, visible = false, started = false;
  const play = $(".rp-play");
  function setPlaying(p) { playing = p; play.textContent = p ? "Pause" : "Play"; }
  // jumping to a moment: with the real video showing, move the video there (the data follows its clock)
  function jumpTo(x, go = false) { t = x; if (vid?.seek) vid.seek(x + vid.off, go); else if (go) setPlaying(true); }
  play.addEventListener("click", () => { if (t >= t1 - 0.05) t = t0; setPlaying(!playing); });
  range.addEventListener("input", () => jumpTo(+range.value));
  root.querySelectorAll(".rp-speed button").forEach((b) => b.addEventListener("click", () => {
    speed = +b.dataset.s; root.querySelectorAll(".rp-speed button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !started && (!reduced || autoplay)) { started = true; setPlaying(true); }
  }, { threshold: 0.35 });
  io.observe(canvas);
  addEventListener("resize", () => F.resize());

  const clock = $(".rp-clock"), pipCard = $(".rp-pip");
  pipCard.hidden = !(R.stills && R.stills.n);          // matches kept without broadcast stills (to save space)
  let stillIdx = -1;
  const helper = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 60);

  let dead = false;
  /* Data on top of the real video: robot tags where the tracked robots are, and a strip with each Toggle's owner,
     the Midfield count and the latest steal. Positions use the same broadcast camera as the corner picture. */
  let vid = null;
  const WALLN = { S: "Red's bottom", W: "Red's left", N: "Blue's bottom", E: "Blue's left" };
  function setVideo(v) {
    vid = v;
    if (!v) return;
    v.el.innerHTML = `<div class="vo-tags">${robots.map((r) => `<div class="vo-tag ${r.side}"><b>${esc(r.label)}<span class="tg">Toggled</span></b></div>`).join("")}</div>`;
    const box = v.el.parentElement; box.querySelectorAll(".vo-hud,.vo-toast").forEach((e) => e.remove());
    box.insertAdjacentHTML("beforeend", `<div class="vo-hud" aria-hidden="true"><div class="vo-togs">${["S", "W", "N", "E"].map((q) => `<span data-q="${q}"><i></i>${WALLN[q]}</span>`).join("")}</div><div class="vo-mid"></div></div><div class="vo-toast" aria-live="polite" hidden></div>`);
    v.tags = [...v.el.querySelectorAll(".vo-tag")]; v.chips = Object.fromEntries([...box.querySelectorAll(".vo-togs span")].map((e) => [e.dataset.q, e]));
    v.hud = box.querySelector(".vo-hud"); v.mid = box.querySelector(".vo-mid"); v.toast = box.querySelector(".vo-toast"); v.key = "";
    setPlaying(false);
  }
  function videoOverlay(flipping) {
    const box = vid.el.parentElement, W = box.clientWidth, H = box.clientHeight, vw = Math.min(W, H * 16 / 9), vh = vw * 9 / 16;
    Object.assign(vid.el.style, { width: `${vw}px`, height: `${vh}px`, left: `${(W - vw) / 2}px`, top: `${(H - vh) / 2}px` });
    // the strip and the steal banner: in the black space below / above the video when there is room (phones),
    // otherwise inside the video's top corner
    const room = (H - vh) / 2 >= 56;
    Object.assign(vid.hud.style, room ? { left: "10px", top: `${(H + vh) / 2 + 10}px`, right: "10px" } : { left: `${(W - vw) / 2 + 10}px`, top: `${(H - vh) / 2 + 10}px`, right: "" });
    vid.toast.style.top = room ? `${Math.max(8, (H - vh) / 2 - 44)}px` : `${(H - vh) / 2 + 44}px`;
    const c = camAt(R.cams, t);
    helper.position.set(...c[1]); helper.quaternion.set(...c[2]); helper.fov = (2 * Math.atan(360 / c[3]) * 180) / Math.PI; helper.updateProjectionMatrix(); helper.updateMatrixWorld();
    robots.forEach((r, i) => {
      const p = meshes[i].position.clone(); p.y = 0.45; p.project(helper);
      const ok = Math.abs(p.x) < 1.02 && Math.abs(p.y) < 1.02 && p.z < 1 && t >= (r.path[0]?.[0] ?? 0) - 0.5;
      vid.tags[i].style.opacity = ok ? 1 : 0;
      vid.tags[i].style.transform = `translate(${((p.x + 1) / 2) * vw}px, ${((1 - p.y) / 2) * vh}px)`;
      vid.tags[i].classList.toggle("flipped", flipping.has(i));
    });
    let key = "";
    for (const q of ["S", "W", "N", "E"]) { const col = TS_[q] ? togAt(TS_[q], t) || "unknown" : "unknown"; key += col; vid.chips[q].className = `vo-${col}`; vid.chips[q].title = col === "unknown" ? "Not read yet" : `Showing ${col}`; }
    const cnt = { red: 0, blue: 0 }; robots.forEach((r) => { if (inMid(sample(r.path, t))) cnt[r.side]++; });
    key += cnt.red + "" + cnt.blue;
    if (key !== vid.key) { vid.key = key; vid.mid.innerHTML = `Midfield <b class="r">${cnt.red}</b>–<b class="b">${cnt.blue}</b>`; }
    // the latest steal, for a few seconds
    const st = steals3.filter((x) => x.t <= t && t - x.t < 5).pop();
    vid.toast.hidden = !st; if (st && vid.toast.dataset.k !== String(st.t)) { vid.toast.dataset.k = String(st.t); vid.toast.className = `vo-toast ${st.side}`; vid.toast.textContent = st.text; }
  }
  // steals for the overlay: a Toggle turning to the other alliance's colour after autonomous
  const steals3 = Object.entries(TS_).flatMap(([q, ser]) => ser.filter(([tt, c], i) => i && (c === "red" || c === "blue") && c !== HOME[q] && tt > AUTON && ser[i - 1][1] !== c).map(([tt, c]) => {
    const e = R.events.find((x) => x.type === "flip" && x.q === q && Math.abs(x.t - tt) < 5);
    return { t: tt, side: c, text: `${e?.team ? e.team : c === "red" ? "Red" : "Blue"} took ${WALLN[q]} Toggle` };
  })).sort((a, b) => a.t - b.t);
  function frame(now) {
    if (dead) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!visible) return;
    if (vid) {                            // the real video drives the clock
      const vt = vid.get(); if (vt != null) t = Math.max(t0, Math.min(t1, vt - vid.off));
    } else if (playing) {
      t += dt * speed;
      if (t > (R.auton_seen === false ? t0 + 2 : AUTON + 2) && t < DRV - 2) t = DRV - 2;      // skip the field reset between autonomous and driver control
      if (t >= t1) { t = t1; setPlaying(false); }
    }
    range.value = t;
    stacksAt(t);
    $(".rp-fill").style.width = `${((t - t0) / span) * 100}%`;
    for (const h of togPlays) h.style.left = `${((t - t0) / span) * 100}%`;
    tally();

    // robots and trails
    robots.forEach((r, i) => {
      const p = sample(r.path, t);
      meshes[i].position.set(p[1], 0, -p[2]);
      meshes[i].rotation.y = p[3];
      cards[i].querySelector(".z").textContent = zoneName(p[1], p[2]);
      let j = 0; while (j < r.path.length - 1 && r.path[j + 1][0] <= t) j++;
      cards[i].querySelector(".d").textContent = `${Math.round(dist[i][j] * 3.28084)} ft driven`;
    });
    drawTrails(t);
    if (midEl) {
      const cnt = { red: 0, blue: 0 };
      robots.forEach((r) => { if (inMid(sample(r.path, t))) cnt[r.side]++; });
      const lead = cnt.red > cnt.blue ? "red" : cnt.blue > cnt.red ? "blue" : null;
      const endg = t >= DRV + 95, over = t >= DRV + 105 - 0.05;
      midMesh.material.opacity = t >= DRV + 80 && lead ? (endg ? 0.2 : 0.1) : 0;
      if (lead) midMesh.material.color.setHex(COLS[lead]);
      const key = `${cnt.red}${cnt.blue}${endg}${over}`;
      if (key !== midKey) {
        midKey = key;
        midEl.className = `rp-mid${endg ? " end" : ""}${lead ? " " + lead : ""}`;
        midEl.innerHTML = `<b>${over ? "Midfield at the buzzer" : endg ? "Midfield, Endgame" : "Midfield now"}</b><span class="r">Red ${cnt.red}</span><span class="b">Blue ${cnt.blue}</span><em>${lead ? `Center Goal yellows: ${lead === "red" ? "Red" : "Blue"}` : cnt.red ? "A tie: Center Goal yellows count for nobody" : "Empty: Center Goal yellows count for nobody"}</em>`;
      }
    }
    heatA += ((heatOn ? 1 : 0) - heatA) * Math.min(1, dt * 6); heat.material.opacity = heatA;
    flashes.forEach(({ e, m }) => { const a = t - e.t; m.material.opacity = a >= 0 && a < 1.2 ? 1 - a / 1.2 : 0; m.scale.setScalar(1 + Math.max(0, a) * 1.6); });
    const flipping = new Set();
    quadFlash.forEach(({ m, changes }) => {
      let op = 0;
      for (const [tt, c] of changes) { const a = t - tt; if (a >= 0 && a < 1.6) { op = 0.32 * (1 - a / 1.6) * (a < 0.15 ? a / 0.15 : 1); m.material.color.setHex(COLS[c]); } }
      m.material.opacity = reduced ? 0 : op;
    });
    stateBars.forEach(({ q, ser, m }) => { const c = togAt(ser, t); m.material.opacity = c ? 0.3 : 0; if (c) { m.material.color.setHex(COLS[c] ?? 0xffffff); showTog(q, c); } });
    unknown.forEach((u) => setUnknown(u, t >= 2 && !togAt(u.ser, t) && !flipEvents.some((e) => e.q === u.q && e.t <= t)));
    flipGlows.forEach(({ e, m }) => {
      const a = t - e.t, held = a >= 0 && (e.until == null || t < e.until);
      m.material.opacity = held && !TS_[e.q] ? (a < 0.25 ? a / 0.25 : 0.92) : 0;
      m.scale.set(1, held && a < 0.6 ? 1 + (0.6 - a) * 1.2 : 1, 1);
      if (a >= 0 && a < FLIP_SHOW) flipping.add(e.robot);
    });
    pins.forEach((p, i) => p.classList.toggle("flipped", flipping.has(i)));
    if (vid) videoOverlay(flipping);

    // camera
    const target = mode === "broadcast" ? F.photoView(frameFor(camAt(R.cams, t)), F.size[1] > F.size[0] * 0.7) : (!dragging && !reduced && (orbit.az += 0.0006 * (playing ? 1 : 0.3)), orbitView());
    if (blendT < 1) { blendT = Math.min(1, blendT + dt / 1.1); const k = blendT < 0.5 ? 4 * blendT ** 3 : 1 - (-2 * blendT + 2) ** 3 / 2; view = F.mix(blendFrom, target, k); }
    else view = target;
    F.apply(view);
    F.render();

    // labels over the 3D robots
    robots.forEach((r, i) => {
      const p = meshes[i].position, [x, y] = F.project(p.x, -p.z, 0.45);
      pins[i].style.transform = `translate(${x}px, ${y}px)`;
    });

    // clock
    clock.innerHTML = R.final && t >= t1 - 9 ? `<b>Final</b> <span style="color:var(--red)">${R.final.red}</span> – <span style="color:var(--blue)">${R.final.blue}</span>` : R.auton_seen === false && t < DRV ? `<b>Before driver control</b>` : t < 0 ? `<b>Starting</b>` : t < AUTON ? `<b>Autonomous</b> ${mmss(AUTON - t)}` : t < DRV ? `<b>Between periods</b>` : `<b>Driver control</b> ${mmss(105 - (t - DRV))}`;

    // broadcast still, with the tracked robots marked on it
    const si = clamp(Math.floor(t - R.stills.t0), 0, R.stills.n - 1);
    if (si !== stillIdx && R.stills.n) {
      stillIdx = si; const per = R.stills.cols * R.stills.rows, k = si % per;
      pip.style.backgroundImage = `url(${R.stills.dir}s${Math.floor(si / per)}.jpg)`;
      pip.style.backgroundSize = `${R.stills.cols * 100}% ${R.stills.rows * 100}%`;
      pip.style.backgroundPosition = `${((k % R.stills.cols) / (R.stills.cols - 1)) * 100}% ${(Math.floor(k / R.stills.cols) / (R.stills.rows - 1)) * 100}%`;
    }
    const c = camAt(R.cams, t);
    helper.position.set(...c[1]); helper.quaternion.set(...c[2]); helper.fov = (2 * Math.atan(360 / c[3]) * 180) / Math.PI; helper.updateProjectionMatrix(); helper.updateMatrixWorld();
    const pw = pipCard.clientWidth, ph = pw * 9 / 16;
    robots.forEach((r, i) => {
      const p = meshes[i].position.clone(); p.y = 0.2; p.project(helper);
      const ok = Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 && p.z < 1;
      pmarks[i].style.opacity = ok ? 1 : 0;
      pmarks[i].style.transform = `translate(${((p.x + 1) / 2) * pw}px, ${((1 - p.y) / 2) * ph}px)`;
    });
  }
  if (R.stills && R.stills.n) { const sheets = Math.ceil(R.stills.n / (R.stills.cols * R.stills.rows));   // the first sheet now, the rest a little later
    new Image().src = `${R.stills.dir}s0.jpg`; setTimeout(() => { for (let k = 1; k < sheets; k++) new Image().src = `${R.stills.dir}s${k}.jpg`; }, 3000); }
  requestAnimationFrame((n) => { last = n; frame(n); });
  return {
    setPlaying, setVideo, seek: (x) => (t = x), get t() { return t; },
    get videoOffset() { return R.stills?.abs != null ? R.stills.abs - R.stills.t0 : null; },
    destroy() { dead = true; io.disconnect(); F.renderer.forceContextLoss(); F.dispose(); },
  };
}
