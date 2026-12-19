"""Which Pin colours show on each Goal at the end of a match, read from the top-down local streams.

For each Goal, look at the column above the Goal's own height (so a red or blue Alliance Goal's base doesn't count)
and count red, blue and yellow pixels there over the few seconds after the buzzer, when robots have stopped.
Only the owning alliance can place on an Alliance Goal, so the colours on a team's Alliance Goals show what that
alliance chose to score: its own colour or yellow.

Writes data/strategy/goal_colours.json: {match id: {goal name: {"red": n, "blue": n, "yellow": n, "frames": k}}}
"""
import sys, json, glob, os, subprocess, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from vexvision import field as F, calibrate as C, readers

RAW = "/home/claude/work/raw"
CLIPS = ["/home/claude/work/cc/clips", "/home/claude/work/gl/clips"]
OUT = "data/strategy/goal_colours.json"
W, Hh = 1280, 720

# Where tall things lean in each stream. Measured by hand from standing Pin stacks:
# a stack leans straight away from the point V, by about `lean` times its distance from V.
CAMS = {"cc": {"V": (636, 705), "lean": 0.30, "body": 0.07},
        "gl": {"V": (640, 1200), "lean": 0.16, "body": 0.04}}

def strip_pts(H, g, cam):
    """Pixels along the line a stack on this Goal would cover. Returns (points, is_above_body)."""
    b = C.to_img(H, [[g.x, g.y]])[0]
    v = b - np.array(cam["V"], float); dist = np.linalg.norm(v); d = v / dist; n = np.array([-d[1], d[0]])
    L = cam["lean"] * dist * (g.height + 450) / 600
    body = cam["body"] * dist + 14
    pts, up = [], []
    for s in np.arange(-6, L, 2.0):
        half = 9 + 0.27 * max(s, 0)          # a wedge, so a small error in the lean angle doesn't miss the stack
        for w in np.arange(-half, half + 0.1, 3.0):
            pts.append(b + d * s + n * w); up.append(s > body)
    return np.array(pts).round().astype(int), np.array(up)

def read_match(mid):
    P = json.load(open(f"{RAW}/{mid}.json"))
    clip = next((f"{d}/{mid}.mp4" for d in CLIPS if os.path.exists(f"{d}/{mid}.mp4")), None)
    if not clip or not P.get("cal_log") or P.get("t_driver") is None:
        return None
    cam = CAMS[mid[:2]]
    cal = [(t, np.array(h)) for t, h in P["cal_log"]]
    ts = np.array([t for t, _ in cal])
    out = {g.name: {"red": 0, "blue": 0, "yellow": 0, "frames": 0} for g in F.GOALS}
    t0 = P["t_driver"] + 105.6
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{t0:.2f}", "-i", clip, "-t", "4", "-vf", f"fps=2,scale={W}:{Hh}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    n = len(raw) // (W * Hh * 3)
    for k in range(n):
        t = t0 + (k + 0.5) / 2
        j = int(np.argmin(abs(ts - t)))
        if abs(ts[j] - t) > 4:
            continue
        H = cal[j][1]
        img = np.frombuffer(raw[k * W * Hh * 3:(k + 1) * W * Hh * 3], np.uint8).reshape(Hh, W, 3)
        cls = readers.colour_classes(cv2.cvtColor(img, cv2.COLOR_BGR2HSV))
        cls[:int(0.065 * Hh)] = 0; cls[int(0.14 * Hh):int(0.9 * Hh), int(0.85 * W):] = 0   # title band, score boxes
        for g in F.GOALS:
            p, up = strip_pts(H, g, cam)
            ok = (p[:, 0] >= 0) & (p[:, 0] < W) & (p[:, 1] >= 0) & (p[:, 1] < Hh)
            if ok.mean() < 0.6:
                continue
            c = cls[p[ok, 1], p[ok, 0]]; u = up[ok]
            o = out[g.name]; o["frames"] += 1
            o["red"] += int(((c == 1) & u).sum()); o["blue"] += int(((c == 2) & u).sum()); o["yellow"] += int((c == 3).sum())
    return out

