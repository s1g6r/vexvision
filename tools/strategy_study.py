"""What wins in Override: match what robots did (from the tracked video) against official results.

For every read match with an official score and good calibration, each alliance gets a row of what its two
robots did (Midfield ending, time on the other side, Goal time by kind, Toggle flips, autonomous movement,
distance, speed) plus its strength going in (sum of the two teams' season ratings). Comparing the two
alliances of the same match cancels out the event, the field and the stream.

Writes data/strategy/alliances.csv (one row per alliance per match), data/strategy/effects.json (how many
points each behaviour is worth beyond team strength, with 90% bootstrap ranges), data/strategy/buckets.json
(win rates by behaviour, against what the ratings expected) and data/strategy/styles.json (play styles).
Usage: python -m tools.strategy_study --raw /home/claude/work/raw
"""
import argparse, csv, json, os
import numpy as np
from tools import scout_report as SR

FEATS = [  # (key, plain name, unit for one step of the effect)
    ("mid_end", "robots ending in the Midfield", "per robot"),
    ("other_side", "share of driver control on the other side", "per 10% of driver control"),
    ("press", "share of driver control pressing an opponent on their side", "per 10% of driver control"),
    ("g_own", "time at own Alliance Goals", "per 10% of driver control"),
    ("g_neutral", "time at neutral Goals", "per 10% of driver control"),
    ("g_center", "time at the Center Goal", "per 10% of driver control"),
    ("g_opp", "time at the other alliance's Goals", "per 10% of driver control"),
    ("flips_own", "Toggle flips on own side", "per flip"),
    ("flips_opp", "Toggle flips on the other side", "per flip"),
    ("flips_late", "Toggle flips in the last 15 seconds", "per flip"),
    ("auton_m", "metres driven in autonomous", "per metre"),
    ("auton_cross", "robots crossing the Autonomous Line in autonomous", "per robot"),
    ("auton_goals", "Goals stopped at in autonomous", "per Goal"),
    ("dist_ft", "feet driven in driver control", "per 10 ft"),
]
SCALE = {"other_side": 10, "press": 10, "g_own": 10, "g_neutral": 10, "g_center": 10, "g_opp": 10, "dist_ft": 0.1}


def alliance_rows(raw_dir, idx, off):
    rows = []
    for meta in idx:
        o = off["matches"].get(meta["id"])
        if not o or o.get("rs") is None or not (o["rs"] or o["bs"]):
            continue
        p = os.path.join(raw_dir, meta["id"] + ".json")
        if not os.path.exists(p):
            continue
        r = json.load(open(p))
        flips = SR.FLIPS.get(meta["id"], [])
        per = {"red": [], "blue": []}
        for rb in r.get("robots", []):
            if rb.get("alliance") not in per or rb.get("seen_share", 0) < 0.55:
                continue
            f = SR.match_features(r, rb, meta)
            if f:
                per[rb["alliance"]].append(f)
        if len(per["red"]) < 2 or len(per["blue"]) < 2:
            continue                                   # both robots of both alliances, or the pair isn't comparable
        for al in ("red", "blue"):
            ms, op = per[al], ("blue" if al == "red" else "red")
            teams, opps = o[al], o[op]
            rate = [off["teams"].get(t, {}).get("season", {}).get("rating") for t in teams + opps]
            if any(x is None for x in rate):
                continue
            fl = [e for e in flips if e.get("alliance") == al and e.get("type", "flip") == "flip"]
            au = [SR.auton_steps(m["route"]) for m in ms if m["route"]]
            row = {
                "id": meta["id"], "event": meta["event"], "match": meta["match"], "alliance": al,
                "elim": int(ms[0]["elim"]), "teams": "&".join(teams), "opps": "&".join(opps),
                "score": o["rs"] if al == "red" else o["bs"], "opp_score": o["bs"] if al == "red" else o["rs"],
                "rating": rate[0] + rate[1], "opp_rating": rate[2] + rate[3],
                "mid_end": sum(m["midfield_end"] for m in ms),
                "other_side": float(np.mean([m["other_side"] for m in ms])),
                "press": float(np.mean([m["near_opp_their_side"] for m in ms])),
                "flips_own": sum(not e["theirs"] for e in fl), "flips_opp": sum(e["theirs"] for e in fl),
                "flips_late": sum(e["t"] >= 90 for e in fl),
                "auton_seen": int(len(au) == 2),
                "auton_m": sum(a["moved_m"] for a in au) if len(au) == 2 else None,
                "auton_cross": sum(a["crosses"] for a in au) if len(au) == 2 else None,
                "auton_goals": sum(sum(1 for _, s in a["stops"] if "Goal" in s) + ("Goal" in a["end"]) for a in au) if len(au) == 2 else None,
                "dist_ft": sum(m["ft"] for m in ms),
            }
            for k in ("own", "neutral", "center", "opp"):
                row["g_" + k] = float(np.mean([m["goals"][k] for m in ms]))
            row["margin"] = row["score"] - row["opp_score"]
            row["win"] = 1.0 if row["margin"] > 0 else 0.5 if row["margin"] == 0 else 0.0
            rows.append(row)
    return rows


