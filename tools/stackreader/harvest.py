"""Save the stack strip of every detected Goal at the buzzer, for labelling and training."""
import sys, os, json, subprocess, numpy as np, cv2, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))); sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import end_state as E
from stackreader.crops import strip
OUT = "/home/claude/work/stacks"
def harvest(ms, dts=(106.0,)):
    os.makedirs(f"{OUT}/img", exist_ok=True)
    idx = json.load(open(f"{OUT}/index.json")) if os.path.exists(f"{OUT}/index.json") else {}
    for m in ms:
        P = json.load(open(f"{E.RAW}/{m}.json")); clip = next(f"{d}/{m}.mp4" for d in E.CLIPS if os.path.exists(f"{d}/{m}.mp4"))
        cal = [(tt, np.array(h)) for tt, h in P["cal_log"]]; ts = np.array([x for x, _ in cal])
        for dt in dts:
            t = P["t_driver"] + dt
            fr = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", clip, "-frames:v", "1", "-vf", "scale=1280:720", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
            if len(fr) != 1280 * 720 * 3: continue
            img = np.frombuffer(fr, np.uint8).reshape(720, 1280, 3)
            H = cal[int(np.argmin(abs(ts - t)))][1]
            for g, box in E.match_goals(E.detector()(img), H).items():
                k = f"{m}_{g}_{dt:.1f}"
                cv2.imwrite(f"{OUT}/img/{k}.png", strip(img, box, E.CAMS[m[:2]]))
                idx[k] = {"match": m, "goal": g, "dt": dt, "box": [round(x, 1) for x in box]}
    json.dump(idx, open(f"{OUT}/index.json", "w"))
    return idx
if __name__ == "__main__":
    D = json.load(open(E.OUT)); ms = sorted(D)
    harvest(ms, tuple(float(x) for x in sys.argv[1:]) or (106.0,))
    print(len(json.load(open(f"{OUT}/index.json"))))
