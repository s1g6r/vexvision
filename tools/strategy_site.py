"""League-wide strategy numbers for the site's "How Override is won" page (site2/data/strategy.json).

Everything is judged against team strength: each match's margin minus what the season ratings predicted
(1 rating point is worth about 1.33 points of margin, fitted on every official match). Sources:
- site2/data/reports.json: each tracked robot-match (role, trips to the far Toggles, where it ended, ...)
- site2/data/replays/*.json "toggles": Toggle colour through the match, on walls the camera reads reliably
- site2/data/official.json: scores and ratings

Usage: python -m tools.strategy_site
"""
import glob, json, os, re
import numpy as np

OUT = "site2/data/strategy.json"


def main():
    off = json.load(open("site2/data/official.json"))
    rep = json.load(open("site2/data/reports.json"))
    rate = {t: (v.get("season") or {}).get("rating") for t, v in off["teams"].items()}

    # points per rating point and the win curve, from every official match with ratings
    d, y = [], []
    for m in off["matches"].values():
        rr = [rate.get(t) for t in m["red"] + m["blue"]]
        if m.get("rs") is None or None in rr or len(rr) != 4:
            continue
        d.append(rr[0] + rr[1] - rr[2] - rr[3]); y.append(m["rs"] - m["bs"])
    d, y = np.array(d), np.array(y)
    K = float(d @ y / (d @ d))
    w = (y > 0) + 0.5 * (y == 0); kfit = 0.05
    for _ in range(60):
        p = 1 / (1 + np.exp(-kfit * d)); kfit -= np.sum((w - p) * d) / -np.sum(p * (1 - p) * d * d)
    exp_win = lambda dd: 1 / (1 + np.exp(-kfit * dd))
    fav = float(np.mean((np.sign(d) == np.sign(y))[d != 0]))

    def ctx(mid, al):
        o = off["matches"].get(mid)
        if not o or o.get("rs") is None:
            return None
        op = "blue" if al == "red" else "red"
        rr = [rate.get(t) for t in o[al] + o[op]]
        if None in rr or len(rr) != 4:
            return None
        dd = rr[0] + rr[1] - rr[2] - rr[3]
        mar = (o["rs"] - o["bs"]) * (1 if al == "red" else -1)
        return dd, mar

    # ---- Toggles at the buzzer, and when the last steal came
    QC = {"N": "blue", "E": "blue", "S": "red", "W": "red"}
    kept, stolen, neutral, steal_t = [], [], [], []
    for f in glob.glob("site2/data/replays/*.json"):
        R = json.load(open(f))
        if not isinstance(R, dict) or not R.get("toggles"):
            continue
        drv = R.get("driver") or 15.0
        for q, ser in R["toggles"].items():
            ss = [(t, c) for t, c in ser if t <= drv + 105]
            if not ss:
                continue
            own = QC[q]; e = ss[-1][1]
            c = ctx(R["id"], own)
            if e == own:
                if c: kept.append(c)
            elif e in ("red", "blue"):
                if c: stolen.append(c)
                if len(ss) >= 2:
                    t = ss[-1][0]; steal_t.append(t if t <= 15 else 15 + (t - drv))
            else:
                if c: neutral.append(c)

    def grp(xs):
        if not xs:
            return None
        a = np.array(xs, float)
        return {"n": len(a), "won": round(float(np.mean(a[:, 1] > 0)), 3), "expected": round(float(np.mean(exp_win(a[:, 0]))), 3),
                "vs_rating": round(float(np.mean(a[:, 1] - K * a[:, 0])), 1)}
    h, _ = np.histogram(steal_t, np.arange(0, 121, 10))

    # ---- events side by side: how each one plays the Toggle fight
    evs = {}
    for f in glob.glob("site2/data/replays/*.json"):
        R = json.load(open(f))
        if not isinstance(R, dict) or not R.get("toggles") or not R.get("event"):
            continue
        drv = R.get("driver") or 15.0
        for q, ser in R["toggles"].items():
            ss = [(t, c) for t, c in ser if t <= drv + 105]
            if ss:
                e = evs.setdefault(R["event"], {"read": 0, "stolen": 0})
                e["read"] += 1; e["stolen"] += ss[-1][1] in ("red", "blue") and ss[-1][1] != QC[q]
    per_ev = {}
    for team, r in rep.items():
        for m in r["matches"]:
            if "tog" not in m:
                continue
            e = per_ev.setdefault(m["event"], {"rm": 0, "trips": 0, "park": 0, "guard": 0.0, "lockers": 0})
            e["rm"] += 1; e["trips"] += len(m["raids"]); e["park"] += m["end_at"] == "mid"; e["guard"] += m["tog"]["own_bottom"] + m["tog"]["own_left"]
            e["lockers"] += m.get("role") == "locker"
    events = []
    for ev, e in per_ev.items():
        if e["rm"] < 30:
            continue
        t = evs.get(ev, {})
        events.append({"event": ev, "robot_matches": e["rm"], "trips": round(e["trips"] / e["rm"], 2), "park": round(e["park"] / e["rm"], 3),
                       "guard": round(e["guard"] / e["rm"], 3), "lockers": round(e["lockers"] / e["rm"], 3),
                       "stolen": round(t["stolen"] / t["read"], 3) if t.get("read", 0) >= 20 else None, "toggles_read": t.get("read", 0)})
    events.sort(key=lambda x: -x["trips"])

    # ---- habits: how common each one is, and what it's worth (each team compared with itself)
    rows = []
    for team, r in rep.items():
        for m in r["matches"]:
            c = ctx(m["id"], m["alliance"])
            if not c or "tog" not in m:
                continue
            rows.append({"team": team, "resid": c[1] - K * c[0], "mid": m["id"], "al": m["alliance"], "role": m.get("role"),
                         "trips": len(m["raids"]), "late": sum(1 for x in m["raids"] if x[0] >= 95),
                         "guard": (m["tog"]["own_bottom"] + m["tog"]["own_left"]) * 10,
                         "far_end": float(m["end_at"] == "far_tog"), "own_end": float(m["end_at"] == "own_tog"),
                         "park": float(m["end_at"] == "mid"), "other": m["other_side"] * 10, "center": m["goals"]["center"] * 10,
                         "own_goals": m["goals"]["own"] * 10})
    HAB = [("trips", "Trips to the other alliance's Toggles", "per trip", "per match"),
           ("late", "Trips to their Toggles in the last 25 s", "per trip", "per match"),
           ("far_end", "Ending on their Toggle", "ending there", "of matches"),
           ("guard", "Time sitting on your own Toggles", "per 10% of driver control", "of driver control"),
           ("own_end", "Ending on your own Toggle", "ending there", "of matches"),
           ("park", "Parking in the Midfield", "ending there", "of matches"),
           ("own_goals", "Time at your own Alliance Goals", "per 10% of driver control", "of driver control"),
           ("other", "Time on the other side", "per 10% of driver control", "of driver control")]
    rng = np.random.default_rng(3)
    habits = []
    for key, name, unit, how in HAB:
        by = {}
        for r_ in rows:
            by.setdefault(r_["team"], []).append((r_[key], r_["resid"]))
        teams = [t for t, v in by.items() if len(v) >= 4 and np.std([a for a, _ in v]) > 1e-9]

        def est(ts):
            X, Y = [], []
            for t in ts:
                v = np.array(by[t]); X += list(v[:, 0] - v[:, 0].mean()); Y += list(v[:, 1] - v[:, 1].mean())
            X, Y = np.array(X), np.array(Y)
            return float(X @ Y / (X @ X)) if X @ X > 0 else 0.0
        b = est(teams)
        bs = [est([teams[i] for i in rng.integers(0, len(teams), len(teams))]) for _ in range(300)]
        lo, hi = np.percentile(bs, [5, 95])
        vals = [r_[key] for r_ in rows]
        common = float(np.mean(vals)) / (10 if key in ("guard", "other", "own_goals") else 1)
        habits.append({"key": key, "name": name, "unit": unit, "how": how, "points": round(b, 1), "lo": round(float(lo), 1),
                       "hi": round(float(hi), 1), "common": round(common, 3), "teams": len(teams)})

    # ---- alliance setups: both robots of an alliance tracked
    by_al = {}
    for r_ in rows:
        by_al.setdefault((r_["mid"], r_["al"]), []).append(r_)
    setups = {}
    for (mid, al), v in by_al.items():
        if len(v) != 2 or not all(x["role"] for x in v):
            continue
        key = " + ".join(sorted(x["role"] for x in v))
        c = ctx(mid, al)
        setups.setdefault(key, []).append(c)
    setup_out = sorted([{"setup": k, **grp(v)} for k, v in setups.items() if len(v) >= 15], key=lambda x: -x["vs_rating"])

    fights = [r["sections"].get("fight") or {} for r in rep.values()]
    rt = sum(f.get("readable_trips", 0) for f in fights); tk = sum(f.get("took", 0) for f in fights); hd = sum(f.get("held", 0) for f in fights)
    LOCAL = ("Cornfield", "Great Lakes")
    is_local = lambda ev: any(x in (ev or "") for x in LOCAL)
    def by_time(keep):
        out_ = []
        for lo, hi, label in ((15, 60, "Before 1:00"), (60, 95, "1:00 to 1:35"), (95, 121, "Last 25 seconds")):
            xs = [x for r in rep.values() for m in r["matches"] if keep(m.get("event")) for x in (m.get("steals") or []) if lo <= x[0] < hi]
            out_.append({"label": label, "trips": len(xs), "took": sum(x[2] for x in xs), "held": sum(x[3] for x in xs)})
        return out_
    win = by_time(lambda ev: True)
    win_level = {"local": by_time(is_local), "signature": by_time(lambda ev: not is_local(ev))}
    # ---- how likely you are to lose a Toggle, from how often the two opponents usually go for Toggles
    fightp = {t: r["sections"].get("fight") or {} for t, r in rep.items()}
    risk_rows, risk_full, seen = [], [], set()
    for team, r in rep.items():
        for m in r["matches"]:
            key = (m["id"], m["alliance"]); ts = ((m.get("tog_state") or {}).get("end") or {})
            o = off["matches"].get(m["id"])
            if key in seen or not o:
                continue
            seen.add(key)
            op = "blue" if m["alliance"] == "red" else "red"
            fs = [fightp.get(x) for x in o[op]]
            if any(not f or f.get("n", 0) < 3 for f in fs):
                continue
            thr = sum(f["trips"] for f in fs)
            risk_rows += [(thr, v == "theirs") for w, v in ts.items() if w.startswith("own")]
            risk_full += [(thr, v) for w, v in ts.items() if w.startswith("own")]
    risk = []
    for lo, hi in ((0, 2), (2, 3), (3, 4), (4, 99)):
        xs = [b for t_, b in risk_rows if lo <= t_ < hi]
        full = [v for t_, v in risk_full if lo <= t_ < hi]
        share = lambda k: round(sum(v == k for v in full) / len(full), 3) if full else None
        risk.append({"from": lo, "to": hi, "n": len(xs), "lost": round(float(np.mean(xs)), 3) if xs else None,
                     "kept": share("ours"), "neutral": share("neutral")})
    # ---- uneven partners (15+ rating points apart): who should travel?
    pairs = {}
    for r_ in rows:
        pairs.setdefault((r_["mid"], r_["al"]), []).append(r_)
    uneven = {}
    for (mid, al), v in pairs.items():
        if len(v) != 2 or not all(x["role"] for x in v) or None in (rate.get(v[0]["team"]), rate.get(v[1]["team"])):
            continue
        a_, b_ = sorted(v, key=lambda x: -rate[x["team"]])
        if rate[a_["team"]] - rate[b_["team"]] < 15:
            continue
        trav = lambda x: x["role"] in ("locker", "raider")
        key = f"{'travels' if trav(a_) else 'home'}|{'travels' if trav(b_) else 'home'}"
        uneven.setdefault(key, []).append(ctx(mid, al))
    uneven_out = [{"strong": k.split("|")[0], "weak": k.split("|")[1], **grp(v)} for k, v in uneven.items() if len(v) >= 30]
    # ---- plays to watch: elimination matches between strong alliances where a Toggle changed hands
    TOGM = {"N": (0, 1.78), "S": (0, -1.78), "E": (1.78, 0), "W": (-1.78, 0)}
    WALLN = {"S": ("red", "bottom"), "W": ("red", "left"), "N": ("blue", "bottom"), "E": ("blue", "left")}
    def pos(path, t):
        ts = [p[0] for p in path]
        if not path or t < ts[0] or t > ts[-1]:
            return None
        i = max(1, min(len(ts) - 1, int(np.searchsorted(ts, t))))
        (ta, xa, ya), (tb, xb, yb) = path[i - 1][:3], path[i][:3]
        f = 0 if tb == ta else (t - ta) / (tb - ta)
        return xa + (xb - xa) * f, ya + (yb - ya) * f
    plays = []
    for f in glob.glob("site2/data/replays/*.json"):
        R = json.load(open(f))
        if not isinstance(R, dict) or not R.get("toggles") or not re.match(r"(QF|SF|Final|R16)", R.get("match") or ""):
            continue
        o = off["matches"].get(R["id"])
        if not o or o.get("rs") is None:
            continue
        rr = [rate.get(t) for t in o["red"] + o["blue"]]
        if None in rr:
            continue
        drv = R.get("driver") or 15.0
        clk = lambda t: t if t <= 15 else 15 + (t - drv)
        steals = []
        for q, ser in R["toggles"].items():
            ss = [(t, c) for t, c in ser if t <= drv + 105]
            for k in range(1, len(ss)):
                t, c = ss[k]
                if c in ("red", "blue") and c != WALLN[q][0] and ss[k - 1][1] != c and t >= drv:
                    who, best = None, 9e9
                    for rb in R["robots"]:
                        if rb["alliance"] != c:
                            continue
                        for a in np.arange(t - 3, t + 0.6, 0.5):
                            p = pos(rb["path"], a)
                            if p:
                                dist = np.hypot(p[0] - TOGM[q][0], p[1] - TOGM[q][1])
                                if dist < 1.0 and dist < best:
                                    best, who = dist, (rb["team"] if rb.get("named") and rb.get("team") else " or ".join(o[c]))
                    held = ss[-1][1] == c and all(cc == c for _, cc in ss[k:])
                    steals.append({"t": round(t, 1), "clock": round(clk(t), 1), "wall": f"{WALLN[q][0]}'s {WALLN[q][1]}", "by": c, "who": who, "held": held})
        if not steals:
            continue
        steals.sort(key=lambda x: x["t"])
        plays.append({"id": R["id"], "event": R.get("event"), "match": R.get("match"), "red": o["red"], "blue": o["blue"], "rs": o["rs"], "bs": o["bs"],
                      "strength": round(sum(rr), 1), "steals": steals[:6], "toggles": {q: [[round(clk(t), 1), c] for t, c in ser if t <= drv + 105] for q, ser in R["toggles"].items()}})
    plays.sort(key=lambda x: (-("Final" in (x["match"] or "")), -x["strength"]))

    # ---- once a Toggle changes hands, how often does it come back before the buzzer, by time left
    RB = [("More than 0:45 left", 45, 999), ("0:45 to 0:20 left", 20, 45), ("Last 20 seconds", 0, 20)]
    rb = {k: [0, 0, []] for k, _, _ in RB}
    rbl = {lv: {k: [0, 0] for k, _, _ in RB} for lv in ("local", "signature")}
    for f in glob.glob("site2/data/replays/*.json"):
        R = json.load(open(f))
        if not isinstance(R, dict) or not R.get("toggles"):
            continue
        drv = R.get("driver") or 15.0
        for q, ser in R["toggles"].items():
            ss = [(t, c) for t, c in ser if t <= drv + 105]
            for k in range(1, len(ss)):
                t, c = ss[k]; pc = ss[k - 1][1]
                if t < drv or c not in ("red", "blue") or pc not in ("red", "blue") or c == pc:
                    continue
                left = drv + 105 - t
                back = next((tt for tt, cc in ss[k + 1:] if cc == pc), None)
                lv = "local" if is_local(R.get("event")) else "signature"
                for name, lo, hi in RB:
                    if lo <= left < hi:
                        rb[name][0] += 1; rbl[lv][name][0] += 1
                        if back is not None:
                            rb[name][1] += 1; rb[name][2].append(back - t); rbl[lv][name][1] += 1
    retakes_level = {lv: [{"label": k, "n": v[k][0], "back": round(v[k][1] / v[k][0], 3) if v[k][0] else None} for k, _, _ in RB] for lv, v in rbl.items()}
    retakes = [{"label": k, "n": rb[k][0], "back": round(rb[k][1] / rb[k][0], 3) if rb[k][0] else None,
                "secs": round(float(np.median(rb[k][2])), 1) if rb[k][2] else None} for k, _, _ in RB]
    sig = [p_ for p_ in plays if "Signature" in (p_["event"] or "") or "Spotlight" in (p_["event"] or "")][:6]
    loc = [p_ for p_ in plays if "Cornfield" in (p_["event"] or "") or "Great Lakes" in (p_["event"] or "")][:3]
    # ---- the Midfield count at the buzzer, from tracked robot positions (robot middles inside the taped square)
    mids = {"more": [], "tie": [], "fewer": [], "none": []}
    for f in glob.glob("site2/data/replays/*.json"):
        R = json.load(open(f))
        if not isinstance(R, dict) or not R.get("robots") or len(R["robots"]) != 4:
            continue
        end = (R.get("driver") or 15.0) + 105
        cnt = {"red": 0, "blue": 0}
        for rb in R["robots"]:
            pts = [q for q in rb["path"] if q[0] <= end]
            if pts and pts[-1][0] >= end - 3 and abs(pts[-1][1]) + abs(pts[-1][2]) <= 0.6096:
                cnt[rb["alliance"]] += 1
        for al, op in (("red", "blue"), ("blue", "red")):
            c = ctx(R["id"], al)
            if not c:
                continue
            key = "none" if cnt[al] + cnt[op] == 0 else "more" if cnt[al] > cnt[op] else "fewer" if cnt[al] < cnt[op] else "tie"
            mids[key].append(c)
    midfield = {k: grp(v) for k, v in mids.items()}

    # ---- guarding: a Toggle you still had with 0:25 left, how often it was lost at the buzzer, by whether
    # the other alliance came near it (1 s or more within 1 m) and whether one of yours stayed near it (5 s or more within 0.9 m)
    TOGP = {"N": (0, 1.78), "S": (0, -1.78), "E": (1.78, 0), "W": (-1.78, 0)}
    OWNQ = {"S": "red", "W": "red", "N": "blue", "E": "blue"}
    gd = {}
    for f in glob.glob("site2/data/replays/*.json"):
        R = json.load(open(f))
        if not isinstance(R, dict) or not R.get("toggles") or len(R.get("robots") or []) != 4:
            continue
        end = (R.get("driver") or 15.0) + 105
        for q, ser in R["toggles"].items():
            ss = [(t, c) for t, c in ser if t <= end]
            at = [c for t, c in ss if t <= end - 25]
            if not ss or not at or at[-1] != OWNQ[q]:
                continue
            own = OWNQ[q]; opp = "blue" if own == "red" else "red"
            def near(side, dist):
                n_ = 0
                for t in np.arange(end - 25, end - 2, 0.5):
                    for rb in R["robots"]:
                        if rb["alliance"] == side:
                            p_ = pos(rb["path"], t)
                            if p_ and np.hypot(p_[0] - TOGP[q][0], p_[1] - TOGP[q][1]) < dist:
                                n_ += 1
                return n_ * 0.5
            key = ("guarded" if near(own, 0.9) >= 5 else "open") + ("_threat" if near(opp, 1.0) >= 1 else "_quiet")
            g = gd.setdefault(key, [0, 0]); g[0] += 1; g[1] += ss[-1][1] == opp
    guard = {k: {"n": v[0], "lost": round(v[1] / v[0], 3)} for k, v in gd.items() if v[0]}
    out = {"guard": guard, "midfield": midfield, "retakes": retakes, "plays": sig + loc, "uneven": uneven_out, "risk": risk, "events": events, "trip_success": {"trips": rt, "took": tk, "held": hd, "by_time": win, "by_level": win_level}, "retakes_level": retakes_level,
           "points_per_rating": round(K, 2), "win_slope": round(float(kfit), 4), "favourite_wins": round(fav, 3), "official_matches": int(len(d)),
           "toggles": {"kept": grp(kept), "stolen": grp(stolen), "neutral": grp(neutral)},
           "steal_timing": [int(v) for v in h], "steals_last20": round(float(np.mean(np.array(steal_t) >= 100)), 3) if steal_t else None,
           "habits": habits, "setups": setup_out, "robot_matches": len(rows)}
    # a Toggle set to your colour by the end of autonomous, against one left yellow: still yours at the buzzer?
    OWNC = {"N": "blue", "E": "blue", "S": "red", "W": "red"}
    aset = {"set": [0, 0], "yellow": [0, 0]}
    for f in glob.glob("site2/data/replays/*.json"):
        try:
            R = json.load(open(f))
        except Exception:
            continue
        if not isinstance(R, dict) or "robots" not in R or R.get("auton_seen") is False:
            continue
        end = (R.get("driver") or 15) + 105
        for q, ser in (R.get("toggles") or {}).items():
            if not ser or ser[0][0] > 16 or q not in OWNC:
                continue
            at = lambda t: next((c for tt, c in reversed(ser) if tt <= t), None)
            a, b = at(15.5), at(end)
            k = "set" if a == OWNC[q] else "yellow" if a == "yellow" else None
            if k and b:
                aset[k][0] += 1; aset[k][1] += b == OWNC[q]
    out["auton_set"] = {k: {"n": n, "held": round(h / n, 3) if n else None} for k, (n, h) in aset.items()}
    json.dump(out, open(OUT, "w"), indent=1)
    print(json.dumps({k: out[k] for k in ("toggles", "steal_timing", "steals_last20")}))
    for x in habits:
        print(x)
    for x in setup_out:
        print(x)


if __name__ == "__main__":
    main()