if __name__ == "__main__":
    ids = sys.argv[1:] or sorted(os.path.basename(f)[:-4] for d in CLIPS for f in glob.glob(f"{d}/*.mp4"))
    res = json.load(open(OUT)) if os.path.exists(OUT) and not sys.argv[1:] else {}
    for mid in ids:
        if not os.path.exists(f"{RAW}/{mid}.json"):
            continue
        r = read_match(mid)
        if r:
            res[mid] = r
    if not sys.argv[1:]:
        json.dump(res, open(OUT, "w"))
    print(len(res), "matches")
    if sys.argv[1:]:
        for mid in ids:
            print(mid, {g: (v["red"], v["blue"], v["yellow"]) for g, v in res.get(mid, {}).items()})


# ---- per-team habits -------------------------------------------------------------------------------------------
# Hand check (Dec 6, 24 random Alliance Goal crops): under 20 yellow pixels a frame was never a yellow Pin on the Goal
# (loose Pins, robots, people in the background); 20 to 45 was right about 5 times in 8; over 45 was right 8 in 8.
# A yellow half showing on a stack is roughly 20 pixels a frame, so halves are a rough count, not exact.
PX_PER_HALF = 20.0
MIN_PX = 20.0
OWN = {"red": {"bottom": "SW", "left": "WS"}, "blue": {"bottom": "NE", "left": "EN"}}
NEUTRAL_IN = {"SW": "SE", "WS": "WN", "NE": "NW", "EN": "ES"}   # the neutral Goal in the same quadrant

def halves(v):
    if "halves" in v:
        return v["halves"]
    y = v["yellow"] / max(1, v["frames"])
    return 0.0 if y < MIN_PX else round(y / PX_PER_HALF * 2) / 2

STACKS = "data/strategy/stacks.json"

def from_stacks(path=STACKS):
    """The stack reader's output (tools/stackreader: expected scoring halves per Goal, red/blue/yellow, averaged over
    frames just after the buzzer) in this file's form."""
    D = json.load(open(path))
    sig = path.replace("stacks.json", "stacks_sig.json")            # Signature matches read on the Mac
    if os.path.exists(sig):
        D.update(json.load(open(sig)))
    return {m: {g: {"frames": 1, "halves": round(v[2] * 2) / 2} for g, v in gs.items()} for m, gs in D.items()}

def habits(goal_file=STACKS, raw=RAW):
    D = from_stacks(goal_file) if goal_file.endswith("stacks.json") else json.load(open(goal_file))
    per = {}
    for mid, goals in D.items():
        try:
            teams = json.load(open(f"{raw}/{mid}.json"))["teams"]
        except Exception:
            continue
        for al in ("red", "blue"):
            if not any(g in goals and goals[g]["frames"] for g in OWN[al].values()):
                continue
            row = {"match": mid}
            for side, g in OWN[al].items():
                if g not in goals or not goals[g]["frames"]:
                    row[side] = row[side + "_stake"] = None          # that Goal wasn't seen at the buzzer
                    continue
                row[side] = halves(goals[g])
                row[side + "_stake"] = row[side] + (halves(goals[NEUTRAL_IN[g]]) if NEUTRAL_IN[g] in goals else 0)
            for t in teams.get(al, []):
                per.setdefault(t, []).append(row)
    out = {}
    for t, rows in per.items():
        n = len(rows)
        def avg(k):
            xs = [r[k] for r in rows if r[k] is not None]
            return round(sum(xs) / len(xs), 1) if xs else 0.0
        yel = [r for r in rows if (r["bottom"] or 0) + (r["left"] or 0) >= 1]
        out[t] = {
            "n": n,
            "yellow_matches": len(yel),
            "avg": round(sum((r["bottom"] or 0) + (r["left"] or 0) for r in rows) / n, 1),
            "bottom": avg("bottom"), "left": avg("left"),
            "bottom_stake": avg("bottom_stake"), "left_stake": avg("left_stake"),
            "matches": [[r["match"], r["bottom"], r["left"]] for r in rows],
        }
    return out
