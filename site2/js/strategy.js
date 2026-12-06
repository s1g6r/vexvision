// "How matches are won": the Toggle swing, explained with an animated example and backed by the league numbers
// in data/strategy.json (tools/strategy_site.py). Loaded when the section comes near the screen.
const V = window.VV;
const { $, esc } = V;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const S = await fetch("data/strategy.json").then((r) => r.json());
const root = $("#won");
const pct = (v) => `${Math.round(v * 100)}%`;
const sgn = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;

/* ---------- 1. the animated example: one late flip moves every yellow in a quadrant ---------- */
// Field coordinates in mm (red's Alliance Goals bottom left), drawn 12 ft = 300 units.
const X = (x) => 150 + x / 12.2, Y = (y) => 150 - y / 12.2;
const PINS = [[-1200, -600], [-1200, 600]];          // red's left quadrant: its Alliance Goal and the neutral Goal next to it
const TOG = [-1780, 0];
const PATH = [[1100, 700], [700, 300], [150, -60], [-500, -150], [-1050, -60], [-1500, 0]];   // the blue raider's route
const BACK = [-1180, 120];
function along(p, k) { // point k in [0,1] along a polyline
  const L = []; let tot = 0;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); L.push(d); tot += d; }
  let r = k * tot;
  for (let i = 1; i < p.length; i++) { if (r <= L[i - 1]) { const f = r / L[i - 1]; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f]; } r -= L[i - 1]; }
  return p[p.length - 1];
}
const svg = `<svg class="sw-field" viewBox="0 0 300 300" role="img" aria-label="Example: a blue robot crosses in the last seconds and flips red's left Toggle, so every yellow half in that quadrant changes owner">
  <defs><clipPath id="sw-clip"><rect x="0" y="0" width="300" height="300" rx="18"/></clipPath></defs>
  <g clip-path="url(#sw-clip)">
    <rect width="300" height="300" class="sw-floor"/>
    <path class="sw-quad" d="M 0 0 L 150 150 L 0 300 Z"/>
    <line x1="0" y1="0" x2="300" y2="300" class="sw-auto"/><line x1="300" y1="0" x2="0" y2="300" class="sw-diag"/>
    <path d="M 150 100 L 200 150 L 150 200 L 100 150 Z" class="sw-mid"/>
  </g>
  ${PINS.map(([x, y], i) => `<g class="sw-goal" transform="translate(${X(x)} ${Y(y)})"><circle r="15" class="sw-base"/>
    <g class="sw-stack">${[0, 1, 2].slice(0, i ? 1 : 2).map((j) => `<rect x="-8" y="${-18 - j * 12}" width="16" height="10" rx="4" class="sw-y"/>`).join("")}</g></g>`).join("")}
  <circle cx="${X(600)}" cy="${Y(-1200)}" r="12" class="sw-base dim"/><circle cx="${X(-600)}" cy="${Y(-1200)}" r="12" class="sw-base red"/>
  <circle cx="${X(600)}" cy="${Y(1200)}" r="12" class="sw-base blue"/><circle cx="${X(1200)}" cy="${Y(600)}" r="12" class="sw-base blue"/>
  <rect class="sw-tog" x="${X(TOG[0]) - 3}" y="${Y(TOG[1]) - 27}" width="10" height="54" rx="5"/>
  <rect class="sw-tog-o b" x="${X(1780) - 3}" y="${Y(0) - 27}" width="10" height="54" rx="5"/>
  <rect class="sw-tog-o" x="${X(0) - 27}" y="${Y(-1780) - 3}" width="54" height="10" rx="5"/><rect class="sw-tog-o b" x="${X(0) - 27}" y="${Y(1780) - 7}" width="54" height="10" rx="5"/>
  <g class="sw-cgoal" transform="translate(${X(0)} ${Y(0)})"><circle r="13" class="sw-base"/>${[0, 1].map((j) => `<rect x="-8" y="${-18 - j * 12}" width="16" height="10" rx="4" class="sw-cy"/>`).join("")}</g>
  <g class="sw-rbot" transform="translate(${X(-300)} ${Y(-330)})"><rect x="-13" y="-13" width="26" height="26" rx="7"/><text y="4">R</text></g>
  <g class="sw-bot"><rect x="-13" y="-13" width="26" height="26" rx="7"/><text y="4">B</text></g>
  <g class="sw-ring" transform="translate(${X(TOG[0])} ${Y(TOG[1])})"><circle r="10"/></g>
</svg>`;
const intro = `<div class="sw">
  <div class="sw-stage">${svg}
    <div class="sw-hud"><span class="sw-clock">0:12</span><span class="sw-score"><b class="r">Red <i>94</i><em class="sw-d" aria-hidden="true"></em></b><b class="b">Blue <i>88</i><em class="sw-d" aria-hidden="true"></em></b></span></div>
    <button type="button" class="chipbtn sw-play">${reduced ? "Play" : "Replay"}</button>
  </div>
  <div class="sw-copy">
    <div class="seg sw-mode" role="group" aria-label="Which example"><button type="button" data-m="steal" aria-pressed="true">A late steal</button><button type="button" data-m="touch" aria-pressed="false">Still touching at the buzzer</button><button type="button" data-m="mid" aria-pressed="false">The Midfield count</button></div>
    <p class="sw-step" data-k="0">Red leads by 6 with twelve seconds left. Red's left Toggle shows red, so the three yellow halves in that quadrant count 10 each for red.</p>
    <p class="sw-step" data-k="1">A blue robot that's been waiting crosses over.</p>
    <p class="sw-step" data-k="2">It flips the Toggle. Those yellows are now blue's: 30 points leave red's score and land on blue's.</p>
    <p class="sw-step" data-k="3" data-steal="It backs off before the buzzer, because a Toggle a robot is touching counts for nobody. Blue wins by 54." data-touch="It's still pushing on the Toggle at the buzzer, so the Toggle counts as neutral and the yellows score for nobody. Red still loses its 30, but blue gains nothing: blue wins by 24 instead of 54. In a closer match, that's the match.">It backs off before the buzzer, because a Toggle a robot is touching counts for nobody. Blue wins by 54.</p>
    <p class="cap">An illustration of the scoring rules, not a real match.</p>
  </div>
</div>`;

/* ---------- 2. league numbers ---------- */
const T = S.toggles, H = S.steal_timing, peak = Math.max(...H);
const timing = `<figure class="sw-chart">
  <figcaption><b>${pct(S.steals_last20)} of the steals that stuck came in the last 20 seconds</b><span>When the last change happened, for every Toggle that finished in the other alliance's colour</span></figcaption>
  <div class="tm-bars" role="img" aria-label="Steals that stuck, by 10-second window of the match">${H.map((v, i) => `<div class="tm-col${i >= 10 ? " hot" : ""}${i === 0 ? " auto" : ""}"><span class="tm-v">${v}</span><i style="height:${(v / peak) * 100}%"></i><span class="tm-k">${i * 10}</span></div>`).join("")}</div>
  <p class="cap">Seconds into the match. Driver control starts at 15 and the Endgame at 110.</p>
</figure>`;
const out = (k, label) => { const g = T[k]; if (!g) return ""; return `<div class="bz-row"><span class="bz-k">${label}<small>${g.n} Toggles</small></span>
  <div class="bz-bar" role="img" aria-label="${label}: won ${pct(g.won)} when ratings expected ${pct(g.expected)}"><i style="width:${g.won * 100}%"></i><b style="left:${g.expected * 100}%"></b></div>
  <span class="bz-n">${pct(g.won)}<small>expected ${pct(g.expected)}</small></span></div>`; };