def paired(rows):
    """One row per match: red minus blue for every feature, and red's margin."""
    by = {}
    for r in rows:
        by.setdefault(r["id"], {})[r["alliance"]] = r
    return [(m["red"], m["blue"]) for m in by.values() if "red" in m and "blue" in m]


def fit(pairs, keys, B=400, seed=1):
    """Margin = a * rating difference + sum(b_k * feature difference). No intercept: red/blue are symmetric."""
    X = np.array([[a["rating"] - b["rating"]] + [(a[k] - b[k]) * SCALE.get(k, 1) for k in keys] for a, b in pairs], float)
    y = np.array([a["margin"] for a, b in pairs], float)
    coef = np.linalg.lstsq(X, y, rcond=None)[0]
    rng = np.random.default_rng(seed)
    boot = np.array([np.linalg.lstsq(X[i], y[i], rcond=None)[0] for i in (rng.integers(0, len(y), len(y)) for _ in range(B))])
    lo, hi = np.percentile(boot, [5, 95], axis=0)
    resid = y - X @ coef
    base = np.linalg.lstsq(X[:, :1], y, rcond=None)[0]
    r2 = 1 - resid.var() / y.var(); r2_base = 1 - (y - X[:, :1] @ base).var() / y.var()
    return coef, lo, hi, r2, r2_base, len(y)


def expected_win(pairs):
    """Win chance from the rating difference alone (logistic fit), so a behaviour can be judged against it."""
    d = np.array([a["rating"] - b["rating"] for a, b in pairs]); w = np.array([a["win"] for a, b in pairs])
    k = 0.05
    for _ in range(200):                              # 1-parameter logistic, Newton steps
        p = 1 / (1 + np.exp(-k * d)); g = np.sum((w - p) * d); h = -np.sum(p * (1 - p) * d * d)
        k -= g / h
    return k


def buckets(rows, k):
    out = []
    def add(name, sel):
        g = [r for r in rows if sel(r)]
        if len(g) < 25:
            return
        exp = np.mean([1 / (1 + np.exp(-k * (r["rating"] - r["opp_rating"]))) for r in g])
        out.append({"group": name, "n": len(g), "won": round(float(np.mean([r["win"] for r in g])), 3), "expected": round(float(exp), 3),
                    "margin": round(float(np.mean([r["margin"] for r in g])), 1)})
    for n in (0, 1, 2):
        add(f"{n} robots ending in the Midfield", lambda r, n=n: r["mid_end"] == n)
    for lo, hi in ((0, .1), (.1, .2), (.2, .35), (.35, 1.01)):
        add(f"{int(lo*100)}–{int(min(hi,1)*100)}% of driver control on the other side", lambda r, lo=lo, hi=hi: lo <= r["other_side"] < hi)
    for n, lab in ((0, "no Toggle flips"), (1, "1 Toggle flip"), (2, "2 or more Toggle flips")):
        add(lab, lambda r, n=n: (r["flips_own"] + r["flips_opp"] == n) if n < 2 else (r["flips_own"] + r["flips_opp"] >= 2))
    add("a flip on the other side", lambda r: r["flips_opp"] >= 1)
    add("no robot moved in autonomous", lambda r: r["auton_seen"] and r["auton_m"] < 1.2)
    add("both robots moved in autonomous", lambda r: r["auton_seen"] and r["auton_m"] >= 1.2)
    add("reached 2+ Goals in autonomous", lambda r: r["auton_seen"] and r["auton_goals"] >= 2)
    add("crossed the Autonomous Line", lambda r: r["auton_seen"] and r["auton_cross"] >= 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True)
    ap.add_argument("--index", default="site2/data/replays/index.json")
    ap.add_argument("--official", default="site2/data/official.json")
    ap.add_argument("--flips", default="data/toggle_flips.json")
    ap.add_argument("--out", default="data/strategy")
    a = ap.parse_args()
    SR.FLIPS.update(json.load(open(a.flips)))
    off = json.load(open(a.official))
    idx = [x for x in json.load(open(a.index)) if not x.get("error") and (x.get("calibrated") or 0) >= 0.6]
    rows = alliance_rows(a.raw, idx, off)
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, "alliances.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    pairs = paired(rows)
    full = [(x, y) for x, y in pairs if x["auton_seen"] and y["auton_seen"]]
    keys = [k for k, _, _ in FEATS]
    coef, lo, hi, r2, r2b, n = fit(full, keys)
    k = expected_win(pairs)
    eff = {"matches": n, "r2_rating_only": round(r2b, 3), "r2_with_play": round(r2, 3),
           "rating_points": round(float(coef[0]), 2),
           "effects": [{"key": key, "what": name, "unit": unit, "points": round(float(c), 1), "lo": round(float(l), 1), "hi": round(float(h), 1)}
                       for (key, name, unit), c, l, h in zip(FEATS, coef[1:], lo[1:], hi[1:])]}
    json.dump(eff, open(os.path.join(a.out, "effects.json"), "w"), indent=1)
    json.dump({"logistic_k": k, "groups": buckets(rows, k)}, open(os.path.join(a.out, "buckets.json"), "w"), indent=1)
    print(f"{len(rows)} alliance rows, {len(pairs)} matches, {n} with both autons; R2 {r2b:.3f} -> {r2:.3f}")


if __name__ == "__main__":
    main()
