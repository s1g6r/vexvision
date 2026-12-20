"""Robot Lab model check: does what a robot can do, as measured from video, explain how strong it is?

For every team with enough tracked matches: capabilities from reports.json (speed, time between Goals, Goal visits,
autons, Toggle trips, parking...) against its season rating from official results. Pass if a plain linear model,
tested on teams it never saw (5-fold cross-validation, repeated), explains a real share of the rating differences,
and the capabilities we'd turn into "upgrades" keep the same sign when the data are resampled.
Usage: python -m tools.lab.model_check [--min-matches 6]
"""
import json, sys, random, statistics as st
import numpy as np

MIN = int(sys.argv[sys.argv.index("--min-matches") + 1]) if "--min-matches" in sys.argv else 6
R = json.load(open("site2/data/reports.json")); O = json.load(open("site2/data/official.json"))

FEATS = {   # name: (how to read it, plain words)
    "cycle_s":     (lambda s: s["scoring"]["cycle_s"], "seconds between Goals"),
    "visits":      (lambda s: s["scoring"]["visits_per_match"], "Goal visits a match"),
    "top_ms":      (lambda s: s["robot"]["top_fps"], "top speed (m/s)"),
    "cruise_ms":   (lambda s: s["robot"]["cruise_fps"], "cruising speed (m/s)"),
    "moving":      (lambda s: s["robot"]["moving"], "share of the match moving"),
    "other_side":  (lambda s: s["defence"]["other_side"], "share of driver control on their side"),
    "trips":       (lambda s: s["fight"]["trips"], "trips to their Toggles a match"),
    "late_trips":  (lambda s: s["fight"]["late"], "late trips a match"),
    "midfield":    (lambda s: s["endgame"]["midfield"], "share of matches parked in the Midfield"),
    "auton_same":  (lambda s: s["auton"]["routes"][0]["count"] / max(1, s["auton"]["seen"]), "share of matches running its main auton"),
    "neutral_share": (lambda s: s["scoring"]["by_kind"]["neutral"] / max(0.1, sum(s["scoring"]["by_kind"].values())), "share of visits to neutral Goals"),
}
rows, names = [], list(FEATS)
for t, r in R.items():
    if (r.get("n") or 0) < MIN: continue
    rt = (O["teams"].get(t) or {}).get("season", {}).get("rating")
    if rt is None: continue
    try: x = [FEATS[k][0](r["sections"]) for k in names]
    except (KeyError, TypeError, IndexError, ZeroDivisionError): continue
    if any(v is None for v in x): continue
    rows.append((t, x, rt))
X = np.array([r[1] for r in rows], float); y = np.array([r[2] for r in rows], float)
mu, sd = X.mean(0), X.std(0) + 1e-9; Z = (X - mu) / sd
def fit(Z, y, lam=3.0):
    A = np.c_[np.ones(len(Z)), Z]; I = np.eye(A.shape[1]); I[0, 0] = 0
    return np.linalg.solve(A.T @ A + lam * I, A.T @ y)
def pred(b, Z): return b[0] + Z @ b[1:]
# repeated 5-fold cross-validation
rng = random.Random(1); r2s = []
for rep in range(20):
    idx = list(range(len(y))); rng.shuffle(idx); folds = [idx[i::5] for i in range(5)]; yhat = np.zeros(len(y))
    for f in folds:
        tr = [i for i in idx if i not in set(f)]; b = fit(Z[tr], y[tr]); yhat[f] = pred(b, Z[f])
    r2s.append(1 - ((y - yhat) ** 2).sum() / ((y - y.mean()) ** 2).sum())
# bootstrap sign stability
B = []; nb = 500
for _ in range(nb):
    s = [rng.randrange(len(y)) for _ in range(len(y))]; B.append(fit(Z[s], y[s])[1:])
B = np.array(B); full = fit(Z, y)[1:]
print(f"teams: {len(y)} (at least {MIN} tracked matches and a season rating)")
print(f"cross-validated R^2: mean {st.mean(r2s):.3f}, range {min(r2s):.3f} to {max(r2s):.3f}  (share of rating differences explained on unseen teams)")
print(f"{'capability':44s} {'rating pts per 1 sd':>20s} {'same sign':>10s} {'1 sd =':>10s}")
for j, k in enumerate(names):
    same = max((B[:, j] > 0).mean(), (B[:, j] < 0).mean())
    print(f"{FEATS[k][1]:44s} {full[j]:20.2f} {same:10.0%} {sd[j]:10.3f}")
json.dump({"teams": len(y), "cv_r2": st.mean(r2s), "cv_r2_min": min(r2s), "names": names, "mu": mu.tolist(), "sd": sd.tolist(), "coef": full.tolist(),
           "sign": [float(max((B[:, j] > 0).mean(), (B[:, j] < 0).mean())) for j in range(len(names))]}, open("tools/lab/model_check.json", "w"), indent=1)