const TS2 = S.trip_success;
const buzzer = `<figure class="sw-chart">
  <figcaption><b>Losing your Toggle at the buzzer costs about ${Math.round(T.kept.vs_rating - T.stolen.vs_rating)} points</b><span>How often the quadrant's own alliance won, with the white mark at what team ratings predicted</span></figcaption>
  ${out("kept", "Kept it")}${out("neutral", "Left neutral")}${out("stolen", "Lost it")}
  ${TS2 && TS2.trips ? `<p class="cap bz-foot">Taking one is harder than it looks: of ${TS2.trips} trips to a Toggle we could read, ${Math.round(TS2.took / TS2.trips * 100)}% took it, and ${Math.round(TS2.held / Math.max(1, TS2.took) * 100)}% of those steals were still standing at the buzzer.</p>` : ""}
</figure>`;
const tw = TS2?.by_time || [];
const tripWin = tw.length ? `<figure class="sw-chart">
  <figcaption><b>Most steals before 1:00 get taken back</b><span>Trips to a Toggle the camera could read, by when the trip started. Early trips take the Toggle most often, but only ${tw[0] && tw[0].took ? pct(tw[0].held / tw[0].took) : "about a third"} of those steals last to the buzzer.</span></figcaption>
  <div class="tw">${tw.map((x) => { const tk = x.took / Math.max(1, x.trips), hd = x.held / Math.max(1, x.trips); return `<div class="tw-col"><b class="tw-h">${esc(x.label)}</b>
    <div class="tw-big">${Math.round(hd * 100)}%<small>of trips took it and still had it at the buzzer</small></div>
    <div class="tw-bar" role="img" aria-label="${esc(x.label)}: ${Math.round(tk * 100)}% took it, ${Math.round(hd * 100)}% kept it to the buzzer"><i class="tk" style="width:${tk * 100}%"></i><i class="hd" style="width:${hd * 100}%"></i></div>
    <span class="role">${Math.round(tk * 100)}% took it · ${x.trips} trips</span></div>`; }).join("")}</div>
  <p class="cap">Light bar: took the Toggle. Gold: still had it at the buzzer. Late changes are partly hidden, because the camera only reads a Toggle after the robot moves off it.</p>
</figure>` : "";
const MF = S.midfield || {};
const mrow = (k, label) => { const g = MF[k]; if (!g) return ""; return `<div class="bz-row"><span class="bz-k">${label}<small>${g.n} alliances</small></span>
  <div class="bz-bar" role="img" aria-label="${label}: won ${pct(g.won)} when ratings expected ${pct(g.expected)}"><i style="width:${g.won * 100}%"></i><b style="left:${g.expected * 100}%"></b></div>
  <span class="bz-n">${sgn(g.vs_rating)}<small>points vs rating</small></span></div>`; };
const midFig = MF.more ? `<figure class="sw-chart">
  <figcaption><b>Winning the Midfield count is worth about ${Math.round(MF.more.vs_rating)} points</b><span>Alliances by how many robots each side had in the Midfield at the buzzer, with how often they won (white mark: what ratings predicted) and their margin against what ratings predicted</span></figcaption>
  ${mrow("more", "More than them")}${mrow("tie", "Same, at least one each")}${mrow("fewer", "Fewer than them")}
  <p class="cap bz-foot">The rules make one extra robot worth 8 points plus the Center Goal's yellows, but tracked matches show much less. Part of the gap is the scoring a parked robot gives up; part may be counting, since this goes by robot middles and a robot on the tape can be miscounted. In ${pct((MF.none?.n || 0) / Math.max(1, (MF.none?.n || 0) + (MF.more?.n || 0) + (MF.tie?.n || 0) + (MF.fewer?.n || 0) / 1))} of alliance-matches nobody was in the Midfield at the buzzer.</p>
</figure>` : "";
const RT2 = (S.retakes || []).filter((b) => b.back != null);
const retakeFig = RT2.length ? `<figure class="sw-chart">
  <figcaption><b>Late steals stick</b><span>Once a Toggle changed hands in driver control, how often its alliance got it back before the buzzer, by time left when it was taken</span></figcaption>
  <div class="rk">${RT2.map((b) => `<div class="rk-col"><span class="rk-v">${pct(b.back)}</span><i class="back" style="height:${b.back / Math.max(...RT2.map((x) => x.back)) * 100}%"></i><span class="rk-k">${esc(b.label)}</span><small>${b.n} steals${b.secs != null ? ` · back in ${Math.round(b.secs)} s` : ""}</small></div>`).join("")}</div>
  <p class="cap">Back in: the median time to get it back, when it came back.</p>
</figure>` : "";
const H2 = S.habits.filter((h) => h.teams >= 100);
const NOTE = { far_end: "still touching it at the buzzer makes it count for nobody", own_end: "usually means you're defending a Toggle under attack", guard: "a robot sitting there isn't scoring" };
const maxAbs = Math.max(...H2.map((h) => Math.max(Math.abs(h.lo), Math.abs(h.hi))), 5);
const habits = `<figure class="sw-chart wide">
  <figcaption><b>What teams do, and what it's worth</b><span>Points per match beyond what ratings predicted, when a team does more of it than it usually does. The line is the 90% range; grey means the range crosses zero.</span></figcaption>
  <div class="hb">${H2.map((h) => { const clear = h.lo > 0 ? "good" : h.hi < 0 ? "bad" : "flat";
    const pos = (v) => 50 + (v / maxAbs) * 50;
    return `<div class="hb-row ${clear}"><span class="hb-k">${esc(h.name)}<small>${h.how === "per match" ? `${h.common.toFixed(1)} ${h.how}` : `${pct(h.common)} ${h.how}`} on average${NOTE[h.key] ? ` · ${NOTE[h.key]}` : ""}</small></span>
      <div class="hb-plot" role="img" aria-label="${esc(h.name)}: ${sgn(h.points)} points ${esc(h.unit)}"><span class="hb-zero"></span><span class="hb-rng" style="left:${pos(h.lo)}%;width:${pos(h.hi) - pos(h.lo)}%"></span><span class="hb-dot" style="left:${pos(h.points)}%"></span></div>
      <span class="hb-n">${sgn(h.points)}<small>${esc(h.unit)}</small></span></div>`; }).join("")}</div>
</figure>`;
const maxS = Math.max(...S.setups.map((x) => Math.abs(x.vs_rating)));
const setups = `<figure class="sw-chart">
  <figcaption><b>Which alliance setups beat their ratings</b><span>Both robots tracked, each sorted by where it spent driver control</span></figcaption>
  <div class="st">${S.setups.map((x) => `<div class="st-row"><span class="st-k">${esc(x.setup.replace(/^./, (c) => c.toUpperCase()))}<small>${x.n} alliances · won ${pct(x.won)}, expected ${pct(x.expected)}</small></span>
    <div class="st-plot"><span class="st-zero"></span><i class="${x.vs_rating >= 0 ? "up" : "down"}" style="${x.vs_rating >= 0 ? `left:50%;width:${(x.vs_rating / maxS) * 50}%` : `right:50%;width:${(-x.vs_rating / maxS) * 50}%`}"></i></div>
    <span class="st-n">${sgn(x.vs_rating)}</span></div>`).join("")}</div>
  <p class="cap">Locker: a quarter of driver control at the other alliance's Toggles. Guard: 30% at its own. Raider: mostly on the far side. Scorer: the rest.</p>
</figure>`;

