"""Robot-level strategy study from reports.json + official results.

Three questions, all judged against team strength (season rating) so a good team doing X doesn't make X look good:
1. Within a team: in matches where a team does more of X than it usually does, does its alliance do better than the
   ratings expected? (team fixed effects; ranges from resampling teams)
2. Play styles: group teams by how they play (k-means on their averages) and see how each style does against
   what its ratings predicted.
3. Team cards for 2360A and the teams at its next events.
Writes data/strategy/teams.json.
"""
import json, os
import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

OFF = json.load(open("site2/data/official.json"))
R = json.load(open("site2/data/reports.json"))
RATE = {t: (v.get("season") or {}).get("rating") for t, v in OFF["teams"].items()}

# margin per rating point, from every official match with ratings
d, y = [], []
for m in OFF["matches"].values():
    if m.get("rs") is None:
        continue
    rr = [RATE.get(t) for t in m["red"] + m["blue"]]
    if None in rr or len(rr) != 4:
        continue
    d.append(rr[0] + rr[1] - rr[2] - rr[3]); y.append(m["rs"] - m["bs"])
d, y = np.array(d), np.array(y)
K = float(d @ y / (d @ d))
# logistic slope for win chance
w = (y > 0) + 0.5 * (y == 0); k = 0.05
for _ in range(100):
    p = 1 / (1 + np.exp(-k * d)); k -= np.sum((w - p) * d) / -np.sum(p * (1 - p) * d * d)
LOGK = float(k)
fav = d != 0
FAV_WIN = float(np.mean((np.sign(d[fav]) == np.sign(y[fav])) + (y[fav] == 0) * 0.5))
upset_big = float(np.mean(np.sign(d[np.abs(d) > 30]) != np.sign(y[np.abs(d) > 30])))


def feats(m):
    a = (m.get("route") and np.array(m["route"])) is not None
    return {
        "other_side": m["other_side"] * 10, "press": m["near_opp_their_side"] * 10,
        "g_own": m["goals"]["own"] * 10, "g_neutral": m["goals"]["neutral"] * 10,
        "g_center": m["goals"]["center"] * 10, "g_opp": m["goals"]["opp"] * 10,
        "flips": m["flips"]["own"] + m["flips"]["opp"], "flips_opp": m["flips"]["opp"],
        "mid_end": float(m["midfield_end"]), "ft": m["ft"] / 10,
        "visits": float(len(m.get("visits") or [])),
        "yellow": (m["carry"] or {}).get("yellow"),
    }


NAMES = {
    "other_side": ("time on the other side", "per extra 10% of driver control"),
    "press": ("pressing opponents on their side", "per extra 10% of driver control"),
    "g_own": ("time at own Alliance Goals", "per extra 10% of driver control"),
    "g_neutral": ("time at neutral Goals", "per extra 10% of driver control"),
    "g_center": ("time at the Center Goal", "per extra 10% of driver control"),
    "g_opp": ("time at the other alliance's Goals", "per extra 10% of driver control"),
    "flips": ("Toggle flips", "per extra flip"),
    "flips_opp": ("Toggle flips on the other side", "per extra flip"),
    "mid_end": ("ending in the Midfield", "ending there vs not"),
    "ft": ("distance driven", "per extra 10 ft"),
    "visits": ("Goal visits", "per extra visit"),
    "yellow": ("share of yellow carried", "per extra 10% of what it carries"),
}

rows = []
for team, rep in R.items():
    for m in rep["matches"]:
        o = OFF["matches"].get(m["id"])
        if not o or o.get("rs") is None:
            continue
        al, op = m["alliance"], "blue" if m["alliance"] == "red" else "red"
        rr = [RATE.get(t) for t in o[al] + o[op]]
        if None in rr or len(rr) != 4:
            continue
        diff = rr[0] + rr[1] - rr[2] - rr[3]
        mar = (o["rs"] - o["bs"]) * (1 if al == "red" else -1)
        f = feats(m)
        if f["yellow"] is not None:
            f["yellow"] *= 10
        rows.append({"team": team, "id": m["id"], "elim": m["elim"], "margin": mar, "diff": diff,
                     "resid": mar - K * diff, "win": 1.0 if mar > 0 else 0.5 if mar == 0 else 0.0,
                     "exp": 1 / (1 + np.exp(-LOGK * diff)), **f})


def within(key, B=300, seed=2):
    by = {}
    for r in rows:
        if r[key] is not None:
            by.setdefault(r["team"], []).append((r[key], r["resid"]))
    teams = [t for t, v in by.items() if len(v) >= 5 and np.std([a for a, _ in v]) > 1e-6]

    def est(ts):
        X, Y = [], []
        for t in ts:
            v = np.array(by[t]); X += list(v[:, 0] - v[:, 0].mean()); Y += list(v[:, 1] - v[:, 1].mean())
        X, Y = np.array(X), np.array(Y)
        return float(X @ Y / (X @ X)) if X @ X > 0 else 0.0
    b = est(teams)
    rng = np.random.default_rng(seed)
    bs = [est([teams[i] for i in rng.integers(0, len(teams), len(teams))]) for _ in range(B)]
    lo, hi = np.percentile(bs, [5, 95])
    return {"key": key, "what": NAMES[key][0], "unit": NAMES[key][1], "points": round(b, 1), "lo": round(float(lo), 1),
            "hi": round(float(hi), 1), "teams": len(teams), "matches": sum(len(by[t]) for t in teams)}


