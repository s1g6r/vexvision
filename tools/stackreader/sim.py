"""Rendered practice strips: a Goal with a random stack of Pins and Cups, drawn in the same upright 64x128 frame that
crops.strip cuts from the stream, with the right answer known exactly.

Scoring rule used for the labels: every Pin half on the stack scores unless it sits inside a Cup's gray half. Each Cup
between two Pins hides exactly one of the two halves next to it (whichever its gray end faces); a Cup on top with its
gray end down hides the top Pin's upper half.
"""
import numpy as np, cv2

CW, CH = 64, 128
COL = {"r": (40, 40, 200), "b": (215, 140, 30), "y": (30, 200, 235)}   # BGR, varied per scene
PINS = [("r", "y")] * 20 + [("b", "y")] * 20 + [("y", "y")] * 19 + [("r", "b")] * 4

def jitter(c, rng, s=25):
    return tuple(int(np.clip(v + rng.normal(0, s), 0, 255)) for v in c)

def shade(c, k):
    return tuple(int(np.clip(v * k, 0, 255)) for v in c)

def poly(img, pts, col, alpha=1.0):
    pts = np.array(pts, np.float32)
    if alpha >= 0.99:
        cv2.fillPoly(img, [np.round(pts * 4).astype(np.int32)], col, cv2.LINE_AA, shift=2)
    else:
        ov = img.copy(); cv2.fillPoly(ov, [np.round(pts * 4).astype(np.int32)], col, cv2.LINE_AA, shift=2)
        cv2.addWeighted(ov, alpha, img, 1 - alpha, 0, img)

def frustum(img, c, u, axis, n, l0, w0, l1, w1, col, rng, alpha=1.0):
    """A cone segment from distance l0 (width w0) to l1 (width w1) along the stack axis, with a light/dark side."""
    p0, p1 = c + axis * l0, c + axis * l1
    pts = [p0 - n * w0 / 2, p0 + n * w0 / 2, p1 + n * w1 / 2, p1 - n * w1 / 2]
    poly(img, pts, col, alpha)
    # side shading: darker strip on one edge, highlight on the other
    k = rng.uniform(0.55, 0.8)
    poly(img, [p0 + n * w0 / 2, p0 + n * w0 * 0.25, p1 + n * w1 * 0.25, p1 + n * w1 / 2], shade(col, k), alpha)
    poly(img, [p0 - n * w0 * 0.15, p0 - n * w0 * 0.02, p1 - n * w1 * 0.02, p1 - n * w1 * 0.15], shade(col, 1.25), alpha * 0.7)

def background(rng, dark):
    base = rng.uniform(80, 105) if dark else rng.uniform(115, 160)
    tint = rng.normal(0, 4, 3)
    img = np.empty((CH, CW, 3), np.float32); img[:] = base + tint
    img += cv2.GaussianBlur(rng.normal(0, rng.uniform(3, 10), (CH, CW)).astype(np.float32), (0, 0), rng.uniform(0.5, 2))[..., None]
    out = np.clip(img, 0, 255).astype(np.uint8)
    for _ in range(rng.integers(0, 3)):                      # tile seams / tape lines
        a = rng.uniform(0, np.pi); c = rng.uniform([0, 0], [CW, CH]); d = np.array([np.cos(a), np.sin(a)]) * 200
        white = rng.random() < 0.6
        cv2.line(out, tuple((c - d).astype(int)), tuple((c + d).astype(int)), (235, 235, 235) if white else shade((base,) * 3, 0.8), int(rng.integers(1, 4)) if white else 1, cv2.LINE_AA)
    return out

def loose_pin(img, rng, s):
    c = rng.uniform([0, 0], [CW, CH * 0.8]); a = rng.uniform(0, np.pi); axis = np.array([np.cos(a), np.sin(a)]); n = np.array([-axis[1], axis[0]])
    t = PINS[rng.integers(len(PINS))]; L = s * rng.uniform(0.4, 0.75); W = s * 0.55
    frustum(img, c, None, axis, n, -L, W * 0.4, 0, W, jitter(COL[t[0]], rng), rng)
    frustum(img, c, None, axis, n, 0, W, L, W * 0.4, jitter(COL[t[1]], rng), rng)

def clutter(img, rng):
    """Robot-like metal and dark blobs, people's legs, overlay text blocks."""
    for _ in range(rng.integers(0, 4)):
        x, y = rng.uniform(-10, CW), rng.uniform(-10, CH * 0.75); w, h = rng.uniform(6, 40), rng.uniform(6, 50)
        g = rng.uniform(20, 200); col = (g + rng.normal(0, 8), g + rng.normal(0, 8), g + rng.normal(0, 8))
        cv2.rectangle(img, (int(x), int(y)), (int(x + w), int(y + h)), col, -1)
        for _ in range(rng.integers(0, 6)):
            cx, cy = x + rng.uniform(0, w), y + rng.uniform(0, h)
            cv2.circle(img, (int(cx), int(cy)), int(rng.integers(1, 3)), (30, 30, 30), -1)
        if rng.random() < 0.3:
            cv2.rectangle(img, (int(x), int(y + h * 0.4)), (int(x + w), int(y + h * 0.55)), COL[rng.choice(["r", "b"])], -1)