const UN = S.uneven || [];
const cellU = (st, wk) => UN.find((x) => x.strong === st && x.weak === wk);
const uneven = UN.length === 4 ? `<figure class="sw-chart">
  <figcaption><b>With an uneven partner, send the weaker robot across</b><span>Alliances whose two teams are 15+ rating points apart: points beyond what ratings predicted, by which robot spent its match travelling (locker or raider)</span></figcaption>
  <div class="un" role="table"><span></span><span class="un-h" role="columnheader">Weaker robot stays home</span><span class="un-h" role="columnheader">Weaker robot travels</span>
  ${["home", "travels"].map((st) => `<span class="un-h un-row" role="rowheader">Stronger robot ${st === "home" ? "stays home" : "travels"}</span>${["home", "travels"].map((wk) => { const c = cellU(st, wk); return `<div class="un-c ${c.vs_rating > 3 ? "good" : c.vs_rating < -3 ? "bad" : ""}" role="cell"><b>${sgn(c.vs_rating)}</b><small>won ${pct(c.won)}, expected ${pct(c.expected)} · ${c.n} alliances</small></div>`; }).join("")}`).join("")}</div>
  <p class="cap">The stronger robot is usually the better scorer, so it stays on the Goals while the weaker one fights for Toggles. Both travelling at times did best of all.</p>
</figure>` : "";
const RK = (S.risk || []).filter((b) => b.lost != null && b.n >= 20);
const riskFig = RK.length ? `<figure class="sw-chart">
  <figcaption><b>Opponents who travel take your Toggles</b><span>Share of an alliance's own Toggles lost at the buzzer, by how many trips to the other alliance's Toggles its two opponents usually make in a match</span></figcaption>
  <div class="rk">${RK.map((b) => `<div class="rk-col"><span class="rk-v">${pct(b.lost)}</span><i style="height:${b.lost / Math.max(...RK.map((x) => x.lost)) * 100}%"></i><span class="rk-k">${b.to >= 99 ? `${b.from}+` : `${b.from}–${b.to}`} trips</span><small>${b.n} Toggles</small></div>`).join("")}</div>
  <p class="cap">Every match plan in Event prep uses this to rate the risk to your Toggles.</p>
</figure>` : "";
const EV = (S.events || []).filter((e) => e.robot_matches >= 60);
const evMax = Math.max(...EV.map((e) => e.trips), 1);
const events = EV.length ? `<figure class="sw-chart wide">
  <figcaption><b>Every event fights over Toggles, local ones included</b><span>Per tracked robot in each match. Toggles stolen at the buzzer only where the camera reads enough Toggle colours.</span></figcaption>
  <div class="evt" role="table"><div class="evt-r evt-h" role="row"><span role="columnheader">Event</span><span role="columnheader" class="evt-th">Trips to their Toggles</span><span role="columnheader">Lockers</span><span role="columnheader">Parks</span><span role="columnheader">Toggles stolen at the buzzer</span></div>
  ${EV.map((e) => `<div class="evt-r${/Cornfield|Great Lakes/.test(e.event) ? " local" : ""}" role="row"><span role="cell">${esc(V.shortEv(e.event))}${/Cornfield|Great Lakes/.test(e.event) ? ' <small class="tag">Illinois</small>' : ""}</span>
    <span role="cell" class="evt-trips"><span class="evt-bar"><i style="width:${(e.trips / evMax) * 100}%"></i></span><b>${e.trips.toFixed(1)}</b></span><span role="cell">${pct(e.lockers)}</span><span role="cell">${pct(e.park)}</span><span role="cell">${e.stolen != null ? pct(e.stolen) : "–"}</span></div>`).join("")}</div>
</figure>` : "";

const PL = S.plays || [];
const mm = (c) => { const k = Math.max(0, Math.round(c)); return `${Math.floor(k / 60)}:${String(k % 60).padStart(2, "0")}`; };
const QN = { S: "Red's bottom", W: "Red's left", N: "Blue's bottom", E: "Blue's left" };
const strip = (p) => Object.entries(p.toggles).sort(([a], [b]) => "SWNE".indexOf(a) - "SWNE".indexOf(b)).map(([q, ser]) => `<span class="pl-k">${QN[q]}</span><div class="pl-bar">${ser.map(([t, c], i) => { const a = Math.max(0, t), b = Math.min(120, i + 1 < ser.length ? ser[i + 1][0] : 120); return b > a ? `<i class="rt-${c}" style="left:${(a / 120) * 100}%;width:${((b - a) / 120) * 100}%"></i>` : ""; }).join("")}</div>`).join("");
const plays = PL.length ? `<div class="pl-wrap"><h3 class="disp pl-h">Watch Toggles change hands</h3><p class="scout-note">Elimination matches where the camera could read the Toggles: each bar is one Toggle through the match, and each button jumps the replay to just before a steal.</p>
  <div class="pl">${PL.map((p) => `<article class="pl-c"><div class="pl-top"><b>${esc(V.shortEv(p.event))} · ${esc(p.match)}</b><span><i class="r">${esc(p.red.join(" "))} ${p.rs}</i> – <i class="b">${p.bs} ${esc(p.blue.join(" "))}</i></span></div>
    <div class="pl-strip">${strip(p)}</div>
    <div class="pl-steals">${p.steals.map((x) => `<button type="button" class="rt-jump" data-replay="${esc(p.id)}" data-t="${(x.t - 4).toFixed(1)}"><b>${mm(x.clock)}</b> ${x.who ? esc(x.who) : x.by === "red" ? "Red" : "Blue"} took ${esc(x.wall)} Toggle${x.held ? ", held it" : ""}</button>`).join("")}</div></article>`).join("")}</div></div>` : "";