WITHIN = [within(k) for k in NAMES]

# ---- play styles ------------------------------------------------------------
SK = ["other_side", "press", "g_own", "g_neutral", "g_center", "g_opp", "flips", "ft", "visits"]
tm = {}
for r in rows:
    tm.setdefault(r["team"], []).append(r)
teams = [t for t, v in tm.items() if len(v) >= 5]
A = np.array([[np.mean([r[k] for r in tm[t]]) for k in SK] for t in teams])
Z = StandardScaler().fit_transform(A)
best = None
for n in (4, 5, 6):
    km = KMeans(n, n_init=50, random_state=0).fit(Z)
    if best is None or n == 5:
        best = km
lab = best.labels_
styles = []
for c in range(best.n_clusters):
    mem = [teams[i] for i in range(len(teams)) if lab[i] == c]
    cen = {k: round(float(np.mean([A[i][j] for i in range(len(teams)) if lab[i] == c])), 2) for j, k in enumerate(SK)}
    rs = [r for t in mem for r in tm[t]]
    styles.append({"n_teams": len(mem), "n_matches": len(rs), "centre": cen,
                   "won": round(float(np.mean([r["win"] for r in rs])), 3), "expected": round(float(np.mean([r["exp"] for r in rs])), 3),
                   "resid": round(float(np.mean([r["resid"] for r in rs])), 1),
                   "rating": round(float(np.mean([RATE[t] for t in mem])), 1),
                   "teams": sorted(mem, key=lambda t: -RATE[t])})
overall = {k: round(float(A[:, j].mean()), 2) for j, k in enumerate(SK)}

# ---- what separates the best teams -------------------------------------------
top = sorted(teams, key=lambda t: -RATE[t])
q = len(top) // 4
grp = {"top quarter": top[:q], "bottom quarter": top[-q:], "all": top}
profile = {g: {k: round(float(np.mean([np.mean([r[k] for r in tm[t]]) for t in ts])), 2) for k in SK + ["mid_end"]} | {"rating": round(float(np.mean([RATE[t] for t in ts])), 1), "n": len(ts)} for g, ts in grp.items()}

# ---- team cards ---------------------------------------------------------------
def card(t):
    rep = R.get(t); v = tm.get(t, [])
    o = OFF["teams"].get(t, {})
    c = {"team": t, "name": o.get("name"), "season": o.get("season"), "read": rep["n"] if rep else 0}
    if rep:
        c["summary"] = rep["summary"]; c["tags"] = rep["tags"]; c["ranks"] = rep["sections"].get("ranks")
        c["avg"] = {k: round(float(np.mean([r[k] for r in v])), 2) for k in SK + ["mid_end"]} if v else None
        c["resid"] = round(float(np.mean([r["resid"] for r in v])), 1) if v else None
        c["style"] = int(lab[teams.index(t)]) if t in teams else None
        c["auton"] = [{"count": a["count"], "text": a["text"]} for a in rep["sections"]["auton"]["routes"][:2]]
    return c

ev_teams = {}
for e in ("64756", "65018", "65015", "65016"):
    E = OFF["events"][e]
    ev_teams[E["short"]] = [x["n"] for x in E["teams"]]
want = {"2360A"} | {t for ts in ev_teams.values() for t in ts}
cards = {t: card(t) for t in want}

# 2360A's matches in detail
us = sorted(tm.get("2360A", []), key=lambda r: r["id"])
us_m = [m for m in R["2360A"]["matches"]]
out = {"K_points_per_rating": round(K, 2), "logk": LOGK, "fav_win": round(FAV_WIN, 3), "upset_big": round(upset_big, 3),
       "n_official": int(len(d)), "rows": len(rows), "within": WITHIN, "styles": styles, "overall": overall,
       "profile": profile, "events": ev_teams, "cards": cards,
       "us_matches": [{k: (round(v, 2) if isinstance(v, float) else v) for k, v in r.items()} for r in us]}
os.makedirs("data/strategy", exist_ok=True)
json.dump(out, open("data/strategy/teams.json", "w"), indent=1, default=float)
print("K", round(K, 2), "logk", round(LOGK, 4), "fav win", round(FAV_WIN, 3), "upsets |d|>30", round(upset_big, 3), "rows", len(rows))
for w_ in WITHIN:
    print(f"{w_['what']:38s} {w_['points']:6.1f} [{w_['lo']:5.1f},{w_['hi']:5.1f}] {w_['unit']} ({w_['teams']} teams, {w_['matches']} m)")
for i, s in enumerate(styles):
    print(i, s["n_teams"], s["won"], s["expected"], s["resid"], s["rating"], s["centre"], s["teams"][:6])
print(overall)
for g, p in profile.items():
    print(g, p)