def goal(img, rng, kind, base, h, w):
    """Draw the Goal body: alliance Goals are coloured square cups, neutral and centre Goals black domes."""
    x, y = base
    if kind in ("red", "blue"):
        col = jitter(COL["r" if kind == "red" else "b"], rng, 15)
        poly(img, [(x - w * 0.5, y), (x + w * 0.5, y), (x + w * 0.42, y - h * 0.75), (x - w * 0.42, y - h * 0.75)], col)
        cv2.ellipse(img, (int(x), int(y - h * 0.75)), (int(w * 0.42), max(1, int(h * 0.22))), 0, 0, 360, shade(col, 1.15), -1, cv2.LINE_AA)
        cv2.ellipse(img, (int(x), int(y - h * 0.75)), (max(1, int(w * 0.2)), max(1, int(h * 0.12))), 0, 0, 360, shade(col, 0.45), -1, cv2.LINE_AA)
        return y - h * 0.75
    g = rng.uniform(15, 45)
    poly(img, [(x - w * 0.5, y), (x + w * 0.5, y), (x + w * 0.45, y - h * 0.55), (x - w * 0.45, y - h * 0.55)], (g, g, g))
    poly(img, [(x - w * 0.45, y - h * 0.55), (x + w * 0.45, y - h * 0.55), (x + w * 0.2, y - h * 0.95), (x - w * 0.2, y - h * 0.95)], (g * 1.4, g * 1.4, g * 1.4))
    return y - h * 0.9

def render(rng=None, stack=None):
    rng = rng or np.random.default_rng()
    dark = rng.random() < 0.5
    img = background(rng, dark)
    h = rng.uniform(19, 27); w = h * rng.uniform(0.9, 1.35)        # Goal box in strip pixels
    s = h * rng.uniform(0.5, 1.05)                                   # Pin half length in strip pixels (view tilt)
    for _ in range(rng.integers(0, 5)):
        loose_pin(img, rng, h)
    if rng.random() < 0.45:
        clutter(img, rng)
    kind = rng.choice(["red", "blue", "neutral", "neutral", "center"])
    base = np.array([CW / 2 + rng.normal(0, 1.5), CH * 0.88 + h * 0.25 + rng.normal(0, 1.5)])
    top = goal(img, rng, kind, base, h, w)
    # the stack, bottom to top
    if stack is None:
        n = rng.choice([0, 0, 1, 1, 2, 3, 4, 5, 6, 7], p=None)
        stack = []
        for i in range(n):
            if i:
                stack.append(("cup", rng.random() < 0.5))     # gray end down?
            t = PINS[rng.integers(len(PINS))]
            stack.append(("pin", t if rng.random() < 0.5 else t[::-1]))   # (lower, upper)
        if stack and rng.random() < 0.3:
            stack.append(("cup", rng.random() < 0.5))
    a = np.deg2rad(rng.normal(0, 7)); axis = np.array([np.sin(a), -np.cos(a)]); nrm = np.array([np.cos(a), np.sin(a)])
    W = h * rng.uniform(0.5, 0.65); pos = 0.0
    c = np.array([base[0], top + h * 0.15])
    vis = {"r": 0, "b": 0, "y": 0}
    halves = []                                            # (colour, hidden?)
    for i, (kind_e, val) in enumerate(stack):
        if kind_e == "pin":
            lo, up = val
            sink = s * (0.55 if i == 0 else 0.5)          # the lower half sits inside the Goal or the Cup below
            st = pos - sink
            frustum(img, c, None, axis, nrm, st, W * 0.35, st + s, W, jitter(COL[lo], rng, 18), rng)
            frustum(img, c, None, axis, nrm, st + s, W, st + 2 * s, W * 0.35, jitter(COL[up], rng, 18), rng)
            halves += [[lo, False], [up, False]]
            pos = st + 2 * s
        else:
            gray_down = val
            st = pos - s * 0.7
            g = rng.uniform(35, 75); clear = rng.uniform(0.25, 0.45)
            lower = (g, g, g) if gray_down else (g + 70, g + 70, g + 75)
            upper = (g + 70, g + 70, g + 75) if gray_down else (g, g, g)
            frustum(img, c, None, axis, nrm, st, W * 1.0, st + s, W * 0.7, lower, rng, 1.0 if gray_down else clear)
            frustum(img, c, None, axis, nrm, st + s, W * 0.7, st + 2 * s, W * 1.0, upper, rng, clear if gray_down else 1.0)
            if gray_down and halves:
                halves[-1][1] = True                       # covers the top half of the Pin below
            elif not gray_down:
                halves.append(None)                        # marks: next Pin's lower half is covered
            pos = st + 2 * s
    # resolve "covered by the Cup below" markers
    out, cover_next = [], False
    for hv in halves:
        if hv is None:
            cover_next = True; continue
        if cover_next:
            hv[1] = True; cover_next = False
        out.append(hv)
    for col, hidden in out:
        if not hidden:
            vis[col] += 1
    # camera: blur, rescale, noise, JPEG
    img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.3, 1.0))
    f = rng.uniform(0.45, 1.0)
    img = cv2.resize(cv2.resize(img, (max(8, int(CW * f)), max(8, int(CH * f))), interpolation=cv2.INTER_AREA), (CW, CH), interpolation=cv2.INTER_LINEAR)
    img = np.clip(img.astype(np.float32) * rng.uniform(0.8, 1.2) + rng.normal(0, rng.uniform(1, 6), img.shape), 0, 255).astype(np.uint8)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.int16); hsv[..., 1] = np.clip(hsv[..., 1] * rng.uniform(0.7, 1.15), 0, 255)
    img = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    ok, enc = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(25, 80))])
    img = cv2.imdecode(enc, 1)
    return img, vis, stack

if __name__ == "__main__":
    import sys
    rng = np.random.default_rng(1); tiles = []
    for i in range(48):
        im, v, st = render(rng)
        t = cv2.resize(im, (96, 192), interpolation=cv2.INTER_NEAREST)
        cv2.putText(t, f"r{v['r']}b{v['b']}y{v['y']}", (2, 12), 0, 0.38, (0, 255, 255), 1); tiles.append(t)
    cv2.imwrite(sys.argv[1], np.vstack([np.hstack(tiles[i:i + 16]) for i in range(0, 48, 16)]))