/* ---------- 3. for one team: its habits next to what pays ---------- */
const mine = `<div class="sw-team"><form class="find sw-find" autocomplete="off"><label for="sw-q" hidden>Team</label><input id="sw-q" placeholder="Your team, like 2360A" spellcheck="false"><button class="btn solid" type="submit">Compare</button></form><div class="sw-me"></div></div>`;
function compare(id) {
  const R = V.REP[id], F = R?.sections?.fight, el = root.querySelector(".sw-me");
  if (!F) { el.innerHTML = `<p class="scout-note">No tracked matches for ${esc(id)} yet.</p>`; return; }
  try { localStorage.setItem("vv-me", id); } catch {}
  const all = Object.values(V.REP).map((r) => r.sections?.fight).filter((f) => f && f.n >= 3);
  const med = (f) => { const v = all.map(f).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  const share = (o, k) => (o[k] || 0) / Math.max(1, Object.values(o).reduce((a, b) => a + b, 0));
  const rows = [
    ["Trips to their Toggles", F.trips, med((f) => f.trips), (v) => v.toFixed(1), "up", "a match"],
    ["…in the last 25 seconds", F.late, med((f) => f.late), (v) => v.toFixed(1), "up", "a match"],
    ["Time sitting on its own Toggles", F.guard_share, med((f) => f.guard_share), pct, "down", "of driver control"],
    ["Ends the match on its own Toggle", share(F.ends || {}, "own_tog"), med((f) => share(f.ends || {}, "own_tog")), pct, "down", "of matches"],
    ["Ends the match still on their Toggle", share(F.ends || {}, "far_tog"), med((f) => share(f.ends || {}, "far_tog")), pct, "down", "of matches"],
    ["Ends the match parked in the Midfield", share(F.ends || {}, "mid"), med((f) => share(f.ends || {}, "mid")), pct, "up", "of matches"],
  ];
  const rb = (f) => (f.lost_during >= 2 ? f.retook / f.lost_during : null), rbAll = all.map(rb).filter((x) => x != null).sort((a, b) => a - b);
  if (rb(F) != null && rbAll.length > 20) rows.push(["Takes back a Toggle it lost", rb(F), rbAll[Math.floor(rbAll.length / 2)], pct, "up", "of the times"]);
  const verdict = (v, m, dir) => { const more = v > m * 1.15 + 0.01, less = v < m * 0.85 - 0.01; if (!more && !less) return ["about the same as most", "same"]; const good = dir === "up" ? more : less; return [`${more ? "more" : "less"} than most`, good ? "good" : "bad"]; };
  el.innerHTML = `<h4 class="disp sw-me-h">${esc(id)} next to every tracked robot</h4><p class="scout-note">From ${V.nOn(R)}. The middle robot of ${all.length} with three or more tracked matches is the comparison.</p>
    <div class="cmp">${rows.map(([k, v, m, f, dir, u]) => { const [w, cls] = verdict(v, m, dir); const mx = Math.max(v, m) * 1.25 || 1;
      return `<div class="cmp-row ${cls}"><span class="cmp-k">${k}<small>${f(v)} ${u}; most robots ${f(m)} · ${w}</small></span><div class="cmp-bars"><i class="you" style="width:${(v / mx) * 100}%"></i><i class="mid" style="width:${(m / mx) * 100}%"></i></div></div>`; }).join("")}</div>
    <p class="cap">Gold is ${esc(id)}, grey is the middle robot. Green and red mark where it does more or less of what pays.</p>
    <a class="btn ghost" href="#report-${esc(id)}">${esc(id)}'s full Toggle fight</a>`;
}


/* ---------- last-seconds planner ---------- */
const EQ = [["far", "Their bottom Toggle", "far wall", false], ["mine_l", "Your left Toggle", "left wall", true], ["far_r", "Their left Toggle", "right wall", false], ["mine_b", "Your bottom Toggle", "near wall", true]];
const PPS = 70 / 2 / 120;   // a median alliance scores about 70 a match, two robots, 120 seconds
const egRate = (left) => Math.round(left * PPS);
const eg = { park: 1, level: S.trip_success?.by_level ? "local" : "all", answer: false, margin: -6, left: 30, score: egRate(30), cy: 2, me: 0, them: 0, q: { far: ["theirs", 3], mine_l: ["yours", 2], far_r: ["theirs", 2], mine_b: ["yours", 3] } };
const QK = ["far", "far_r", "mine_l", "mine_b"], CS = { yours: "Y", theirs: "T", nobody: "N" }, SC = { Y: "yours", T: "theirs", N: "nobody" };
const egCode = () => [eg.margin, eg.left, eg.score, eg.cy, eg.me, eg.them, eg.answer ? 1 : 0, eg.level, QK.map((k) => CS[eg.q[k][0]] + eg.q[k][1]).join(""), Math.round(eg.park * 100)].join("_");
(() => {   // a shared setup: ?eg=… in the address
  const c = new URLSearchParams(location.search).get("eg"); if (!c) return;
  const p = c.split("_"); if (p.length !== 9 && p.length !== 10) return;
  if (p.length === 10 && [100, 80, 60].includes(+p[9])) eg.park = +p[9] / 100;
  const n = p.slice(0, 7).map(Number); if (n.some((x) => !Number.isFinite(x))) return;
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
  Object.assign(eg, { margin: clampN(n[0], -60, 60), left: [45, 30, 15].includes(n[1]) ? n[1] : 30, score: clampN(n[2], 0, 40), cy: clampN(n[3], 0, 8), me: clampN(n[4], 0, 2), them: clampN(n[5], 0, 2), answer: n[6] === 1, level: ["local", "signature", "all"].includes(p[7]) ? p[7] : eg.level });
  const qs = p[8].match(/[YTN]\d/g) || [];
  if (qs.length === 4) QK.forEach((k, i) => { eg.q[k] = [SC[qs[i][0]], +qs[i][1]]; });
})();
const TB = S.trip_success?.by_time || [];
const RT = S.retakes || [];
const TBL = { all: TB, ...(S.trip_success?.by_level || {}) }, RTL = { all: RT, ...(S.retakes_level || {}) };
const rate = {
  flip: (left) => { const b = (TBL[eg.level] || TB)[left <= 25 ? 2 : 1]; return b && b.trips ? { p: (b.took / b.trips) * (b.held / Math.max(1, b.took)), took: b.took / b.trips, held: b.held / Math.max(1, b.took), n: b.trips } : null; },
  back: (left) => { const b = (RTL[eg.level] || RT)[left > 45 ? 0 : left > 20 ? 1 : 2]; return b && b.back != null ? { p: b.back, n: b.n } : null; },
};
const egVal = (s) => Object.values(s.q).reduce((a, [c, y]) => a + 10 * y * (c === "yours" ? 1 : c === "theirs" ? -1 : 0), 0) + 10 * s.cy * Math.sign(s.me - s.them) + 8 * (s.me - s.them);
const PARK = (S.habits || []).find((h) => h.key === "park");
const NM = { far: "their bottom Toggle", far_r: "their left Toggle", mine_b: "your bottom Toggle", mine_l: "your left Toggle" };
// moves for one side, written in your frame: "us" sets Toggles to yours, "them" to theirs
function egMoves(s, side) {
  const out = [], fr = rate.flip(s.left), bk = rate.back(s.left), mine = side === "us" ? "yours" : "theirs";
  for (const [k, , , own] of EQ) {
    const [c, y] = s.q[k];
    if (c === mine || !y) continue;
    const home = side === "us" ? own : !own;   // a Toggle on this side's own wall
    const r = home ? bk : fr;
    if (!r) continue;
    out.push({ k, name: home ? `Take back ${NM[k]}` : `Flip ${NM[k]}`, p: r.p, apply: (t) => { t.q[k] = [mine, t.q[k][1]]; }, own: home });
  }
  // guarding a Toggle you already have: it doesn't score, but a steal against it works about half as often
  for (const [k, , , own] of EQ) {
    const [c, y] = s.q[k], home = side === "us" ? own : !own;
    if (home && c === mine && y) out.push({ k, name: `Guard ${NM[k]}`, p: 1, apply: () => {}, guard: true });
  }
  return out;
}
// parking is the last move of the match: any robot that isn't guarding can drive into the Midfield in the last seconds
const parkMove = (side) => ({ k: "park", name: "Park in the Midfield", p: eg.park, apply: side === "us" ? (t) => { t.me += 1; } : (t) => { t.them += 1; }, park: true });
function withParks(jobs, free, side) {
  const can = free - jobs.filter((m) => m.guard).length, out = [];
  for (let n = 0; n <= can; n++) out.push([...jobs, ...Array.from({ length: n }, () => parkMove(side))]);
  return out;
}
function egCombos(mv, free) {   // every way to give up to \`free\` robots a job, at most one robot per job
  const plans = [];
  const pick = (start, left, chosen) => {
    plans.push(chosen.slice());
    if (!left) return;
    for (let i = start; i < mv.length; i++) { chosen.push(mv[i]); pick(i + 1, left - 1, chosen); chosen.pop(); }
  };
  pick(0, free, []);
  return plans;
}
const Phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
// your chance to be ahead when you run plan P and they run plan Q (theirs land after yours, so a retake beats a steal)
const PARK_S = 5;   // seconds before the buzzer a robot needs to get into the Midfield
const GD = S.guard || {}, GF = GD.guarded_threat && GD.open_threat && GD.open_threat.lost ? GD.guarded_threat.lost / GD.open_threat.lost : 0.55;
const guarded = (A, B) => { const g = new Set(A.filter((m) => m.guard).map((m) => m.k)); return B.map((m) => (!m.guard && !m.park && g.has(m.k) ? { ...m, p: m.p * GF } : m)); };
function egEval(s, P0, Q0) {
  const P = guarded(Q0, P0), Q = guarded(P0, Q0);
  const base = egVal(s), sd = 6 + 0.3 * s.left, fu = Math.max(0, 2 - s.me), ft = Math.max(0, 2 - s.them), all = [...P, ...Q];
  // a robot that parks drives in during the last few seconds, so it only gives up that bit of scoring
  const late = Math.max(0, 1 - PARK_S / s.left);
  const scoring = (A, free) => {   // robots still scoring: a robot with a job scores nothing; a scorer that parks stops a few seconds early
    const jobs = A.filter((m) => !m.park), parks = A.length - jobs.length, idle = jobs.filter((m) => !m.guard).length;
    const parkedScorers = Math.max(0, parks - idle);
    return free - jobs.length - parkedScorers + parkedScorers * late;
  };
  const end = (t) => s.margin + egVal(t) - base + scoring(P, fu) * s.score - scoring(Q, ft) * s.score;
  let win = 0, exp = 0;
  for (let m = 0; m < 1 << all.length; m++) {
    const t = { ...s, q: { ...s.q } }; let pr = 1;
    all.forEach((mv, i) => { if (m >> i & 1) { pr *= mv.p; mv.apply(t); } else pr *= 1 - mv.p; });
    if (!pr) continue;
    const fin = end(t); win += pr * Phi(fin / sd); exp += pr * fin;
  }
  const t = { ...s, q: { ...s.q } }; P.forEach((mv) => mv.apply(t));   // yours all work, theirs all miss
  return { win, exp, best: end(t) };
}
// what most teams do: keep scoring, and park about as often as tracked robots do
const PARK_USUAL = PARK?.common ?? 0.15;
const usual = (tf) => Array.from({ length: tf }, () => ({ ...parkMove("them"), p: PARK_USUAL * eg.park }));
function egPlans(s, answer) {
  const free = Math.max(0, 2 - s.me), tf = Math.max(0, 2 - s.them);
  const theirs = egCombos(egMoves(s, "them"), tf).flatMap((J) => withParks(J, tf, "them"));
  return egCombos(egMoves(s, "us"), free).flatMap((J) => withParks(J, free, "us")).map((P) => {
    const calm = egEval(s, P, usual(tf));
    let worst = calm, reply = [];
    for (const Q of theirs) { const r = egEval(s, P, Q); if (r.win < worst.win - 1e-9) { worst = r; reply = Q; } }
    return { ch: P, free, ...(answer ? worst : calm), calm, worst, reply, tf };
  }).sort((a, b) => b.win - a.win || b.exp - a.exp);
}
const planName = (p) => {
  const jobs = p.ch.filter((m) => !m.park).map((m) => m.name.charAt(0).toLowerCase() + m.name.slice(1)), parks = p.ch.length - jobs.length;
  if (!p.free) return "Stay parked";
  const scorers = p.free - jobs.length, bits = [...jobs];
  if (scorers) bits.push(scorers === 2 ? "both robots keep scoring" : jobs.length ? "the other keeps scoring" : "keep scoring");
  let t = bits.join(" and ");
  if (parks) t += `, then ${parks === p.free ? (p.free === 2 ? "both park" : "park") : parks === 1 ? "one parks" : "both park"} in the Midfield in the last seconds`;
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const pw = (v) => v > 0.99 ? "99%+" : v < 0.01 ? "<1%" : pct(v);
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))}`;
const step = (key, v, lo, hi, lab) => `<span class="eg-step" data-k="${key}" data-lo="${lo}" data-hi="${hi}"><button type="button" aria-label="Fewer ${lab}">−</button><output aria-live="polite">${v}</output><button type="button" aria-label="More ${lab}">+</button></span>`;
const card = ([k, name, wall, own]) => { const [c, y] = eg.q[k]; return `<div class="eg-card eg-${k} ${c}">
  <b>${name}<small>${wall} · yellow halves in its quadrant</small></b>
  <div class="seg eg-seg" role="group" aria-label="${name} shows">${["yours", "theirs", "nobody"].map((v) => `<button type="button" data-q="${k}" data-v="${v}" aria-pressed="${c === v}">${v === "yours" ? "Yours" : v === "theirs" ? "Theirs" : "Neither"}</button>`).join("")}</div>
  <label class="eg-y">${step(`q.${k}`, y, 0, 8, "yellow halves")} yellows</label></div>`; };
const PRESETS = [
  { label: "Close, Center up for grabs", margin: -6, left: 30, cy: 3, me: 0, them: 0, q: { far: ["theirs", 3], mine_l: ["yours", 2], far_r: ["theirs", 2], mine_b: ["yours", 3] } },
  { label: "Down 30", margin: -30, left: 30, cy: 1, me: 0, them: 1, q: { far: ["theirs", 4], mine_l: ["yours", 2], far_r: ["theirs", 3], mine_b: ["yours", 2] } },
  { label: "Up 12, they stole one", margin: 12, left: 15, cy: 2, me: 1, them: 0, q: { far: ["theirs", 2], mine_l: ["theirs", 3], far_r: ["theirs", 2], mine_b: ["yours", 3] } },
  { label: "Both parked, 0:15", margin: -4, left: 15, cy: 4, me: 1, them: 2, q: { far: ["theirs", 2], mine_l: ["yours", 2], far_r: ["nobody", 2], mine_b: ["yours", 2] } },
];
const endgame = `<figure class="sw-chart wide eg" id="eg">
  <figcaption><b>Last seconds: what's each move worth</b><span>Set up the field the way it looks right now. The planner tries every way to use your free robots and gives the chance each one leaves you ahead at the buzzer, using how often moves like it worked in tracked matches. Switch the other alliance to answering and it assumes they pick the reply that hurts each plan most.</span></figcaption>
  <div class="eg-grid">
    <div class="eg-left"><div class="eg-field">
      ${card(EQ[0])}${card(EQ[1])}
      <div class="eg-card eg-mid"><b>Midfield<small>yellow halves on the Center Goal, robots parked</small></b>
        <label class="eg-y">${step("cy", eg.cy, 0, 8, "yellow halves")} yellows</label>
        <label class="eg-y">${step("me", eg.me, 0, 2, "of your robots")} yours parked</label>
        <label class="eg-y">${step("them", eg.them, 0, 2, "of their robots")} theirs parked</label></div>
      ${card(EQ[2])}${card(EQ[3])}
    </div>
    <p class="eg-legend"><span><i class="g"></i>Where your best plan acts</span><span><i class="r"></i>Where their best reply hits</span></p></div>
    <div class="eg-side">
      <div class="eg-pre"><span>Try</span>${PRESETS.map((p, i) => `<button type="button" class="chipbtn" data-p="${i}">${p.label}</button>`).join("")}<button type="button" class="chipbtn eg-share">Copy a link to this setup</button></div>
      <div class="eg-knobs">
        <label class="eg-k">Score now<span class="eg-mrg"><input type="range" min="-60" max="60" step="2" value="${eg.margin}" aria-label="Your score minus theirs"><output></output></span></label>
        <div class="eg-k">Time left<div class="seg eg-time" role="group" aria-label="Time left">${[45, 30, 15].map((v) => `<button type="button" data-t="${v}" aria-pressed="${v === eg.left}">0:${v}</button>`).join("")}</div></div>
        ${S.trip_success?.by_level ? `<div class="eg-k">Rates from<div class="seg eg-lvl" role="group" aria-label="Which events the success rates come from">${[["local", "Local events"], ["signature", "Signature events"], ["all", "All"]].map(([v, l]) => `<button type="button" data-l="${v}" aria-pressed="${eg.level === v}">${l}</button>`).join("")}</div></div>` : ""}
        <div class="eg-k">The other alliance<div class="seg eg-ans" role="group" aria-label="What the other alliance does"><button type="button" data-a="0" aria-pressed="${!eg.answer}">Plays like most teams</button><button type="button" data-a="1" aria-pressed="${eg.answer}">Answers with its best move</button></div></div>
