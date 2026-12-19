"""Who scored what: from each Goal's stack timeline, find when it grew and credit the robot that was at that Goal.

Stacks almost only grow: nobody may take scored Pins off a neutral Goal, the other alliance can't touch your Alliance
Goals, and owners rarely empty their own. So each colour's count is smoothed into a never-decreasing series, and every
rise is credited to the robot closest to that Goal in the seconds before it (only the owning alliance for an Alliance
Goal). Halves are counted per colour; points come later, once the Toggles at the buzzer are known.
Writes data/strategy/credit.json: {match: {team: {"r": n, "b": n, "y": n, "by_goal": {goal: [r, b, y]}}, "_none": {...}}}
"""
import sys, os, json, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from vexvision import field as F
TL = "/home/claude/work/stacks/timeline"; RAW = "/home/claude/work/raw"; OUT = "data/strategy/credit.json"

def isotonic(y):
    """Least-squares non-decreasing fit (pool adjacent violators)."""
    vals, wts, cnt = [], [], []
    for v in y:
        vals.append(v); wts.append(1.0); cnt.append(1)
        while len(vals) > 1 and vals[-2] > vals[-1]:
            w = wts[-2] + wts[-1]; v2 = (vals[-2] * wts[-2] + vals[-1] * wts[-1]) / w
            c = cnt[-2] + cnt[-1]; vals[-2:] = [v2]; wts[-2:] = [w]; cnt[-2:] = [c]
    out = []
    for v, c in zip(vals, cnt): out += [v] * c
    return np.array(out)

def robot_xy(P):
    out = []
    for r in P["robots"]:
        p = np.array(r["path"], float)
        if len(p): out.append((r["team"] or f"#{r['track']}", r["alliance"], p))
    return out

def nearest(robots, g, t_rel, allowed, back=8.0, fwd=1.0, maxd=1200.0, dist=False):
    best, bd = None, maxd
    for team, al, p in robots:
        if allowed and al != allowed: continue
        m = (p[:, 0] >= t_rel - back) & (p[:, 0] <= t_rel + fwd)
        if not m.any(): continue
        d = np.hypot(p[m, 1] - g.x, p[m, 2] - g.y).min()
        if d < bd: best, bd = team, d
    return (best, bd) if dist else best

def credit_match(mid):
    d = json.load(open(f"{TL}/{mid}.json")); P = json.load(open(f"{RAW}/{mid}.json"))
    t = np.array(d["t"]); rel = t - P["t_start"]
    robots = robot_xy(P); out = {}
    for gname, ser in d["goals"].items():
        g = F.GOAL_BY_NAME[gname]; allowed = g.kind if g.kind in ("red", "blue") else None
        ok = np.array([v is not None for v in ser])
        if ok.sum() < 8: continue
        arr = np.array([v for v in ser if v is not None]); tt = rel[ok]
        # light smoothing against single-frame misreads, then never-decreasing
        sm = np.array([np.median(arr[max(0, i - 2):i + 3], 0) for i in range(len(arr))])
        for ci, c in enumerate("rby"):
            iso = isotonic(sm[:, ci])
            rises = np.diff(np.r_[iso[0], iso])
            for k in np.nonzero(rises > 0.05)[0]:
                # a red or blue half almost always comes from that alliance's robot (each Pin's coloured half is its
                # owner's colour; only the 4 red/blue Pins break this), so look only at that alliance for those
                who, dw = nearest(robots, g, tt[k], allowed or (None if c == "y" else {"r": "red", "b": "blue"}[c]), dist=True)
                if who and not allowed and c != "y":
                    # a robot of the other alliance right at the Goal while ours is far off: checked against video, that
                    # "rise" is usually the other robot blocking or nudging the stack, not a placement
                    _, da = nearest(robots, g, tt[k], None, dist=True)
                    if dw > 600 and da < 0.5 * dw:
                        who = None
                who = who or "_none"
                o = out.setdefault(who, {"r": 0.0, "b": 0.0, "y": 0.0, "by_goal": {}, "events": []})
                o[c] += rises[k]; bg = o["by_goal"].setdefault(gname, [0.0, 0.0, 0.0]); bg[ci] += rises[k]
                # match clock: autonomous is the first 15 s, driver control 105 s after the pause
                tm = tt[k] if tt[k] <= 16 else 15 + (tt[k] + P["t_start"] - P["t_driver"])
                o["events"].append([round(float(tm), 1), gname, c, round(float(rises[k]), 2)])
    for o in out.values():
        for c in "rby": o[c] = round(o[c], 2)
        o["by_goal"] = {k: [round(x, 2) for x in v] for k, v in o["by_goal"].items()}
        o["events"].sort()
    return out

if __name__ == "__main__":
    res = {}
    for f in sorted(glob.glob(f"{TL}/*.json")):
        mid = os.path.basename(f)[:-5]
        try: res[mid] = credit_match(mid)
        except Exception as e: print(mid, e)
    json.dump(res, open(OUT, "w")); print(len(res), "matches")
