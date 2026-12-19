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

from vexvision import calibrate as C

class Pics:
    """The robots' boxes in the picture (box_log, about once a second) and each frame's field fit, for asking which
    robot was touching a Goal in the picture. Checked against video, this beats field positions where they disagree,
    mostly because Great Lakes' wide lens bends the field positions."""
    def __init__(self, P):
        self.ok = bool(P.get("box_log")) and bool(P.get("cal_log"))
        if not self.ok: return
        self.who = {str(r["track"]): (r["team"] or f"#{r['track']}", r["alliance"]) for r in P["robots"]}
        self.cal = P["cal_log"]; self.cts = np.array([x[0] for x in self.cal])
        self.bl = P["box_log"]; self.bts = np.array([x[0] for x in self.bl])
    def nearest(self, g, T, allowed, back=8.0, fwd=1.0):
        """Robot whose box comes closest to the Goal's base in the picture, in box sizes (0 = touching), with a small
        penalty for being further from the moment the stack grew. Returns (team, distance) per alliance."""
        best = {}
        for t in np.arange(T - back, T + fwd + 0.01, 1.0):
            j = int(np.argmin(abs(self.cts - t))); b = int(np.argmin(abs(self.bts - t)))
            if abs(self.cts[j] - t) > 2 or abs(self.bts[b] - t) > 1.5: continue
            u, v = C.to_img(np.array(self.cal[j][1]), [[g.x, g.y]])[0]
            for k, (x0, y0, x1, y1) in self.bl[b][1].items():
                team, al = self.who.get(k, (None, None))
                if team is None: continue
                d = np.hypot(max(x0 - u, 0, u - x1), max(y0 - v, 0, v - y1)) / max(x1 - x0, y1 - y0, 1) + 0.02 * abs(t - T)
                if al not in best or d < best[al][1]: best[al] = (team, d)
        mine = [best[a] for a in best if allowed in (None, a)]
        return (min(mine, key=lambda x: x[1]) if mine else (None, 9.0)), best

def credit_match(mid):
    d = json.load(open(f"{TL}/{mid}.json")); P = json.load(open(f"{RAW}/{mid}.json"))
    t = np.array(d["t"]); rel = t - P["t_start"]
    robots = robot_xy(P); out = {}; pics = Pics(P)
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
                need = allowed or (None if c == "y" else {"r": "red", "b": "blue"}[c])
                if pics.ok:
                    (pw, pd), allal = pics.nearest(g, tt[k] + P["t_start"], need)
                    other = min((v[1] for a, v in allal.items() if need and a != need), default=9.0)
                    if pw and pd <= 0.6 and not (need and not allowed and pd > 0.3 and other < 0.05):
                        who = pw
                    elif pw and need and not allowed and other < 0.05:
                        who = None       # only the other alliance's robot is at the Goal: not a placement of ours
                    else:
                        who = "?"
                else:
                    who = "?"
                if who == "?":
                  who, dw = nearest(robots, g, tt[k], need, dist=True)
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
    # keep earlier credit for matches whose timeline or reading isn't here (after a workspace reset, say)
    old = json.load(open(OUT)) if os.path.exists(OUT) else {}
    kept = {m: v for m, v in old.items() if m not in res}
    res.update(kept)
    json.dump(res, open(OUT, "w")); print(len(res), "matches", f"({len(kept)} kept from before)" if kept else "")
