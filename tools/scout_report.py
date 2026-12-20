"""Full scouting reports: how a team plays, from every match where we know which robot it is.

Everything here comes from the tracked paths, not from reading scores:
- autonomous: the 15-second route, where it starts, and whether it is the same route
  from match to match
- defence: driver-control time on the other side of the Autonomous Line, and time
  right next to an opponent robot
- toggles: Toggle flips seen (tools/toggle_flips.py); time merely near a Toggle is not used
- goals: time spent at each kind of Goal (own Alliance Goals, neutral Quadrant Goals,
  the Center Goal, the other alliance's Goals)
- endgame: where it is in the last 10 seconds
- quals and eliminations, side by side
Each finding carries "moments": (match id, seconds into the match) to watch it happen.

Writes site2/data/reports.json: {team: {"n", "matches": [...], "summary": [sentences],
"sections": {...}}}.
Usage: python -m tools.scout_report --raw DIR --index site2/data/replays/index.json --out site2/data/reports.json
"""
import sys, argparse, json, os, re
import numpy as np
from vexvision import field as F
from tools.export_replay import smooth

SURE = 0.75
NEAR_GOAL = 450.0        # mm, robot centre to goal centre: working that goal
NEAR_OPP = 760.0         # mm, centre to centre: bumping or blocking an opponent
AUTON = 15.0

FLIPS = {}   # match id -> Toggle flips, from tools/toggle_flips.py
REPLAYS = ""  # replay folder: each replay carries "toggles", the colour each readable Toggle showed (tools/toggle_flips.py)
SCALE = {}  # Pin undercount per kind of stream (data/strategy/credit_scale.json, tools/stackreader/source_scale.py)

# The Toggle fight. Walls in each team's own frame: own Toggles bottom (S) and left (W), far ones top (N) and right (E).
TOG_NEAR = 650.0         # mm, robot centre to the Toggle's centre: at the Toggle
OWN_WALL = {"red": {"S": "own_bottom", "W": "own_left", "N": "far_top", "E": "far_right"},
            "blue": {"N": "own_bottom", "E": "own_left", "S": "far_top", "W": "far_right"}}
TOG_OWN = {"own_bottom": (0.0, -1780.0), "own_left": (-1780.0, 0.0), "far_top": (0.0, 1780.0), "far_right": (1780.0, 0.0)}

def role_of(f):
    """Locker: a quarter of driver control at the far Toggles. Guard: 30% at its own. Raider: mostly on the
    far side. Scorer: the rest (mostly home, working Goals)."""
    if f["far_tog"] >= 0.25:
        return "locker"
    if f["own_tog"] >= 0.30:
        return "guard"
    if f["other_side"] >= 0.45:
        return "raider"
    return "scorer"

def toggle_ends(mid, al, td):
    """For one match and alliance: own Toggles at the end of autonomous, and every readable Toggle at the buzzer."""
    p = os.path.join(REPLAYS, mid + ".json")
    if not REPLAYS or not os.path.exists(p):
        return None
    ser = json.load(open(p)).get("toggles") or {}
    oth = "blue" if al == "red" else "red"
    out = {"auton": {}, "end": {}, "series": {}}
    for q, s in ser.items():
        w = OWN_WALL[al][q]
        out["series"][w] = [[t if t <= AUTON else AUTON + (t - td), c] for t, c in s if t <= td + 105]
        a = [c for t, c in s if t <= 15]
        e = [c for t, c in s if t <= td + 105]
        if a and w.startswith("own"):
            out["auton"][w] = "set" if a[-1] == al else "wrong" if a[-1] == oth else "neutral"
        if e:
            out["end"][w] = "ours" if e[-1] == al else "theirs" if e[-1] == oth else "neutral"
    return out

def flip(x, y, alliance):
    """Turn the field so the team's own side is always where red's is."""
    return (x, y) if alliance == "red" else (-x, -y)

def path_of(r, track, t0):
    h = [(p[0] - t0, p[1], p[2], p[3]) for p in r["raw_tracks"][str(track)]]
    if len(h) < 10:
        return None
    sm = smooth(h)
    return np.array([[p[0], p[1] * 1000, p[2] * 1000, p[4]] for p in sm], float)   # t, x, y, seen

def goal_kind(g, alliance):
    if g.kind == "center":
        return "center"
    if g.kind == "neutral":
        return "neutral"
    return "own" if g.kind == alliance else "opp"

OWN_NAMES = {"C": "the Center Goal", "SW": "its own bottom Alliance Goal", "WS": "its own left Alliance Goal",
             "NE": "the other alliance's top Goal", "EN": "the other alliance's right Goal",
             "NW": "the top-left neutral Goal", "WN": "the left neutral Goal", "ES": "the right neutral Goal",
             "SE": "the bottom-right neutral Goal"}
FLIP = {"C": "C", "SW": "NE", "WS": "EN", "NE": "SW", "EN": "WS", "NW": "SE", "WN": "ES", "ES": "WN", "SE": "NW"}

def goal_name(gname, alliance):
    """Name a goal as seen from the team's own side (own side at bottom left)."""
    return OWN_NAMES[gname if alliance == "red" else FLIP[gname]]