<div class="eg-k">Parking works<div class="seg eg-park" role="group" aria-label="How often a robot that goes to park gets in">${[[1, "Every time"], [0.8, "4 in 5"], [0.6, "3 in 5"]].map(([v, l]) => `<button type="button" data-pk="${v}" aria-pressed="${eg.park === v}">${l}</button>`).join("")}</div></div>
        <label class="eg-k">A robot that keeps scoring adds ${step("score", eg.score, 0, 40, "points")} points, theirs too<small class="eg-hint">A typical robot adds about this much in the time left: a median alliance scores 70 a match.</small></label>
      </div>
      <p class="eg-sr" aria-live="polite"></p><div class="eg-out"></div>
    </div>
  </div>
  <div class="eg-rules"><div class="eg-rh"><b>Rules of thumb</b><button type="button" class="chipbtn eg-print">Print for the drive team</button></div><span>Drawn from the planner run over a few hundred setups with 0:30 and 0:15 left, and from what tracked matches show about steals.</span><ol>
    <li><b>Fight for Toggles first, park in the last few seconds.</b> A Toggle decides every yellow half in its quadrant, so one over five yellow halves swings 100 points, far more than parking's 8. Parking only needs the last 5 to 2 seconds: whichever robot isn't on a Toggle (or can get clear of one) drives into the Midfield then. In tracked matches ending parked netted about ${PARK ? sgn(PARK.points) : "+2"} a match: small, but nearly free if it comes at the very end.</li>
    <li><b>Behind against a team that fights back, go for Toggles, then park.</b> Down 10 or more against a team that will answer, the planner sends both robots at their most loaded quadrants and parks them after, knowing a late trip takes the Toggle only about 1 time in ${TB[2] && TB[2].took ? Math.round(TB[2].trips / TB[2].took) : 8}. In Signature matches with a live score, alliances down 15 or more with a minute left that made two or more Toggle trips came back 49% of the time, against 31% for those that made one or none (118 alliances).</li>
    <li><b>Ahead, don't gamble.</b> Keep scoring, then park at the end. A flip attempt pulls a robot away for a small chance at points you don't need. Up 20 or more against a team that will come for your Toggles, guard the one over the most yellows: a robot near its own Toggle late cut how often it was lost, when the other alliance came, from ${GD.open_threat ? pct(GD.open_threat.lost) : "22%"} to ${GD.guarded_threat ? pct(GD.guarded_threat.lost) : "12%"}.</li>
    <li><b>Count the Midfield before the buzzer.</b> Two of theirs against one of yours hands them the Center Goal's yellows. A tie gives them to nobody.</li>
    <li><b>Watch your Toggles from 0:25.</b> A Toggle stolen in the last 20 seconds came back only ${RT[2] && RT[2].back != null ? pct(RT[2].back) : "10%"} of the time, against ${RT[0] && RT[0].back != null ? pct(RT[0].back) : "62%"} earlier. A robot scoring near them makes a late steal harder, and once one is taken there's rarely time to win it back.</li>
    <li><b>Last 3 seconds, hands off.</b> A Toggle a robot is touching at the buzzer counts for nobody, yours included.</li>
  </ol></div>
  <p class="cap">Success rates come from every tracked trip at this point in a match, good robots and bad, so treat them as a floor for a robot built to flip. Parking works as often as you set it to, for both sides; pushing and crowding can keep a robot out. Every robot not on a job is assumed to keep scoring, on both sides; teams that play like most park about ${pct(PARK?.common ?? 0.15)} of the time; and the chances allow for the usual swing in the time left. The planner can't see defense or Pins, so it's a guide to what's at stake, not a promise.</p>
