"""Field state at the buzzer, read from local streams: what shows on every Goal, the four Toggles, and robots in the
Midfield. Uses the camera recovered from each frame's field fit, so tall stacks and the Toggle bars on the walls are
looked for where they really appear in the picture, and pixels inside tracked robots' boxes are ignored.

Writes data/strategy/end_state.json: {match: {"goals": {name: {"z": [[r, b, y] per height band], "frames": k}},
"toggles": {q: {"red": n, "blue": n, "yellow": n}}, "mid": {"red": n, "blue": n}}}
"""
import sys, os, json, glob, subprocess, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from vexvision import field as F, calibrate as C, readers

RAW = "/home/claude/work/raw"
CLIPS = ["/home/claude/work/cc/clips", "/home/claude/work/gl/clips", "/home/claude/work/sig/clips", "/mnt/user-data/uploads/vexvisionstuff/videos"]
OUT = "data/strategy/end_state.json"
W, H_ = 1280, 720
NB = 6                                  # height bands above a Goal, each one Goal-box tall
CAMS = {"cc": (636, 705), "gl": (640, 1200)}   # point tall things lean away from, measured from standing stacks
SIDE_ON = (640, 1500)                           # Signature broadcasts: side-on like Great Lakes, a little less lean
def cam_v(mid):
    return CAMS.get(mid[:2], SIDE_ON)
