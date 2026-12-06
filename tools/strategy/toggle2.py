"""Toggle colour read for top-down local streams: look just outside the inner wall face, where the Toggle bar sits
in the picture, instead of above the floor point inside the field."""
import numpy as np, cv2
from vexvision import field as F, readers, calibrate as C

def sample_pts(H, cam, q, shape, outs=np.linspace(1820, 2200, 12), zs=(0, 60, 120), n=21):
    x, y = F.TOGGLES[q]
    along = np.array([1.0, 0]) if q in "NS" else np.array([0, 1.0])
    out = np.array([x, y]) / np.hypot(x, y)
    pts = []
    for s in np.linspace(-0.42, 0.42, n) * F.TOGGLE_LEN:
        for o in outs:
            px, py = out * o + along * s
            base = C.to_img(H, [[px, py]])[0]
            for z in zs:
                up = cam.project([[px, py, z]]) - cam.project([[px, py, 0]]) if z else np.zeros((1, 2))
                pts.append(base + up[0])
    pts = np.array(pts).round().astype(int)
    hgt, wid = shape[:2]
    ok = (pts[:, 0] >= 0) & (pts[:, 0] < wid) & (pts[:, 1] >= 45) & (pts[:, 1] < hgt)
    return pts, ok

def read(img, H, cam, q, cls=None):
    pts, ok = sample_pts(H, cam, q, img.shape)
    if ok.sum() < 0.5 * len(ok):
        return None, 0.0, 0
    if cls is None:
        cls = readers.colour_classes(cv2.cvtColor(img, cv2.COLOR_BGR2HSV))
    c = cls[pts[ok, 1], pts[ok, 0]]
    c = c[c > 0]
    if len(c) < 12:
        return None, 0.0, len(c)
    vals, cnt = np.unique(c, return_counts=True)
    b = vals[np.argmax(cnt)]
    return readers.NAMES[int(b)], float(cnt.max() / len(c)), len(c)

def mask_overlay(cls):
    h, w = cls.shape
    cls[:int(0.065 * h)] = 0                       # title band
    cls[int(0.14 * h):int(0.9 * h), int(0.85 * w):] = 0   # alliance boxes and clock on the right
    return cls

def run_clip(path, perc_path, fps=1.0):
    """Read all four Toggles once a second through a clip. Returns {q: [(t, colour or None, share, n)]}."""
    import json, subprocess
    P = json.load(open(perc_path))
    cal = [(t, np.array(h)) for t, h in P["cal_log"]]
    if not cal:
        return {}
    W, Hh = 1280, 720
    t_s = max(0.0, (P.get("t_start") or 0) - 3)
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{t_s:.2f}", "-i", path, "-t", "175", "-vf", f"fps={fps},scale={W}:{Hh}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    out = {q: [] for q in F.TOGGLES}
    k = 0
    ts = np.array([t for t, _ in cal])
    while True:
        buf = proc.stdout.read(W * Hh * 3)
        if len(buf) < W * Hh * 3:
            break
        t = t_s + (k + 0.5) / fps; k += 1
        j = int(np.searchsorted(ts, t)); j = min(max(j, 0), len(ts) - 1)
        if j > 0 and abs(ts[j - 1] - t) < abs(ts[j] - t):
            j -= 1
        if abs(ts[j] - t) > 3:
            continue
        H = cal[j][1]
        img = np.frombuffer(buf, np.uint8).reshape(Hh, W, 3)
        cam = C.camera_from_h(H, (W, Hh))
        cls = mask_overlay(readers.colour_classes(cv2.cvtColor(img, cv2.COLOR_BGR2HSV)))
        for q in F.TOGGLES:
            c, s, n = read(img, H, cam, q, cls)
            out[q].append((round(t, 1), c if (c and s >= 0.8) else None, round(s, 2), n))
    proc.wait()
    return out