TOGGLE_NAMES = {"S": "its own bottom Toggle", "W": "its own left Toggle", "N": "the other alliance's top Toggle", "E": "the other alliance's right Toggle"}

def match_features(r, rb, meta):
    t0 = r.get("t_start") or 0.0
    td = (r.get("t_driver") or (t0 + AUTON)) - t0
    me = path_of(r, rb["track"], t0)
    if me is None:
        return None
    others = {x["track"]: (x["alliance"], path_of(r, x["track"], t0)) for x in r["robots"] if x["track"] != rb["track"]}
    t, x, y = me[:, 0], me[:, 1], me[:, 2]
    dt = np.r_[np.diff(t), 0.0]
    auton = (t >= 0) & (t < AUTON)
    driver = (t >= td) & (t <= td + 105)
    al = rb["alliance"]
    # opponents' positions at my sample times
    opp_d = np.full(len(t), np.inf)
    for tr, (a2, p) in others.items():
        if a2 == al or p is None:
            continue
        ox = np.interp(t, p[:, 0], p[:, 1]); oy = np.interp(t, p[:, 0], p[:, 2])
        opp_d = np.minimum(opp_d, np.hypot(ox - x, oy - y))
    side = np.array([F.side_of(a, b) for a, b in zip(x, y)])
    other_side = side != al
    near_opp = opp_d < NEAR_OPP
    D = dt[driver].sum() or 1.0
    # goals and toggles, driver control
    gtime = {"own": 0.0, "neutral": 0.0, "center": 0.0, "opp": 0.0}
    gfirst = {}
    for g in F.GOALS:
        at = driver & (np.hypot(x - g.x, y - g.y) < NEAR_GOAL)
        k = goal_kind(g, al)
        gtime[k] += dt[at].sum()
        if at.any() and k not in gfirst:
            gfirst[k] = float(t[np.argmax(at)])
    # Toggle flips this robot was seen making (a colour change while it touched the Toggle, that stayed)
    mine = [e for e in FLIPS.get(meta["id"], []) if e.get("team") == rb["team"]]
    fl = [e for e in mine if e.get("type", "flip") == "flip"]
    flips = {"own": sum(not e["theirs"] for e in fl), "opp": sum(e["theirs"] for e in fl), "late": sum(e["t"] - td >= 75 for e in fl),   # last 30 s of the match (flip times include the pause before driver control)
             "half": sum(e.get("type") == "half" for e in mine)}
    tfirst = {}
    for e in fl:
        tfirst.setdefault("opp" if e["theirs"] else "own", e["t"])
    # longest stretch on the other side, for a "watch" moment
    best, cur, start, best_t = 0.0, 0.0, None, None
    for i in np.flatnonzero(driver):
        if other_side[i]:
            if start is None:
                start = t[i]
            cur = t[i] - start
            if cur > best:
                best, best_t = cur, start
        else:
            start, cur = None, 0.0
    # autonomous route, turned to own side, resampled every 0.5 s
    ts = np.arange(0, AUTON + 0.01, 0.5)
    if auton.sum() >= 5 and t[auton][0] < 3:
        ax = np.interp(ts, t[auton], x[auton]); ay = np.interp(ts, t[auton], y[auton])
        fx, fy = flip(ax, ay, al)
        route = np.stack([fx, fy], 1)
    else:
        route = None
    end = (t >= td + 95) & (t <= td + 105)
    last2 = (t >= td + 103) & (t <= td + 105.5)
    ex, ey = (x[end].mean(), y[end].mean()) if end.any() else (np.nan, np.nan)
    elim = bool(re.match(r"(QF|SF|R16|Final|Semifinal|Finals)", meta.get("match") or ""))
    step = np.hypot(np.diff(x), np.diff(y)); ok = step < 2500 * np.maximum(np.diff(t), 1e-3) * 1.5
    # speed, from samples where the robot was actually seen at both ends
    seen = me[:, 3] > 0.5
    v = []
    for i in range(len(t) - 1):
        if driver[i] and seen[i] and seen[i + 1] and 0 < t[i + 1] - t[i] <= 0.7:
            v.append(step[i] / (t[i + 1] - t[i]) / 304.8)
    v = np.array(v)
    moving = v[v > 0.5]
    # goal and toggle visits: in the zone at least 1 s, after being away at least 2 s
    visits = []
    for g in F.GOALS:
        inz = driver & (np.hypot(x - g.x, y - g.y) < NEAR_GOAL)
        k = goal_kind(g, al); name = goal_name(g.name, al)
        i, last_out = 0, -1e9
        while i < len(t):
            if inz[i]:
                j = i
                while j < len(t) and inz[j]:
                    j += 1
                if t[min(j, len(t) - 1)] - t[i] >= 1.0 and t[i] - last_out >= 2.0:
                    visits.append((float(t[i]), k, name))
                last_out = t[min(j, len(t) - 1)]; i = j
            else:
                i += 1
    visits.sort()
    starts = [v_[0] for v_ in visits]
    # the Toggle fight: time at each Toggle, trips that reach a far one, and where it is at the buzzer
    ox, oy = flip(x, y, al)
    clock = np.where(t <= AUTON, t, AUTON + (t - td))
    tshare, raids = {}, []
    for w, (tx, ty) in TOG_OWN.items():
        at = np.hypot(ox - tx, oy - ty) < TOG_NEAR
        tshare[w] = round(float(dt[driver & at].sum() / D), 3)
        if w.startswith("far"):
            i, last_out = 0, -1e9
            while i < len(t):
                if driver[i] and at[i]:
                    j = i
                    while j < len(t) and at[j]:
                        j += 1
                    if t[min(j, len(t) - 1)] - t[i] >= 1.0 and t[i] - last_out >= 3.0:
                        raids.append([round(float(clock[i]), 1), w, round(float(clock[min(j, len(t) - 1)]), 1)])
                    last_out = t[min(j, len(t) - 1)]; i = j
                else:
                    i += 1
    raids.sort()
    # which of those trips took the Toggle (on walls whose colour we can read), and whether it was still ours at the buzzer
    tstate = toggle_ends(meta["id"], al, td)
    steals = []
    if tstate:
        for c0, w, c1 in raids:
            ser = tstate["series"].get(w)
            if not ser:
                continue
            # a trip to a Toggle that already shows your colour can't take it, so it isn't counted as an attempt
            before = [col for tt, col in ser if tt <= c0]
            if before and before[-1] == al:
                continue
            # the colour is only read once robots move off the Toggle, so the change can show up a few seconds after it leaves
            took = [tt for (tt, col), (_, prev) in zip(ser[1:], ser[:-1]) if col == al and prev != al and c0 - 1 <= tt <= c1 + 6]
            held = bool(took) and ser[-1][1] == al and max(tt for tt, col in ser if col == al) <= max(took) + 0.01
            steals.append([c0, w, bool(took), held])
        # its own Toggles: each time the other alliance took one during driver control, and when (if) it came back
        lost = []
        for w, ser in tstate["series"].items():
            if not w.startswith("own"):
                continue
            for k in range(1, len(ser)):
                tt, col = ser[k]
                if col not in (al, "yellow", "split", None) and ser[k - 1][1] != col and tt > AUTON:
                    back = next((t2 for t2, c2 in ser[k + 1:] if c2 == al), None)
                    lost.append([round(tt, 1), None if back is None else round(back, 1)])
        tstate = {k: v for k, v in tstate.items() if k != "series"}
        tstate["lost"] = lost
    if last2.any():
        lx, ly = np.mean(ox[last2]), np.mean(oy[last2])
        near_w = [w for w, (tx, ty) in TOG_OWN.items() if np.hypot(lx - tx, ly - ty) < TOG_NEAR]
        inmid = np.mean(np.abs(x[last2]) + np.abs(y[last2]) <= F.MIDFIELD_R) > 0.5
        end_at = "mid" if inmid else ("far_tog" if near_w[0].startswith("far") else "own_tog") if near_w else "far" if lx + ly > 0 else "home"
    else:
        end_at = None
    carry = rb.get("carry")
    if carry:
        own = carry["red"] if al == "red" else carry["blue"]; oth = carry["blue"] if al == "red" else carry["red"]
        tot = own + oth + carry["yellow"]
        carry = {"own": round(own / tot, 3), "yellow": round(carry["yellow"] / tot, 3), "other": round(oth / tot, 3)} if tot > 0.002 else None
    return {
        "id": meta["id"], "match": meta.get("match"), "event": meta.get("event"), "alliance": al, "elim": elim,
        "partner": next((x2["team"] for x2 in r["robots"] if x2["alliance"] == al and x2["track"] != rb["track"]), None),
        "driver_s": round(float(D), 1),
        "other_side": round(float(dt[driver & other_side].sum() / D), 3),
        "near_opp": round(float(dt[driver & near_opp].sum() / D), 3),
        "near_opp_their_side": round(float(dt[driver & near_opp & other_side].sum() / D), 3),
        "goals": {k: round(v / D, 3) for k, v in gtime.items()},
        "goal_first": gfirst,
        "flips": flips,
        "toggle_first": tfirst,
        "midfield_end": bool(last2.any() and np.mean(np.abs(x[last2]) + np.abs(y[last2]) <= F.MIDFIELD_R) > 0.5),   # where it is at the buzzer
        "end": None if not np.isfinite(ex) else [round(float(v) / 1000, 2) for v in flip(ex, ey, al)],
        "ft": round(float(step[ok & driver[1:]].sum() / 304.8), 0),
        "defence_t": None if best_t is None else round(float(best_t), 1), "defence_len": round(float(best), 1),
        "route": None if route is None else [[round(float(a) / 1000, 2), round(float(b) / 1000, 2)] for a, b in route],
        "driver_at": round(float(td), 1),
        "top_fps": round(float(np.percentile(v, 95)), 2) if len(v) > 20 else None,
        "cruise_fps": round(float(np.median(moving)), 2) if len(moving) > 20 else None,
        "moving": round(float(len(moving) / max(1, len(v))), 3),
        "visits": [[round(a, 1), k, n_] for a, k, n_ in visits],
        "cycle_s": round(float(np.median(np.diff(starts))), 1) if len(starts) >= 3 else None,
        "tog": tshare, "raids": raids, "end_at": end_at, "tog_state": tstate, "steals": steals,
        
        "carry": carry,
    }

