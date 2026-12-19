"""Spot-check the Toggle colours the replays show: for a random sample of changes in a Toggle's colour at local events,
frames 3 s before and 3 s after, around that Toggle, with the robots boxed. Sheets: /home/claude/work/audit/tog_*.jpg."""
import sys, os, json, glob, random, subprocess, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from vexvision import field as F, calibrate as C
RAW = "/home/claude/work/raw"; OUT = "/home/claude/work/audit"
CLIPS = ["/home/claude/work/cc/clips", "/home/claude/work/gl/clips"]
def frame(clip, t):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", clip, "-frames:v", "1", "-vf", "scale=1280:720", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
    return np.frombuffer(r, np.uint8).reshape(720, 1280, 3).copy() if len(r) == 1280 * 720 * 3 else None
def main(n=24, seed=4):
    random.seed(seed); pool = []
    for f in glob.glob("site2/data/replays/*.json"):
        mid = os.path.basename(f)[:-5]
        if mid[:2] not in ("cc", "gl") or "." in mid: continue
        clip = next((f"{d}/{mid}.mp4" for d in CLIPS if os.path.exists(f"{d}/{mid}.mp4")), None)
        if not clip: continue
        R = json.load(open(f))
        for q, ser in (R.get("toggles") or {}).items():
            for i in range(1, len(ser)):
                if ser[i][1] != ser[i - 1][1]:
                    pool.append((mid, clip, q, ser[i - 1][1], ser[i][1], ser[i][0]))
    sample = random.sample(pool, min(n, len(pool))); rows = []
    for i, (mid, clip, q, c0, c1, tt) in enumerate(sample):
        P = json.load(open(f"{RAW}/{mid}.json")); T = P["t_start"] + tt
        cal = P["cal_log"]; cts = np.array([x[0] for x in cal]); bl = P["box_log"]; bts = np.array([x[0] for x in bl])
        name = {str(r["track"]): (r["team"] or f"#{r['track']}", r["alliance"]) for r in P["robots"]}
        x, y = F.TOGGLES[q]; tiles = []
        for dt in (-3, 3):
            t = T + dt; img = frame(clip, t)
            if img is None: tiles.append(np.zeros((300, 450, 3), np.uint8)); continue
            H = np.array(cal[int(np.argmin(abs(cts - t)))][1]); u, v = C.to_img(H, [[x, y]])[0]
            for k, (x0, y0, x1, y1) in bl[int(np.argmin(abs(bts - t)))][1].items():
                tm, al = name.get(k, (k, "?")); cc = (60, 60, 230) if al == "red" else (230, 120, 60)
                cv2.rectangle(img, (x0, y0), (x1, y1), cc, 2); cv2.putText(img, tm, (x0, max(14, y0 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.55, cc, 2)
            cv2.circle(img, (int(u), int(v)), 18, (0, 255, 255), 2)
            cx, cy = int(np.clip(u, 300, 980)), int(np.clip(v - 40, 200, 520))
            crop = cv2.resize(img[cy - 200:cy + 200, cx - 300:cx + 300], (450, 300))
            cv2.putText(crop, f"{dt:+d}s", (6, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2); tiles.append(crop)
        row = np.hstack(tiles); bar = np.zeros((26, row.shape[1], 3), np.uint8)
        cv2.putText(bar, f"#{i} {mid} Toggle {q}: {c0} -> {c1} at {tt:.0f}s", (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)
        rows.append(np.vstack([bar, row]))
    for s in range(0, len(rows), 4):
        cv2.imwrite(f"{OUT}/tog_{s // 4}.jpg", np.vstack(rows[s:s + 4]), [cv2.IMWRITE_JPEG_QUALITY, 82])
    json.dump(sample, open(f"{OUT}/tog_sample.json", "w")); print(len(pool), "changes,", len(rows), "rows")
if __name__ == "__main__":
    main(*(int(x) for x in sys.argv[1:3]))
