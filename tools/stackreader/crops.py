"""Cut the picture above each detected Goal into an upright 64x128 strip, the stack's own frame: the Goal sits at the
bottom centre and the direction tall things lean in the stream points up."""
import numpy as np, cv2
CW, CH = 64, 128
SPAN_W, SPAN_H = 2.6, 5.6          # strip size in Goal-box heights

TALL = 8.0                          # side-on Signature streams: stacks run taller than 5.6 Goal boxes

def strip(img, box, V, span_h=SPAN_H):
    span_w = SPAN_W * span_h / SPAN_H
    x0, y0, x1, y1 = box; h = max(y1 - y0, 12.0)
    base = np.array([(x0 + x1) / 2, y1 - 0.25 * h])
    d = base - np.array(V, float); d /= np.linalg.norm(d)          # "up" in the picture
    n = np.array([-d[1], d[0]])
    if n[0] < 0: n = -n
    sx, sy = span_w * h / CW, span_h * h / CH
    # map strip pixel (u, v) -> image: base + n*(u - CW/2)*sx + d*(CH - 0.12*CH - v)*sy
    o = base + n * (-CW / 2) * sx + d * (CH * 0.88) * sy
    M = np.array([[n[0] * sx, -d[0] * sy, o[0]], [n[1] * sx, -d[1] * sy, o[1]]], np.float32)
    return cv2.warpAffine(img, M, (CW, CH), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_AREA if h > 30 else cv2.WARP_INVERSE_MAP | cv2.INTER_LINEAR,
                          borderMode=cv2.BORDER_REPLICATE)
