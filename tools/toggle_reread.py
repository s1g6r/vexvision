"""Re-read the Toggles from match video with the bar finder (Dec 2026).

The old reader sampled a fixed band above each wall from the field model. On wide lenses the wall bends and the
Toggle lands a few dozen pixels off that band, so most walls read nothing. This finds the Toggle bar itself: a long,
thin patch of one game colour lying along the wall near where the model puts it. Per match it first finds where the
bar sits in the picture (the spot where a bar of the right length turns up in the most frames; the camera doesn't
move within a match), then reads its colour once a second within 18 px of that spot. A bar a robot is covering reads
nothing, as before.

Checked by eye on Great Lakes #1: 57 of 57 readings right across three matches (crops in docs/LOG.md, Dec 20),
coverage in the match up from 0-63% to 72-100% per wall.

    python -m tools.toggle_reread JOBS OUT_DIR [K N]
JOBS: lines of "match_id<TAB>clip path" (the clip whose time base the match's perception file uses).
Writes OUT_DIR/<match_id>.json = {"size": [w, h], "prior": {wall: [x, y] | null}, "obs": {wall: [[t, colour|null], ...]}}
"""
import bisect, json, math, os, sys
import cv2, numpy as np
from vexvision import calibrate as C, field as F, readers as RD

Z = 300.0
STEP = 1.0
KER = np.ones((3, 3), np.uint8)


def classes(bgr):
    """game colours, a little more forgiving than the main reader (washed-out pink and light blue Toggles on
    brightly lit fields), which is safe here because only a long thin bar near the Toggle counts"""
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    h, s_, v = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    sat = (s_ > 75) & (v > 90)
    out = np.zeros(h.shape, np.uint8)
    out[sat & ((h <= 8) | (h >= 165))] = 1
    out[sat & (h >= 88) & (h <= 128)] = 2
    out[sat & (h >= 18) & (h <= 38)] = 3
    return out
PERC = os.environ.get("PERC_DIR", "/home/claude/work/percall")


def geom(H, cam, q):
    x, y = F.TOGGLES[q]; d = np.array([1.0, 0]) if q in "NS" else np.array([0, 1.0])
    def P(s):
        px, py = np.array([x, y]) + d * s
        return C.to_img(H, [[px, py]])[0] + (cam.project([[px, py, Z]]) - cam.project([[px, py, 0]]))[0]
    a, b = P(-F.TOGGLE_LEN / 2), P(F.TOGGLE_LEN / 2)
    return (a + b) / 2, b - a


def find_bars(img, H, cam, q, prior=None):
    """candidate bars near the Toggle: (colour, (x, y), length px, area, share of the main colour)"""
    c, v = geom(H, cam, q); L = float(np.linalg.norm(v))
    if not np.isfinite(L) or L < 12 or not np.all(np.isfinite(c)):
        return []
    ang = math.degrees(math.atan2(v[1], v[0]))
    if prior is not None:
        c = prior
    hw, hh = int(max(60, 0.9 * L)), int(max(45, 0.6 * L))
    h, w = img.shape[:2]
    X0, Y0, X1, Y1 = max(0, int(c[0] - hw)), max(0, int(c[1] - hh)), min(w, int(c[0] + hw)), min(h, int(c[1] + hh))
    if X1 - X0 < 20 or Y1 - Y0 < 20:
        return []
    win = classes(img[Y0:Y1, X0:X1])
    up = cam.project([[*_floor(F.TOGGLES[q]), Z + 200]]) - cam.project([[*_floor(F.TOGGLES[q]), Z]])
    up = up[0] / (np.linalg.norm(up[0]) + 1e-9)
    anyc = cv2.morphologyEx(((win > 0) * 255).astype(np.uint8), cv2.MORPH_CLOSE, KER)
    n, lab, st, _ = cv2.connectedComponentsWithStats(anyc, 8)
    out = []
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA]
        if area < max(25, 0.04 * L * L / 6):
            continue
        ys, xs = np.nonzero(lab == i)
        (cx, cy), (rw, rh), ra = cv2.minAreaRect(np.c_[xs, ys].astype(np.float32))
        long, short = max(rw, rh), max(1.0, min(rw, rh))
        if long < 0.45 * L or long > 1.6 * L or long / short < 2.2:
            continue
        a = ra if rw >= rh else ra + 90
        if abs(((a - ang) + 90) % 180 - 90) > 22:
            continue
        cols = win[ys, xs]; keep = cols > 0
        cols, xs, ys = cols[keep], xs[keep], ys[keep]
        if not len(cols):
            continue
        out.append((*face(cols, xs, ys, v, up, L), (cx + X0, cy + Y0), long, area))
    return [(c, xy, lg, ar, sh) for c, sh, xy, lg, ar in out]


def _floor(xy):
    return float(xy[0]), float(xy[1])