KIND_OK = {"red": "red", "blue": "blue", "neutral": "neutral", "center": "center"}
_DET = None
def detector():
    global _DET
    if _DET is None:
        from vexvision.detect import Detector
        _DET = Detector(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models/goals.pt"), imgsz=960, conf=0.15)
    return _DET

def match_goals(dets, H):
    """Detected Goal boxes -> named Goals, by kind and nearest projected base."""
    from vexvision.detect import GOAL_KIND
    base = {g.name: C.to_img(H, [[g.x, g.y]])[0] for g in F.GOALS}
    kind = {g.name: g.kind for g in F.GOALS}
    cand = []
    for i, d in enumerate(dets):
        k = GOAL_KIND.get(d["cls"])
        if not k:
            continue
        x0, y0, x1, y1 = d["box"]; c = np.array([(x0 + x1) / 2, y1])
        for g, b in base.items():
            if kind[g] == k:
                cand.append((np.linalg.norm(c - b), i, g))
    out, used = {}, set()
    for dist, i, g in sorted(cand):
        if i in used or g in out or dist > 140:
            continue
        out[g] = dets[i]["box"]; used.add(i)
    return out

def column_px(box, V, nb=NB):
    """Pixels of the column above a Goal box, leaning away from V. Returns (points, band index)."""
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    top = np.array([(x0 + x1) / 2, y0 + 0.15 * h])
    d = top - np.array(V, float); d /= np.linalg.norm(d); n = np.array([-d[1], d[0]])
    pts, band, ss = [], [], []
    for s in np.arange(0, nb * h, 2.0):
        for u in np.arange(-0.45 * w, 0.45 * w + 0.1, 2.0):
            pts.append(top + d * s + n * u); band.append(int(s // h)); ss.append(s)
    return np.array(pts).round().astype(int), np.array(band), np.array(ss)
WALL_TOP = 300.0                        # perimeter height, about 12 in

def toggle_pts(q):
    x, y = F.TOGGLES[q]
    along = np.array([1.0, 0]) if q in "NS" else np.array([0, 1.0])
    out = np.array([x, y]) / np.hypot(x, y)
    pts = []
    for s in np.linspace(-0.45, 0.45, 19) * F.TOGGLE_LEN:
        for o in (F.WALL - 30, F.WALL, F.WALL + 40):
            for z in np.arange(WALL_TOP - 60, WALL_TOP + 140, 20):
                px, py = out * o + along * s
                pts.append([px, py, z])
    return np.array(pts)

TPTS = {q: toggle_pts(q) for q in F.TOGGLES}

def toggle_bar(cls, om, uv, pad=25):
    """Largest wall-shaped red and blue blobs where the Toggle bar should be. Returns [red, blue, 0] areas."""
    if len(uv) < 10:
        return None
    x0, y0 = uv.min(0).astype(int) - pad; x1, y1 = uv.max(0).astype(int) + pad
    # wide-angle lenses pull the near wall into the frame: slide a window that falls off the edge back inside
    if y0 > H_ - 80: y1, y0 = H_ - 1, H_ - 1 - min(y1 - y0, 110)
    if x0 > W - 80: x1, x0 = W - 1, W - 1 - min(x1 - x0, 110)
    if x1 < 80: x0, x1 = 0, min(x1 - x0, 110)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H_ - 1)
    if x1 - x0 < 10 or y1 - y0 < 10 or om[(y0 + y1) // 2, (x0 + x1) // 2] == 0:
        return None
    win, ok = cls[y0:y1, x0:x1], om[y0:y1, x0:x1]
    out = [0, 0, 0]
    for ci in (1, 2):
        m = ((win == ci) & ok).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
        best = 0
        for k in range(1, n):
            a = st[k, 4]
            if a < 40 or a <= best:
                continue
            ys, xs = np.nonzero(lab == k)
            (_, _), (w, h), _ = cv2.minAreaRect(np.c_[xs, ys].astype(np.float32))
            if max(w, h) >= 22 and max(w, h) >= 2.2 * max(min(w, h), 1):
                best = a
        out[ci - 1] = best
    return np.array(out)

def bonus_boxes(img):
    """The overlay's big alliance boxes under the team names say BONUS when that alliance won the autonomous bonus.
    Returns {"red": True/False, "blue": True/False} for boxes found."""
    strip = img[:, int(0.80 * W):]
    hsv = cv2.cvtColor(strip, cv2.COLOR_BGR2HSV); cls = readers.colour_classes(hsv)
    white = (hsv[..., 2] > 200) & (hsv[..., 1] < 60)
    out = {}
    for ci, name in ((1, "red"), (2, "blue")):
        frac = (cls == ci).mean(1)
        best, start = None, None
        for y, f in enumerate(list(frac) + [0]):
            if f >= 0.5 and start is None: start = y
            if f < 0.5 and start is not None:
                if y - start >= 55 and (best is None or y - start > best[1] - best[0]): best = (start, y)
                start = None
        if best:
            core = frac[best[0] + 8:best[1] - 8]
            # the word BONUS takes a bite out of the box's colour in the rows it sits on
            out[name] = bool(len(core) and np.median(core) >= 0.64 and core.min() < np.median(core) - 0.07)
    return out

def overlay_mask(mid):
    m = np.ones((H_, W), bool)
    m[:int(0.065 * H_)] = False
    if mid.startswith("cc"):
        m[int(0.14 * H_):, int(0.85 * W):] = False
    else:
        m[int(0.45 * H_):, int(0.78 * W):] = False
    return m

def read_match(mid, t_from=105.2, t_len=3.0, fps=2):
    P = json.load(open(f"{RAW}/{mid}.json"))
    clip = next((f"{d}/{mid}.mp4" for d in CLIPS if os.path.exists(f"{d}/{mid}.mp4")), None)
    if not clip or not P.get("cal_log") or P.get("t_driver") is None:
        return None
    cal = [(t, np.array(h)) for t, h in P["cal_log"]]; ts = np.array([t for t, _ in cal])
    boxes = P.get("box_log") or []; bts = np.array([b[0] for b in boxes]) if boxes else np.array([])
    t0 = P["t_driver"] + t_from
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{t0:.2f}", "-i", clip, "-t", str(t_len), "-vf", f"fps={fps},scale={W}:{H_}",
           "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    n = len(raw) // (W * H_ * 3)
    goals = {g.name: {"z": np.zeros((NB, 3)), "frames": 0, "covered": 0.0, "box_h": 0.0} for g in F.GOALS}
    V = cam_v(mid)
    togs = {q: np.zeros(3) for q in TPTS}
    om = overlay_mask(mid)
    for k in range(n):
        t = t0 + (k + 0.5) / fps
        j = int(np.argmin(abs(ts - t)))
        if abs(ts[j] - t) > 3:
            continue
        cam = C.camera_from_h(cal[j][1], (W, H_))
        img = np.frombuffer(raw[k * W * H_ * 3:(k + 1) * W * H_ * 3], np.uint8).reshape(H_, W, 3)
        cls = readers.colour_classes(cv2.cvtColor(img, cv2.COLOR_BGR2HSV))
        valid = om.copy()
        if len(bts):
            b = int(np.argmin(abs(bts - t)))
            if abs(bts[b] - t) < 1.5:
                for x0, y0, x1, y1 in boxes[b][1].values():
                    valid[max(0, y0):y1, max(0, x0):x1] = False
        found = match_goals(detector()(img), cal[j][1])
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        floor = (hsv[..., 1] < 45) & (hsv[..., 2] > 60) & (hsv[..., 2] < 190)
        for g, box in found.items():
            uv, bd, sv = column_px(box, V)
            ok = (uv[:, 0] >= 0) & (uv[:, 0] < W) & (uv[:, 1] >= 0) & (uv[:, 1] < H_)
            if ok.mean() < 0.6:
                continue
            uv, bd, sv = uv[ok], bd[ok], sv[ok]
            # a stack is one unbroken column from the Goal up; stop at the first long run of bare floor, so Pins
            # lying on the floor behind the Goal aren't counted as stacked on it
            h = box[3] - box[1]; steps = np.unique(sv); bare = 0; top = steps.max() if len(steps) else 0
            for st in steps:
                f = floor[uv[sv == st, 1], uv[sv == st, 0]].mean()
                bare = bare + 2 if f > 0.75 else 0
                if bare >= 0.55 * h and st > 0.3 * h:
                    top = st - bare; break
            keep = sv <= top
            uv, bd = uv[keep], bd[keep]
            v = valid[uv[:, 1], uv[:, 0]]; c = cls[uv[:, 1], uv[:, 0]]
            o = goals[g]; o["frames"] += 1; o["covered"] += (1 - v.mean()) if len(v) else 0.0; o["box_h"] += box[3] - box[1]
            for ci in (1, 2, 3):
                np.add.at(o["z"][:, ci - 1], bd[(c == ci) & v], 1)
        for q, pts in TPTS.items():
            r = toggle_bar(cls, om, cam.project(pts))
            if r is not None:
                togs[q] += r
    out = {"goals": {}, "toggles": {}, "mid": P["final_state"].get("robots_in_mid") or {}, "bonus": {}}
    for tb in (P["t_driver"] - 2.5, P["t_driver"] + 106.5):
        fr = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{tb:.2f}", "-i", clip, "-frames:v", "1", "-vf", f"scale={W}:{H_}",
                             "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
        if len(fr) == W * H_ * 3:
            for k, v in bonus_boxes(np.frombuffer(fr, np.uint8).reshape(H_, W, 3)).items():
                out["bonus"].setdefault(k, v)
    for g, o in goals.items():
        f = max(1, o["frames"])
        out["goals"][g] = {"z": (o["z"] / f).round(1).tolist(), "frames": o["frames"], "covered": round(o["covered"] / f, 2), "box_h": round(o["box_h"] / f, 1)}
    for q, v in togs.items():
        out["toggles"][q] = dict(zip(("red", "blue", "yellow"), v.astype(int).tolist()))
    return out

def bonus_only(ids):
    res = json.load(open(OUT))
    for mid in ids:
        if mid not in res: continue
        P = json.load(open(f"{RAW}/{mid}.json"))
        clip = next((f"{d}/{mid}.mp4" for d in CLIPS if os.path.exists(f"{d}/{mid}.mp4")), None)
        res[mid]["bonus"] = {}
        for tb in (P["t_driver"] - 2.5, P["t_driver"] + 106.5):
            fr = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{tb:.2f}", "-i", clip, "-frames:v", "1", "-vf", f"scale={W}:{H_}",
                                 "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
            if len(fr) == W * H_ * 3:
                for k, v in bonus_boxes(np.frombuffer(fr, np.uint8).reshape(H_, W, 3)).items():
                    res[mid]["bonus"].setdefault(k, v)
    json.dump(res, open(OUT, "w"))

if __name__ == "__main__" and sys.argv[1:2] == ["--bonus"]:
    bonus_only(sys.argv[2:] or list(json.load(open(OUT))))
    sys.exit()

if __name__ == "__main__":
    ids = sys.argv[1:] or sorted(os.path.basename(f)[:-4] for d in CLIPS for f in glob.glob(f"{d}/*.mp4"))
    res = json.load(open(OUT)) if os.path.exists(OUT) else {}
    for i, mid in enumerate(ids):
        if not os.path.exists(f"{RAW}/{mid}.json"):
            continue
        try:
            r = read_match(mid)
        except Exception as e:
            print(mid, "failed", e); continue
        if r:
            res[mid] = r
        if i % 20 == 0:
            json.dump(res, open(OUT, "w"))
    json.dump(res, open(OUT, "w"))
    print(len(res), "matches")
