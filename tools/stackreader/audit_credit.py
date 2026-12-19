"""Spot-check scoring credit against the video. For a random sample of credited placements at local events, cuts the
frames 4 s before, 1 s before and 2 s after the rise, around the Goal, with every tracked robot's box and name drawn
(the credited one in white). Sheets go to /home/claude/work/audit/sheet_*.jpg; the sample to sample.json."""
import sys, os, json, random, subprocess, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from vexvision import field as F, calibrate as C
RAW = "/home/claude/work/raw"; OUT = "/home/claude/work/audit"
CLIPS = ["/home/claude/work/cc/clips", "/home/claude/work/gl/clips"]
CR = json.load(open("data/strategy/credit.json"))
def frame(clip, t):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", clip, "-frames:v", "1", "-vf", "scale=1280:720", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
    return np.frombuffer(r, np.uint8).reshape(720, 1280, 3).copy() if len(r) == 1280 * 720 * 3 else None
def main(n=36, seed=7):
    if len(sys.argv) > 1: n, seed = int(sys.argv[1]), int(sys.argv[2])
    random.seed(seed); pool = []
    for mid, cr in CR.items():
        if mid[:2] not in ("cc", "gl") or ".perc" in mid: continue
        clip = next((f"{d}/{mid}.mp4" for d in CLIPS if os.path.exists(f"{d}/{mid}.mp4")), None)
        if not clip: continue
        for who, o in cr.items():
            if who.startswith(("_", "#")): continue
            for c, g, col, h in o.get("events", []):
                if h >= 0.4: pool.append((mid, clip, who, c, g, col, round(h, 2)))
    sample = random.sample(pool, min(n, len(pool))); rows = []
    for i, (mid, clip, who, c, g, col, h) in enumerate(sample):
        P = json.load(open(f"{RAW}/{mid}.json")); drv = P["t_driver"] - P["t_start"]
        tt = c if c <= 15 else drv + c - 15; T = P["t_start"] + tt
        name = {str(r["track"]): (r["team"] or f"#{r['track']}", r["alliance"]) for r in P["robots"]}
        cal = P["cal_log"]; cts = np.array([x[0] for x in cal]); bl = P["box_log"]; bts = np.array([x[0] for x in bl])
        G = F.GOAL_BY_NAME[g]; tiles = []
        for dt in (-4, -1, 2):
            t = T + dt; img = frame(clip, t)
            if img is None: tiles.append(np.zeros((260, 360, 3), np.uint8)); continue
            Hm = np.array(cal[int(np.argmin(abs(cts - t)))][1]); u, v = C.to_img(Hm, [[G.x, G.y]])[0]
            b = bl[int(np.argmin(abs(bts - t)))][1]
            for k, (x0, y0, x1, y1) in b.items():
                tm, al = name.get(k, (k, "?")); colr = (255, 255, 255) if tm == who else ((60, 60, 230) if al == "red" else (230, 120, 60))
                cv2.rectangle(img, (x0, y0), (x1, y1), colr, 3 if tm == who else 2)
                cv2.putText(img, tm, (x0, max(14, y0 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, colr, 2)
            cv2.circle(img, (int(u), int(v)), 14, (0, 255, 255), 2)
            cx, cy = int(np.clip(u, 270, 1280 - 270)), int(np.clip(v - 60, 190, 720 - 190))
            crop = img[cy - 190:cy + 190, cx - 270:cx + 270]
            crop = cv2.resize(crop, (360, 253)); crop = cv2.copyMakeBorder(crop, 0, 7, 0, 0, cv2.BORDER_CONSTANT)
            cv2.putText(crop, f"{dt:+d}s", (6, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2); tiles.append(crop)
        row = np.hstack(tiles); bar = np.zeros((26, row.shape[1], 3), np.uint8)
        cv2.putText(bar, f"#{i} {mid} {g} +{h} {col} -> {who}  clock {c:.0f}s", (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)
        rows.append(np.vstack([bar, row]))
    for s in range(0, len(rows), 4):
        cv2.imwrite(f"{OUT}/sheet_{s // 4}.jpg", np.vstack(rows[s:s + 4]), [cv2.IMWRITE_JPEG_QUALITY, 82])
    json.dump(sample, open(f"{OUT}/sample.json", "w"))
    print(len(rows), "rows")
if __name__ == "__main__":
    main()