def face(cols, xs, ys, along, up, Lexp):
    """The colour the Toggle shows. One colour: that one. Two colours side by side along the bar: half turned
    ("split", counts for no one). Two colours one above the other: the camera sees two faces of the bar (low or side
    angles), and the top face is the one that counts."""
    vals, cnt = np.unique(cols, return_counts=True)
    order = np.argsort(-cnt)
    main = int(vals[order[0]]); share = cnt[order[0]] / cnt.sum()
    if share >= 0.8 or len(vals) < 2:
        return RD.NAMES[main], float(share)
    sec = int(vals[order[1]])
    if cnt[order[1]] < 0.2 * cnt.sum():
        return RD.NAMES[main], float(share)
    a = along / (np.linalg.norm(along) + 1e-9)
    P = np.c_[xs, ys].astype(float)
    m1, m2 = cols == main, cols == sec
    da = abs((P[m1] @ a).mean() - (P[m2] @ a).mean())
    L = max(1.0, float(np.ptp(P @ a)))
    if da > 0.25 * L:
        if np.ptp(P[m1] @ a) >= 0.7 * Lexp:           # one colour spans the whole Toggle: the other is something touching its end
            return RD.NAMES[main], 1.0
        return RD.NAMES[main], float(share)          # side by side: half turned (share < 0.8 makes it "split")
    # stacked: the band further along the camera's up direction is the top face
    top = main if (P[m1] @ up).mean() > (P[m2] @ up).mean() else sec
    return RD.NAMES[top], 1.0


def read(img, H, cam, q, prior, maxd=18.0):
    bars = [b for b in find_bars(img, H, cam, q, prior) if math.hypot(b[1][0] - prior[0], b[1][1] - prior[1]) <= maxd]
    if not bars:
        return None
    b = max(bars, key=lambda b: b[3] - 3.0 * math.hypot(b[1][0] - prior[0], b[1][1] - prior[1]))
    return RD.toggle_state(b[0], b[4])


def perc_size(P):
    xs = [r[5] for _, rows, _ in P.get("det_log") or [] for r in rows] or [0]
    ys = [r[6] for _, rows, _ in P.get("det_log") or [] for r in rows] or [0]
    for w, h in ((640, 360), (854, 480), (960, 540), (1280, 720), (1920, 1080)):
        if max(xs) <= w + 2 and max(ys) <= h + 2:
            return w, h
    return 1920, 1080


def frames(path, size, step=STEP, t0=None, t1=None):
    cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    k, nxt = 0, (t0 or 0.0)
    if t0:
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(t0 * fps)); k = int(t0 * fps)
    while True:
        t = k / fps
        if t1 is not None and t > t1:
            break
        if t + 1e-6 >= nxt:
            ok, img = cap.read()
            if not ok:
                break
            if img.shape[1] != size[0]:
                img = cv2.resize(img, size, interpolation=cv2.INTER_LINEAR)
            yield t, img; nxt += step
        elif not cap.grab():
            break
        k += 1


def reread(mid, clip):
    P = json.load(open(os.path.join(PERC, mid + ".perc.json")))
    cl = P.get("cal_log") or []
    if not cl:
        return None
    ts = [c[0] for c in cl]
    size = perc_size(P)
    t_start = P.get("t_start")
    t0 = max(0.0, (t_start or 0) - 20) if t_start is not None else None
    t1 = t_start + 200 if t_start is not None else None
    def H_at(t):
        i = bisect.bisect_left(ts, t)
        j = min([j for j in (i - 1, i) if 0 <= j < len(ts)], key=lambda j: abs(ts[j] - t), default=None)
        return None if j is None or abs(ts[j] - t) > 1.5 else np.array(cl[j][1])
    fr = []
    for t, img in frames(clip, size, t0=t0, t1=t1):
        H = H_at(t)
        if H is None:
            continue
        fr.append((round(t, 2), img, H, C.camera_from_h(H, size)))
    prior = {}
    for q in F.TOGGLES:
        hits = []
        for k, (t, img, H, cam) in enumerate(fr[::2]):
            _, v = geom(H, cam, q); L = float(np.linalg.norm(v))
            hits += [(k, b[1][0], b[1][1]) for b in find_bars(img, H, cam, q) if 0.6 * L <= b[2] <= 1.5 * L]
        best = None
        for _, x, y in hits:
            near = {k for k, xx, yy in hits if abs(xx - x) <= 8 and abs(yy - y) <= 8}
            if best is None or len(near) > best[0]:
                best = (len(near), x, y)
        if best and best[0] >= max(5, 0.08 * len(fr[::2])):
            pts = np.array([(xx, yy) for _, xx, yy in hits if abs(xx - best[1]) <= 8 and abs(yy - best[2]) <= 8])
            prior[q] = np.median(pts, axis=0)
        else:
            prior[q] = None
    obs = {q: [] for q in F.TOGGLES}
    for t, img, H, cam in fr:
        for q in F.TOGGLES:
            obs[q].append([t, read(img, H, cam, q, prior[q]) if prior[q] is not None else None])
    return {"size": list(size), "prior": {q: (None if p is None else [round(float(p[0]), 1), round(float(p[1]), 1)]) for q, p in prior.items()}, "obs": obs}


def main(jobs, out, k=0, n=1):
    os.makedirs(out, exist_ok=True)
    lines = [l.rstrip("\n").split("\t") for l in open(jobs) if l.strip()]
    for i, (mid, clip, *_) in enumerate(lines):
        if i % n != k:
            continue
        dst = os.path.join(out, mid + ".json")
        if os.path.exists(dst) or not os.path.exists(clip) or not os.path.exists(os.path.join(PERC, mid + ".perc.json")):
            continue
        try:
            r = reread(mid, os.path.expanduser(clip))
        except Exception as e:
            print(mid, "failed:", e, flush=True); continue
        if r:
            json.dump(r, open(dst, "w"), separators=(",", ":"))
            seen = {q: sum(1 for _, c in v if c) for q, v in r["obs"].items()}
            print(mid, "read", seen, "of", len(next(iter(r["obs"].values()))), flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], *(int(x) for x in sys.argv[3:5]))