def describe_point(x, y):
    """Plain words for a spot on the field, own side at bottom left (metres)."""
    X, Y = x * 1000, y * 1000
    g = min(F.GOALS, key=lambda g: np.hypot(X - g.x, Y - g.y))
    if np.hypot(X - g.x, Y - g.y) < 600:
        return OWN_NAMES[g.name]
    q = min(F.TOGGLES, key=lambda k: np.hypot(X - F.TOGGLES[k][0], Y - F.TOGGLES[k][1]))
    if np.hypot(X - F.TOGGLES[q][0], Y - F.TOGGLES[q][1]) < 600:
        return TOGGLE_NAMES[q]
    if abs(X) + abs(Y) <= F.MIDFIELD_R:
        return "the Midfield"
    corner = ("left" if X < -900 else "right" if X > 900 else "middle") if abs(X) > abs(Y) else ("bottom" if Y < -900 else "top" if Y > 900 else "middle")
    side = "its own side" if X + Y < 0 else "the other side"
    return f"the {corner} of {side}" if corner != "middle" else side

def auton_steps(route):
    """Turn a 15 s route (own-side frame, 0.5 s samples) into a short list of places it stops at."""
    r = np.array(route)
    sp = np.r_[0, np.hypot(*np.diff(r, axis=0).T) / 0.5]
    steps, i = [], 1
    while i < len(r):
        if sp[i] < 0.25:
            j = i
            while j < len(r) and sp[j] < 0.25:
                j += 1
            if j - i >= 2:
                place = describe_point(*r[(i + j) // 2])
                if not steps or steps[-1][1] != place:
                    steps.append((round(i * 0.5, 1), place))
            i = j
        else:
            i += 1
    start = describe_point(*r[0]); end = describe_point(*r[-1])
    crosses = bool(np.any(r[:, 0] + r[:, 1] > 0.15))
    moved = float(np.sum(np.hypot(*np.diff(r, axis=0).T)))
    stops = [s_ for s_ in steps if s_[1] != start and s_[0] >= 1.5]   # a pause in the first second is still the start
    if stops and stops[-1][1] == end:
        stops = stops[:-1]
    return {"start": start, "stops": stops, "end": end, "crosses": crosses, "moved_m": round(moved, 1)}

def auton_text(st):
    if st["moved_m"] < 0.6:
        return f"stays at {st['start']}"
    if not st["stops"] and st["start"] == st["end"]:
        return f"works around {st['start']}" + (", crossing the Autonomous Line" if st["crosses"] else "")
    parts = [f"starts at {st['start']}"]
    for t_, p in st["stops"][:3]:
        parts.append(f"stops at {p} ({t_:.0f} s)")
    parts.append(f"ends at {st['end']}")
    txt = ", ".join(parts[:-1]) + " and " + parts[-1]
    if st["crosses"]:
        txt += ", crossing the Autonomous Line"
    return txt

def route_clusters(ms):
    """Group matches that ran (nearly) the same autonomous: mean distance under 0.45 m."""
    R = [(m, np.array(m["route"])) for m in ms if m["route"]]
    left, out = list(range(len(R))), []
    while left:
        D = np.array([[np.mean(np.hypot(*(R[i][1] - R[j][1]).T)) for j in left] for i in left])
        k = int(np.argmax((D < 0.45).sum(1) - 1e-3 * D.sum(1)))
        mem = [left[j] for j in range(len(left)) if D[k, j] < 0.45]
        out.append({"typical": R[left[k]][0], "members": [R[i][0] for i in mem]})
        left = [i for i in left if i not in mem]
    return out

def pct(v):
    return f"{round(v * 100)}%"

def mean(xs):
    xs = [x for x in xs if x is not None]
    return float(np.mean(xs)) if xs else None

def summarise(team, ms):
    out, sec = [], {}
    n = len(ms)
    # --- autonomous: which route it runs most, and what that route does
    cl = route_clusters(ms)
    if cl:
        seen = sum(len(c["members"]) for c in cl)
        routes = []
        for i, c in enumerate(cl):
            st = auton_steps(c["typical"]["route"])
            routes.append({"label": "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[min(i, 25)], "count": len(c["members"]), "typical": c["typical"]["id"],
                           "members": [m["id"] for m in c["members"]], "steps": st, "text": auton_text(st)})
        top = routes[0]
        if seen == 1:
            out.append(f"Autonomous (seen once): {top['text']}.")
        elif top["count"] >= 2:
            out.append(f"Most-run autonomous ({top['count']} of {seen} matches): {top['text']}.")
        else:
            out.append(f"Ran a different autonomous in each of the {seen} matches seen. In {top['members'][0] and 'one'}, it {top['text']}.".replace("In one, it", "In one it"))
        sec["auton"] = {"seen": seen, "routes": routes}
    # --- what it scores: which goals it goes to, how often, and what it carries
    vis = [m["visits"] for m in ms]
    per = np.mean([len(v) for v in vis])
    names = {}
    kinds = {"own": 0, "neutral": 0, "center": 0, "opp": 0}
    for v in vis:
        for _, k, nm in v:
            names[nm] = names.get(nm, 0) + 1; kinds[k] += 1
    fav = sorted(names, key=lambda k: -names[k])[:2]
    cyc = mean([m["cycle_s"] for m in ms])
    if per >= 1:
        # in words, not counts: which Goals it goes to, compared with each other
        tot = sum(kinds.values()) or 1
        sh = {k: v / tot for k, v in kinds.items()}
        NM = {"own": "its own Alliance Goals", "neutral": "the neutral Goals", "center": "the Center Goal", "opp": "the other alliance's Goals"}
        order = sorted(sh, key=lambda k: -sh[k])
        top, nxt = order[0], order[1]
        if sh[top] >= 0.55:
            txt = f"Mostly goes to {NM[top]}"
            if sh[nxt] >= 0.2:
                txt += f", with {NM[nxt]} now and then"
        else:
            txt = f"Splits its time between {NM[top]} and {NM[nxt]}"
        never = [NM[k] for k in order[2:] if sh[k] < 0.06]
        if never:
            txt += f", and hardly ever goes to {' or '.join(never)}"
        out.append(txt + f". Keeps going back to {fav[0]}.")
    carry = [m["carry"] for m in ms if m.get("carry")]
    cm = None
    if len(carry) >= 1:
        cm = {k: float(np.mean([c[k] for c in carry])) for k in ("own", "yellow", "other")}
        big = max(cm, key=cm.get)
        cw = {"own": "its own colour", "yellow": "yellows", "other": "the other alliance's colour"}
        rest = [k for k in ("own", "yellow") if k != big]
        out.append(f"Mostly handles {cw[big]}, then {cw[rest[0]]} (a rough read from the colour on the robot).")
        if cm["yellow"] >= GAMBLER and len(carry) >= 2:
            out.append("A gambler: yellows are a bigger part of its game than for most teams, so expect it to go for them.")
    sec["scoring"] = {"visits_per_match": round(float(per), 1), "cycle_s": cyc, "by_kind": {k: round(v / max(1, n), 1) for k, v in kinds.items()},
                      "favourites": [[k, round(names[k] / n, 1)] for k in sorted(names, key=lambda k: -names[k])[:5]], "carry": cm}
    # --- the robot itself
    top_ = mean([m["top_fps"] for m in ms]); cru = mean([m["cruise_fps"] for m in ms]); mov = mean([m["moving"] for m in ms])
    sec["robot"] = {"top_fps": top_, "cruise_fps": cru, "moving": mov, "ft": mean([m["ft"] for m in ms])}
    # --- defence
    os_ = np.mean([m["other_side"] for m in ms]); no = np.mean([m["near_opp_their_side"] for m in ms])
    if os_ >= 0.55 and no >= 0.15:
        out.append("Plays defence: spends most of driver control on the other side, often right up against an opponent.")
    elif os_ >= 0.45:
        out.append("Spends a lot of driver control on the other side of the field.")
    elif os_ <= 0.15:
        out.append("Stays home: hardly ever crosses to the other side.")
    else:
        out.append("Mostly plays its own side, crossing over now and then.")
    sec["defence"] = {"other_side": round(float(os_), 3), "near_opp_their_side": round(float(no), 3)}
    # --- toggles
    # Only flips we actually saw count. The camera sees one or two of the four Toggles, so no flips
    # seen is not the same as no flips: say nothing rather than "doesn't toggle".
    nf = sum(m["flips"]["own"] + m["flips"]["opp"] for m in ms); nopp = sum(m["flips"]["opp"] for m in ms)
    km = sum(1 for m in ms if m["flips"]["own"] + m["flips"]["opp"]); late = sum(m["flips"]["late"] for m in ms)
    if nf:
        theirs = " including the other alliance's" if nopp >= 2 or (nopp and nopp * 2 >= nf) else ""
        many = nf >= 3 and (km >= 3 or km * 2 >= n) and n >= 3
        out.append((f"Keeps flipping Toggles: seen doing it in {km} of {n} matches,{theirs}." if many else
                    f"Seen flipping a Toggle in {km} of {n} {'match' if n == 1 else 'matches'}{','+theirs if theirs else ''}.").replace(",.", "."))
        if late >= 2 and late * 2 >= nf:
            out.append("Usually goes for a Toggle in the last 30 seconds.")
    # Toggles it touched and left half turned (two colours showing, counts for no one)
    nh = sum(m["flips"].get("half", 0) for m in ms)
    if nh >= 2 and nh * 3 >= nh + nf:
        out.append(f"Has trouble controlling Toggles: left {nh} of its {nh + nf} Toggle tries half turned, which doesn't count.")
    sec["toggles"] = {"flips": nf, "matches": km, "opp_flips": nopp, "late": late, "half": nh}
    # --- the Toggle fight: what it does about Toggles, and what happened to them
    for m in ms:
        m["role"] = role_of({"far_tog": m["tog"]["far_top"] + m["tog"]["far_right"], "own_tog": m["tog"]["own_bottom"] + m["tog"]["own_left"],
                             "other_side": m["other_side"]})
    roles = {k: sum(m["role"] == k for m in ms) for k in ("locker", "guard", "raider", "scorer")}
    ends = {}
    for m in ms:
        if m["end_at"]:
            ends[m["end_at"]] = ends.get(m["end_at"], 0) + 1
    raids = [r for m in ms for r in m["raids"]]
    aut = {"set": 0, "neutral": 0, "wrong": 0}; own_end = {"ours": 0, "theirs": 0, "neutral": 0}; far_end = {"ours": 0, "theirs": 0, "neutral": 0}
    for m in ms:
        ts_ = m.get("tog_state") or {}
        for w, v in (ts_.get("auton") or {}).items():
            aut[v] += 1
        for w, v in (ts_.get("end") or {}).items():
            (own_end if w.startswith("own") else far_end)[v] += 1
    sec["fight"] = {"n": n, "roles": roles, "trips": round(len(raids) / n, 2),
                    "late": round(sum(1 for r in raids if r[0] >= 95) / n, 2),
                    "target": {"far_top": sum(1 for r in raids if r[1] == "far_top"), "far_right": sum(1 for r in raids if r[1] == "far_right")},
                    "ends": ends, "auton": aut, "own_end": own_end, "far_end": far_end,
                    "readable_trips": sum(len(m.get("steals") or []) for m in ms),
                    "lost_during": sum(len((m.get("tog_state") or {}).get("lost") or []) for m in ms),
                    "retook": sum(1 for m in ms for x in ((m.get("tog_state") or {}).get("lost") or []) if x[1] is not None),
                    "retake_s": (lambda v: round(float(np.median(v)), 1) if v else None)([x[1] - x[0] for m in ms for x in ((m.get("tog_state") or {}).get("lost") or []) if x[1] is not None]),
                    "took": sum(x[2] for m in ms for x in (m.get("steals") or [])),
                    "held": sum(x[3] for m in ms for x in (m.get("steals") or [])),
                    "guard_share": round(float(np.mean([m["tog"]["own_bottom"] + m["tog"]["own_left"] for m in ms])), 3),
                    "lock_share": round(float(np.mean([m["tog"]["far_top"] + m["tog"]["far_right"] for m in ms])), 3)}
    # --- endgame
    mid = np.mean([m["midfield_end"] for m in ms])
    if mid >= 0.5:
        out.append(f"Ends in the Midfield in {sum(m['midfield_end'] for m in ms)} of {n} {'match' if n == 1 else 'matches'}.")
    sec["endgame"] = {"midfield": round(float(mid), 3)}
    # --- quals vs elims
    q = [m for m in ms if not m["elim"]]; e = [m for m in ms if m["elim"]]
    if q and e:
        dq, de = np.mean([m["other_side"] for m in q]), np.mean([m["other_side"] for m in e])
        vq, ve = np.mean([len(m["visits"]) for m in q]), np.mean([len(m["visits"]) for m in e])
        bits = []
        if abs(de - dq) >= 0.1:
            bits.append(f"{'more' if de > dq else 'less'} time on the other side")
        if abs(ve - vq) >= 2:
            bits.append(f"goes to Goals {'more' if ve > vq else 'less'} often")
        out.append(("In eliminations it plays differently: " + ", ".join(bits) + ".") if bits else "Plays the same way in eliminations as in qualifications.")
        sec["split"] = {"quals": len(q), "elims": len(e)}
    return out, sec

GAMBLER = 0.38   # share of the cone colour seen on the robot that is yellow; about the top sixth of teams

def tags(sec, n=1):
    """A few words for what kind of robot this is, for lists and match cards."""
    t = []
    d = sec.get("defence", {}); g = sec.get("scoring", {}).get("by_kind", {}); tg = sec.get("toggles", {})
    if d.get("other_side", 0) >= 0.55 and d.get("near_opp_their_side", 0) >= 0.15:
        t.append("Plays defence")
    elif d.get("other_side", 1) <= 0.15:
        t.append("Stays home")
    fi = sec.get("fight") or {}
    if n >= 3 and (fi.get("trips", 0) >= 2.2 or fi.get("lock_share", 0) >= 0.25):
        t.append("Toggle runner")             # goes for the other alliance's Toggles more than about three robots in four
    elif n >= 3 and (fi.get("roles", {}).get("guard", 0) * 2 >= n):
        t.append("Guards its Toggles")        # sits on its own Toggles in half its matches
    if g:
        k = max(g, key=g.get)
        if g[k] >= 1:
            t.append({"own": "Mostly own Goals", "neutral": "Mostly neutral Goals", "center": "Mostly Center Goal", "opp": "Mostly their Goals"}[k])
    cm = sec.get("scoring", {}).get("carry")
    if cm and cm.get("yellow", 0) >= GAMBLER and n >= 2:
        t.append("Gambler")                   # yellows are a big part of how it scores
    if sec.get("endgame", {}).get("midfield", 0) >= 0.5:
        t.append("Ends in Midfield")
    a = sec.get("auton")
    if a and a["routes"] and a["routes"][0]["steps"]["crosses"]:
        t.append("Auton crosses over")
    return t

def ranks(out):
    """How a team compares with every other tracked team (share of teams it beats)."""
    def rank(key, f, higher=True):
        vals = {t: f(r) for t, r in out.items() if f(r) is not None}
        xs = sorted(vals.values())
        for t, v in vals.items():
            below = sum(1 for x in xs if (x < v if higher else x > v))
            out[t]["sections"].setdefault("ranks", {})[key] = round(below / max(1, len(xs) - 1), 2) if len(xs) > 1 else None
    rank("top_fps", lambda r: r["sections"]["robot"]["top_fps"])
    rank("visits", lambda r: r["sections"]["scoring"]["visits_per_match"])
    rank("cycle", lambda r: r["sections"]["scoring"]["cycle_s"], higher=False)
    rank("trips", lambda r: r["sections"]["fight"]["trips"] if r["n"] >= 3 else None)
    rank("scored", lambda r: r["sections"].get("scored", {}).get("pts"))
    for t, r in out.items():
        sc = r["sections"].get("scored"); ks = r["sections"].get("ranks", {}).get("scored")
        if sc and ks is not None:
            word = "more than most" if ks >= 0.6 else "less than most" if ks <= 0.35 else "about as much as most"
            r["summary"].insert(min(1, len(r["summary"])),
                f"Puts about {sc['own']:g} of its colour and {sc['yellow']:g} yellow Pin halves on Goals a match on video ({sc['n']} matches), {word} teams we read.")
            if sc.get("late") is not None and sc["late"] >= 0.35:
                r["summary"].insert(min(2, len(r["summary"])), f"Saves a lot of its scoring for the end: {round(sc['late'] * 100)}% of the Pin halves we saw it add came in the last 30 seconds.")
        k = r["sections"].get("ranks", {}).get("top_fps"); sp = r["sections"]["robot"]["top_fps"]
        if k is not None and sp:
            word = "One of the fastest robots we tracked" if k >= 0.8 else "Quicker than most robots we tracked" if k >= 0.6 else "Slower than most robots we tracked" if k <= 0.2 else "Middle of the pack for speed"
            r["summary"].insert(min(3, len(r["summary"])), f"{word}.")
        kc = r["sections"].get("ranks", {}).get("cycle"); kv = r["sections"].get("ranks", {}).get("visits")
        if kc is not None and kc >= 0.7:
            r["summary"].insert(min(3, len(r["summary"])), "Gets from Goal to Goal faster than most robots.")
        elif kc is not None and kc <= 0.25:
            r["summary"].insert(min(3, len(r["summary"])), "Takes its time between Goals compared with most robots.")
        elif kv is not None and kv >= 0.8 and not sc:      # with scoring read, Pins say more than visits
            r["summary"].insert(min(3, len(r["summary"])), "One of the busiest robots at the Goals.")
    # running ranks() again on reports that already have these lines (the report merge does) must not repeat them
    for r in out.values():
        if r.get("summary"):
            r["summary"] = list(dict.fromkeys(r["summary"]))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True); ap.add_argument("--index", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--flips", default="data/toggle_flips.json")
    ap.add_argument("--goals", default="data/strategy/stacks.json")
    ap.add_argument("--credit", default="data/strategy/credit.json")
    a = ap.parse_args()
    global REPLAYS
    REPLAYS = os.path.dirname(a.index)
    FLIPS.update(json.load(open(a.flips)) if os.path.exists(a.flips) else {})
    idx = [x for x in json.load(open(a.index)) if not x.get("error") and (x.get("calibrated") or 0) >= 0.6]
    teams = {}
    for meta in idx:
        p = os.path.join(a.raw, meta["id"] + ".json")
        if not os.path.exists(p):
            continue
        r = json.load(open(p))
        for rb in r.get("robots", []):
            if not rb.get("team") or (rb.get("confidence") or 0) < SURE or rb.get("seen_share", 0) < 0.55:
                continue
            f = match_features(r, rb, meta)
            if f:
                teams.setdefault(rb["team"], []).append(f)
    out = {}
    GH = {}
    if os.path.exists(a.goals):
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import goal_colours
        GH = goal_colours.habits(a.goals, a.raw)
    CR = json.load(open(a.credit)) if os.path.exists(a.credit) else {}
    sp = os.path.join(os.path.dirname(a.credit), "credit_scale.json")
    SCALE.update(json.load(open(sp)) if os.path.exists(sp) else {})
    scored = {}
    for mid, cr in CR.items():
        for t, o in cr.items():
            if not t.startswith("_") and not t.startswith("#"):
                scored.setdefault(t, []).append((mid, o))
    def scored_sec(team, ms):
        rows = scored.get(team)
        if not rows or len(rows) < 3:
            return None
        al = {m["id"]: m["alliance"] for m in ms}
        own = [o["r"] if al.get(mid) == "red" else o["b"] for mid, o in rows if mid in al]
        yel = [o["y"] for mid, o in rows if mid in al]
        if len(own) < 3:
            return None
        # each camera misses a different share of Pins (cc overhead hides lower halves, Signature side-on hides stacks
        # behind stacks); points are put on one scale so teams from different streams can be compared
        sk = lambda mid: SCALE.get(mid[:2] if mid[:2] in ("cc", "gl") else "sig", 1.0)
        adj = [sk(mid) * (5 * (o["r"] if al[mid] == "red" else o["b"]) + 10 * o["y"]) for mid, o in rows if mid in al]
        goals = {}
        for mid, o in rows:
            for g, v in o["by_goal"].items():
                goals[g] = goals.get(g, 0) + sum(v)
        top = max(goals, key=goals.get) if goals else None
        ev = [e for mid, o in rows if mid in al for e in o.get("events", [])]
        tot = sum(e[3] for e in ev) or 1e-9
        late = sum(e[3] for e in ev if e[0] >= 90) / tot
        cuts = [(-1, 15.5), (15.5, 60), (60, 90), (90, 999)]          # autonomous, first 45 s, next 30 s, last 30 s
        when = [round(sum(e[3] for e in ev if lo < e[0] <= hi) / tot, 2) for lo, hi in cuts] if tot > 3 else None
        # matches to watch it score: its three biggest scoring matches, each from 5 s before its biggest placement
        best = []
        per = sorted(((sum(e[3] for e in o.get("events", [])), mid, o) for mid, o in rows if mid in al), key=lambda x: x[0], reverse=True)[:3]
        lab = {m["id"]: m.get("match") for m in ms}
        for tot_h, mid, o in per:
            if tot_h < 1 or not o.get("events"):
                continue
            c = max(o["events"], key=lambda e: e[3])[0]
            try:
                P = json.load(open(os.path.join(a.raw, mid + ".json"))); drv = P["t_driver"] - P["t_start"]
            except Exception:
                continue
            best.append({"id": mid, "match": lab.get(mid), "t": round(max(0, (c if c <= 15 else drv + c - 15) - 5), 1), "clock": round(c), "halves": round(tot_h, 1)})
        # where it scores, relative to its own alliance: its own Alliance Goals, neutral Goals, the Center Goal
        KIND = {"C": "center", "NW": "neutral", "ES": "neutral", "SE": "neutral", "WN": "neutral", "NE": "blue", "EN": "blue", "SW": "red", "WS": "red"}
        wh = {"own": 0.0, "neutral": 0.0, "center": 0.0}
        for mid, o in rows:
            if mid not in al:
                continue
            for g, v in o["by_goal"].items():
                k = KIND.get(g)
                if k == "center": wh["center"] += sum(v)
                elif k == "neutral": wh["neutral"] += sum(v)
                elif k == al[mid]: wh["own"] += sum(v)
        wt = sum(wh.values())
        where = {k: round(v / wt, 2) for k, v in wh.items()} if wt > 1 else None
        nm = len([1 for mid, o in rows if mid in al])
        auto = sum(e[3] for e in ev if e[0] <= 15.5) / max(nm, 1)
        return {"when": when, "where": where, "auto": round(auto, 1), "watch": best, "n": len(own), "own": round(sum(own) / len(own), 1), "yellow": round(sum(yel) / len(yel), 1),
                "pts": round(sum(adj) / len(adj), 1), "pts_seen": round((5 * sum(own) + 10 * sum(yel)) / len(own), 1), "top_goal": top,
                "late": round(late, 2) if tot > 1 else None}
    SCORED = {}
    for team, ms in teams.items():
        summary, sec = summarise(team, ms)
        sc = scored_sec(team, ms)
        if sc:
            sec["scored"] = sc; SCORED[team] = sc
        gh = GH.get(team)
        if gh and gh["n"] >= 3:
            sec["goals"] = {k: v for k, v in gh.items() if k != "matches"}
            sh = gh["yellow_matches"] / gh["n"]; side = "left" if gh["left"] >= gh["bottom"] else "bottom"
            cnt = f"{gh['yellow_matches']} of {gh['n']} matches"
            if sh >= 0.5:
                txt = f"Its alliance usually ends with yellow on its own Alliance Goals ({cnt}), mostly the {side} one. Whoever holds that Toggle at the buzzer gets those points."
            elif sh >= 0.25:
                txt = f"Its alliance sometimes ends with yellow on its own Alliance Goals ({cnt}), mostly the {side} one."
            else:
                txt = f"Its alliance rarely leaves yellow on its own Alliance Goals ({cnt}); it scores its own colour there."
            at = next((i + 1 for i, x in enumerate(summary) if x.startswith("Mostly handles") or x.startswith("A gambler")), 2)
            summary.insert(at, txt)
        out[team] = {"n": len(ms), "summary": summary, "sections": sec, "matches": ms, "tags": tags(sec, len(ms))}
    ranks(out)
    # per-match Goal visit lists are only used to build the sections above; the site never reads them (1.3 MB)
    for r in out.values():
        for m in (r.get("matches") or []) if isinstance(r, dict) else []:
            for k in ("visits", "tog_state", "goal_first", "flips", "steals", "driver_s", "near_opp", "elim"):
                m.pop(k, None)   # per-match working fields the site never reads
    json.dump(out, open(a.out, "w"), separators=(",", ":"))
    print(len(out), "teams with a report")

if __name__ == "__main__":
    main()