</figure>`;
function egRender() {
  const f = root.querySelector("#eg"); if (!f) return;
  const o = f.querySelector(".eg-mrg output"), m = eg.margin;
  o.textContent = m > 0 ? `Up ${m}` : m < 0 ? `Down ${-m}` : "Tied";
  for (const [k] of EQ) { const el = f.querySelector(`.eg-${k}`); el.classList.remove("yours", "theirs", "nobody"); el.classList.add(eg.q[k][0]); }
  const P = egPlans(eg, eg.answer), now = P.find((p) => !p.ch.length), top = P.slice(0, 4);
  if (!top.includes(now) && now) top.push(now);
  const fr = rate.flip(eg.left), bk = rate.back(eg.left);
  const free = Math.max(0, 2 - eg.me), lc = (x) => x.charAt(0).toLowerCase() + x.slice(1);
  const rep = (p) => lc(planName({ ch: p.reply, free: p.tf })).replace(/^keep scoring$/, "keep scoring").replace(/^both robots keep scoring$/, "keep both robots scoring");
  const B = P[0];
  const hot = new Set(B.ch.map((x) => (x.park ? "mid" : x.k))), cold = new Set(eg.answer || B.worst.win < B.calm.win - 0.03 ? B.reply.map((x) => (x.park ? "mid" : x.k)) : []);
  f.querySelectorAll(".eg-card").forEach((el) => { const k = [...el.classList].find((c) => c.startsWith("eg-") && c !== "eg-card").slice(3); el.classList.toggle("act", hot.has(k)); el.classList.toggle("threat", cold.has(k)); });
  f.querySelector(".eg-sr").textContent = free ? `Best: ${planName(B)}, ahead ${pw(B.win)} of the time.` : "Both your robots are parked.";
  f.querySelector(".eg-out").innerHTML = `<p class="eg-head">${free ? `Best: <b>${esc(planName(B))}</b>` : "Both your robots are parked"}</p>
    <ol class="eg-plans">${top.map((p) => `<li class="${p === B ? "best" : ""}"><span class="eg-pn">${esc(planName(p))}</span><span class="eg-bar"><i style="width:${Math.round(p.win * 100)}%"></i></span><span class="eg-pw">${pw(p.win)}<small>ahead</small></span><span class="eg-pm">${p.ch.some((x) => x.p < 1) || (eg.answer && p.reply.length) ? `Ends about ${signed(p.best)} if ${eg.answer && p.reply.length ? "your moves all work and theirs miss" : "it all works"}, ${signed(p.exp)} on average` : `Ends about ${signed(p.best)}`}${eg.answer && p.reply.length ? `. Their best reply: ${esc(rep(p))}` : ""}</span></li>`).join("")}</ol>
    <p class="eg-note">${fr ? `At this point${eg.level === "local" ? " at local events" : eg.level === "signature" ? " at Signature events" : ""}, a trip to the other alliance's Toggle took it ${pct(fr.took)} of the time and ${pct(fr.held)} of those held to the buzzer (${fr.n} trips). ` : ""}${bk ? `A stolen Toggle came back ${pct(bk.p)} of the time from here (${bk.n} steals).` : ""}${B.ch.some((x) => x.park) && PARK ? ` In tracked matches, ending parked was worth only about ${sgn(PARK.points)} points on average, so check the setup: parking pays most when the Center Goal holds yellows and the robot count can flip.` : ""}</p>
    ${!eg.answer && B.reply.length && B.worst.win < B.calm.win - 0.03 ? `<p class="eg-warn"><b>If they answer well,</b> their best reply is to ${esc(rep(B))}, which drops you to ${pw(B.worst.win)}. ${B.reply.some((x) => !x.park && !x.own) ? "That reply goes for your Toggles: a robot scoring near them makes it harder." : ""}</p>` : ""}`;
}

const JUMP = [["eg", "Last-seconds planner"], ["won-steals", "When steals stick"], ["won-habits", "What habits are worth"], ["won-setups", "Alliance setups"], ["won-you", "Compare your team"], ["won-plays", "Watch steals"]];
root.querySelector(".won-body").innerHTML = intro + `<nav class="won-jump" aria-label="In this section">${JUMP.map(([id, l]) => `<a class="chipbtn" href="#${id}">${l}</a>`).join("")}</nav>` + endgame + `<div class="sw-grid" id="won-steals">${timing}${buzzer}</div><div class="sw-grid">${riskFig}${tripWin.replace('class="sw-chart"', 'class="sw-chart tw-fig"')}</div><div class="sw-grid">${retakeFig}${midFig}</div><div id="won-habits">${habits}</div><div class="sw-grid" id="won-setups">${setups}${uneven}</div><div class="sw-grid" id="won-you">${events.replace('class="sw-chart wide"', 'class="sw-chart"')}${mine}</div><div id="won-plays">${plays}</div>`;
root.querySelectorAll(".won-jump a").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); root.querySelector(a.getAttribute("href"))?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); }));
root.querySelector(".sw-find").addEventListener("submit", (e) => { e.preventDefault(); const id = root.querySelector("#sw-q").value.trim().toUpperCase(); if (id) compare(id); });
let me = "2360A"; try { me = localStorage.getItem("vv-me") || me; } catch {}
window.addEventListener("vv-compare", (e) => { root.querySelector("#sw-q").value = e.detail; compare(e.detail); });
root.querySelector("#sw-q").value = me; compare(me);

/* ---------- the animation loop ---------- */
const st = root.querySelector(".sw"), bot = st.querySelector(".sw-bot"), tog = st.querySelector(".sw-tog"), ring = st.querySelector(".sw-ring circle");
const ys = [...st.querySelectorAll(".sw-y")], clock = st.querySelector(".sw-clock"), rs = st.querySelector(".sw-score .r i"), bs = st.querySelector(".sw-score .b i");
const steps = [...st.querySelectorAll(".sw-step")];
const TXT = {
  steal: steps.map((p) => p.textContent),
  touch: null,
  mid: ["Red leads by 6. Red has a robot parked in the Midfield and blue has none, so the two yellow halves on the Center Goal are red's: 20 points, plus 8 for the parked robot.",
    "With twelve seconds left, a blue robot heads for the middle instead of a Toggle.",
    "It gets into the Midfield. Now it's one robot each, a tie, so the Center Goal's yellows belong to nobody: red loses 20.",
    "Blue's robot also scores 8 for ending in the Midfield. Blue wins by 22 from 6 behind, without touching a Pin."],
};
TXT.touch = [...TXT.steal.slice(0, 3), steps[3].dataset.touch];
const DUR = 9;   // seconds per loop
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => 1 - Math.pow(1 - t, 3);
let mode = "steal";
const MIDPATH = [[1100, 700], [850, 560], [560, 380], [330, 250]];
const cys = [...st.querySelectorAll(".sw-cy")], rbot = st.querySelector(".sw-rbot");
function drawMid(t) {
  const drive = ease(clamp((t - 1.2) / 3.0, 0, 1));
  const [x, y] = along(MIDPATH, drive);
  bot.setAttribute("transform", `translate(${X(x)} ${Y(y)})`);
  tog.classList.remove("flipped", "neutral"); tog.style.transform = ""; ring.style.opacity = 0;
  ys.forEach((el) => el.classList.remove("blue", "none"));
  const tie = t > 4.5;
  cys.forEach((el) => el.classList.toggle("none", tie));
  rs.textContent = tie ? 74 : 94; bs.textContent = t > 6.8 ? 96 : 88;
  const left = t < 1.2 ? 12 : t > 6.8 ? 0 : Math.max(0, Math.ceil(12 - (t - 1.2) * (12 / 5.6)));
  clock.textContent = `0:${String(left).padStart(2, "0")}`;
  st.classList.toggle("final", t > 6.8); st.classList.remove("flip", "dead"); st.classList.toggle("tie", tie);
  const k = t < 1.2 ? 0 : t < 4.5 ? 1 : t < 6.8 ? 2 : 3;
  steps.forEach((p, i) => p.classList.toggle("on", i === k));
}
function draw(t) {   // t: seconds into the loop
  floatDeltas(t);
  st.classList.toggle("m-mid", mode === "mid");
  if (mode === "mid") return drawMid(t);
  st.classList.remove("tie");
  cys.forEach((el) => el.classList.remove("none"));
  const touch = mode === "touch";
  const drive = ease(clamp((t - 1.2) / 2.6, 0, 1)), back = touch ? 0 : ease(clamp((t - 5.8) / 1.0, 0, 1));
  let [x, y] = along(PATH, drive);
  if (back > 0) { x += (BACK[0] - PATH[PATH.length - 1][0]) * back; y += (BACK[1] - PATH[PATH.length - 1][1]) * back; }
  bot.setAttribute("transform", `translate(${X(x)} ${Y(y)})`);
  const flip = clamp((t - 4.0) / 0.5, 0, 1);
  tog.classList.toggle("flipped", flip >= 0.5);
  tog.style.transform = `scaleX(${Math.abs(1 - 2 * flip)})`;
  ring.style.opacity = flip > 0 && flip < 1 ? 1 : t > 4.5 && t < 5.4 ? 1 - (t - 4.5) / 0.9 : 0;
  ring.setAttribute("r", 10 + Math.max(0, t - 4.5) * 40);
  const dead = touch && t > 6.8;   // touched at the buzzer: the Toggle counts as neutral, its yellows for nobody
  ys.forEach((el, i) => { el.classList.toggle("blue", !dead && t > 4.6 + i * 0.25); el.classList.toggle("none", dead); });
  tog.classList.toggle("neutral", dead); st.classList.toggle("dead", dead);
  const moved = ys.filter((_, i) => t > 4.6 + i * 0.25).length;
  rs.textContent = 94 - 10 * moved; bs.textContent = dead ? 88 : 88 + 10 * moved;
  const left = t < 1.2 ? 12 : t > 6.8 ? 0 : Math.max(0, Math.ceil(12 - (t - 1.2) * (12 / 5.6)));
  clock.textContent = `0:${String(left).padStart(2, "0")}`;
  st.classList.toggle("final", t > 6.8); st.classList.toggle("flip", t > 4.6);
  const k = t < 1.2 ? 0 : t < 4.0 ? 1 : t < 5.8 ? 2 : 3;
  steps.forEach((p, i) => p.classList.toggle("on", i === k));
}
// score changes float up from the score they change
const dR = st.querySelector(".sw-score .r .sw-d"), dB = st.querySelector(".sw-score .b .sw-d");
const DELTAS = { steal: [["r", 4.6, "−30"], ["b", 4.6, "+30"]], touch: [["r", 4.6, "−30"], ["b", 4.6, "+30"], ["b", 6.8, "−30"]], mid: [["r", 4.5, "−20"], ["b", 6.8, "+8"]] };
function floatDeltas(t) {
  for (const [side, el] of [["r", dR], ["b", dB]]) {
    const ev = DELTAS[mode].filter(([s0, at]) => s0 === side && t >= at && t < at + 1.4).pop();
    if (!ev || reduced) { el.style.opacity = 0; continue; }
    const a = t - ev[1];
    el.textContent = ev[2]; el.classList.toggle("up", ev[2][0] === "+");
    el.style.opacity = a < 0.15 ? a / 0.15 : a > 1.0 ? Math.max(0, (1.4 - a) / 0.4) : 1;
    el.style.transform = `translateY(${4 + a * 12}px)`;
  }
}
let t0 = null, playing = false, visible = false;
function loop(now) {
  if (!playing) return;
  if (t0 == null) t0 = now;
  const t = (now - t0) / 1000;
  if (t > DUR) { if (reduced) { playing = false; draw(7.5); return; } t0 = now; }
  if (visible) draw(Math.min(t, DUR));
  requestAnimationFrame(loop);
}
const play = () => { t0 = null; if (!playing) { playing = true; requestAnimationFrame(loop); } };
st.querySelector(".sw-play").addEventListener("click", play);
st.querySelectorAll(".sw-mode button").forEach((b) => b.addEventListener("click", () => {
  mode = b.dataset.m;
  st.querySelectorAll(".sw-mode button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  steps.forEach((p, i) => { p.textContent = TXT[mode][i]; });
  if (reduced) draw(7.5); else play();
}));
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduced && !playing) play(); }, { threshold: 0.3 }).observe(st);
draw(reduced ? 7.5 : 0);

{
  const f = root.querySelector("#eg");
  f.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.q) { eg.q[b.dataset.q][0] = b.dataset.v; b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.dataset.pk) { eg.park = +b.dataset.pk; b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.dataset.l) { eg.level = b.dataset.l; b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.dataset.a) { eg.answer = b.dataset.a === "1"; b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.dataset.t) { eg.left = +b.dataset.t; eg.score = egRate(eg.left); f.querySelector('.eg-step[data-k="score"] output').textContent = eg.score; b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (b.closest(".eg-step")) {
      const sp = b.closest(".eg-step"), k = sp.dataset.k, d = b === sp.firstElementChild ? -1 : 1, by = k === "score" ? 2 : 1;
      const get = () => k.startsWith("q.") ? eg.q[k.slice(2)][1] : eg[k];
      const v = Math.max(+sp.dataset.lo, Math.min(+sp.dataset.hi, get() + d * by));
      if (k.startsWith("q.")) eg.q[k.slice(2)][1] = v; else eg[k] = v;
      sp.querySelector("output").textContent = v;
    } else return;
    egRender();
  });
  f.querySelectorAll(".eg-pre button[data-p]").forEach((b) => b.addEventListener("click", () => {
    const p = PRESETS[+b.dataset.p];
    Object.assign(eg, { margin: p.margin, left: p.left, cy: p.cy, me: p.me, them: p.them, score: egRate(p.left), q: JSON.parse(JSON.stringify(p.q)) });
    f.querySelector(".eg-mrg input").value = eg.margin;
    f.querySelectorAll(".eg-time button").forEach((x) => x.setAttribute("aria-pressed", +x.dataset.t === eg.left));
    f.querySelectorAll(".eg-seg button").forEach((x) => x.setAttribute("aria-pressed", eg.q[x.dataset.q][0] === x.dataset.v));
    f.querySelectorAll(".eg-step").forEach((sp) => { const k = sp.dataset.k; sp.querySelector("output").textContent = k.startsWith("q.") ? eg.q[k.slice(2)][1] : eg[k]; });
    egRender();
  }));
  f.querySelector(".eg-share").addEventListener("click", async (e) => {
    const u = new URL(location.href); u.searchParams.set("eg", egCode()); u.hash = "won";
    const b = e.currentTarget, was = b.textContent;
    try { await navigator.clipboard.writeText(u.toString()); b.textContent = "Link copied"; } catch { history.replaceState(null, "", u); b.textContent = "Link is in the address bar"; }
    setTimeout(() => { b.textContent = was; }, 2200);
  });
  if (new URLSearchParams(location.search).has("eg")) setTimeout(() => f.scrollIntoView({ block: "start" }), 300);
  f.querySelector(".eg-print").addEventListener("click", () => {
    const was = document.body.dataset.print || ""; document.body.dataset.print = "rules";
    const back = () => { document.body.dataset.print = was; window.removeEventListener("afterprint", back); };
    window.addEventListener("afterprint", back); window.print();
  });
  f.querySelector(".eg-mrg input").addEventListener("input", (e) => { eg.margin = +e.target.value; egRender(); });
  egRender();
}
